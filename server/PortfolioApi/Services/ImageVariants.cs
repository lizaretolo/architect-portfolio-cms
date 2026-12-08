using System.Text.RegularExpressions;
using SkiaSharp;

namespace PortfolioApi.Services;

/// <summary>
/// Уменьшенные копии загруженных картинок для показа на сайте: /uploads/sizes/&lt;имя&gt;-480.webp, -1200, -2400.
/// Оригинал (/uploads/&lt;имя&gt;.webp|jpg|png) не меняется никогда: он нужен для лупы.
///
/// Копия создаётся при первом запросе и дальше лежит файлом (кэш на год), поэтому и старые картинки получают копии
/// без отдельной обработки. Копии для фото — WebP с потерями. Копии схем и чертежей (PNG с небольшим числом цветов) —
/// PNG без потерь: тонкие линии и мелкий текст остаются точными. Адрес у копии всегда «.webp» (его строит фронтенд),
/// а настоящий тип файла сервер узнаёт по содержимому и сообщает в Content-Type (ServeAsync).
/// WebP без потерь от SkiaSharp не подходит: на схемах он в 6–7 раз больше PNG (проверено: 329 КБ против 44 КБ).
/// </summary>
public static class ImageVariants
{
    public static readonly int[] Widths = [480, 1200, 2400];

    private static readonly Regex NameRe = new(@"^([0-9a-f]{32})-(480|1200|2400)\.webp$", RegexOptions.Compiled);

    /// <summary>Не больше 60 млн пикселей (например, 9000×6600): защита памяти сервера от огромных картинок</summary>
    public const long MaxPixels = 60_000_000;

    /// <summary>Одна копия за раз: большой PNG в памяти занимает сотни мегабайт</summary>
    private static readonly SemaphoreSlim Gate = new(1, 1);

    private const int PhotoQuality = 84;        // уменьшенные копии фото: на глаз не отличить
    private const int PngPhotoQuality = 90;     // фото, загруженное как PNG (рендер): чуть выше
    private const int DrawingColorLimit = 6000; // меньше разных цветов в выборке: схема, чертёж, текст

    public static bool IsVariantName(string name) => NameRe.IsMatch(name);

    public static string GetDirectory(IWebHostEnvironment env)
    {
        var dir = Path.Combine(UploadFiles.GetDirectory(env), "sizes");
        Directory.CreateDirectory(dir);
        return dir;
    }

    /// <summary>Перед UseStaticFiles: если копии ещё нет, создаёт её и отдаёт файл сам (с настоящим типом файла)</summary>
    public static IApplicationBuilder UseImageVariants(this IApplicationBuilder app) =>
        app.Use(async (ctx, next) =>
        {
            var req = ctx.Request;
            if ((HttpMethods.IsGet(req.Method) || HttpMethods.IsHead(req.Method))
                && req.Path.StartsWithSegments("/uploads/sizes", out var rest))
            {
                var name = (rest.Value ?? "").TrimStart('/');
                var m = NameRe.Match(name);
                if (!m.Success)
                {
                    ctx.Response.StatusCode = StatusCodes.Status404NotFound;
                    return;
                }

                var env = ctx.RequestServices.GetRequiredService<IWebHostEnvironment>();
                var target = Path.Combine(GetDirectory(env), name);
                if (!File.Exists(target))
                {
                    var log = ctx.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("ImageVariants");
                    var ok = await EnsureAsync(env, m.Groups[1].Value, int.Parse(m.Groups[2].Value), target, log, ctx.RequestAborted);
                    if (!ok)
                    {
                        // Сайт в этом случае сам возьмёт оригинал (запасной адрес у картинки)
                        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
                        return;
                    }
                }
                await ServeAsync(ctx, target, name);
                return;
            }
            await next();
        });

    /// <summary>Отдаёт копию: тип по содержимому (PNG у схем, WebP у фото), кэш на год, ETag/304</summary>
    private static async Task ServeAsync(HttpContext ctx, string path, string name)
    {
        var head = new byte[8];
        await using (var fs = File.OpenRead(path))
        {
            _ = await fs.ReadAsync(head);
        }
        var isPng = head[0] == 0x89 && head[1] == 0x50 && head[2] == 0x4E && head[3] == 0x47;

        var h = ctx.Response.Headers;
        h.CacheControl = "public,max-age=31536000,immutable";
        h["X-Content-Type-Options"] = "nosniff";
        var etag = new Microsoft.Net.Http.Headers.EntityTagHeaderValue($"\"{name}\"");
        await Results.File(path, isPng ? "image/png" : "image/webp", lastModified: File.GetLastWriteTimeUtc(path), entityTag: etag)
            .ExecuteAsync(ctx);
    }

    /// <summary>
    /// Сразу после загрузки делает все копии в фоне: первому посетителю не придётся ждать (большой PNG — несколько секунд).
    /// Если не успеет или не получится, копия всё равно сделается при первом запросе.
    /// </summary>
    public static void WarmUp(IWebHostEnvironment env, ILogger log, string fileName)
    {
        var id = Path.GetFileNameWithoutExtension(fileName);
        if (!UploadFiles.IsOwnName(fileName) || fileName.EndsWith(".svg", StringComparison.OrdinalIgnoreCase)) return;
        _ = Task.Run(async () =>
        {
            foreach (var w in Widths)
            {
                var target = Path.Combine(GetDirectory(env), $"{id}-{w}.webp");
                if (!File.Exists(target)) await EnsureAsync(env, id, w, target, log, CancellationToken.None);
            }
        });
    }

    /// <summary>
    /// При запуске сервера: в фоне, по одной, делает недостающие копии для всех уже загруженных картинок
    /// (загруженных до появления копий или пока сервер был старым). Иначе первый посетитель ждал бы каждую копию.
    /// </summary>
    public static void WarmUpAll(IWebHostEnvironment env, ILogger log)
    {
        _ = Task.Run(async () =>
        {
            await Task.Delay(TimeSpan.FromSeconds(5)); // сначала сервер спокойно запускается
            var made = 0;
            try
            {
                foreach (var path in Directory.EnumerateFiles(UploadFiles.GetDirectory(env)))
                {
                    var file = Path.GetFileName(path);
                    if (!UploadFiles.IsOwnName(file) || file.EndsWith(".svg", StringComparison.OrdinalIgnoreCase)) continue;
                    var id = Path.GetFileNameWithoutExtension(file);
                    foreach (var w in Widths)
                    {
                        var target = Path.Combine(GetDirectory(env), $"{id}-{w}.webp");
                        if (File.Exists(target)) continue;
                        if (await EnsureAsync(env, id, w, target, log, CancellationToken.None)) made++;
                    }
                }
                if (made > 0) log.LogInformation("Made {Count} image copies for earlier uploads", made);
            }
            catch (Exception ex)
            {
                log.LogWarning(ex, "Image copies for earlier uploads stopped");
            }
        });
    }

    private static string? FindOriginal(string dir, string id)
    {
        foreach (var ext in new[] { ".webp", ".jpg", ".png" })
        {
            var p = Path.Combine(dir, id + ext);
            if (File.Exists(p)) return p;
        }
        return null;
    }

    private static async Task<bool> EnsureAsync(IWebHostEnvironment env, string id, int width, string target, ILogger log, CancellationToken ct)
    {
        var src = FindOriginal(UploadFiles.GetDirectory(env), id);
        if (src is null) return false;

        try
        {
            await Gate.WaitAsync(ct);
        }
        catch (OperationCanceledException)
        {
            return false;
        }

        var tmp = $"{target}.{Guid.NewGuid():N}.tmp";
        try
        {
            if (File.Exists(target)) return true; // пока ждали очереди, копию уже сделал другой запрос

            var size = Identify(await File.ReadAllBytesAsync(src, CancellationToken.None));
            if (size is null || (long)size.Value.Width * size.Value.Height > MaxPixels) return false;

            var isPng = src.EndsWith(".png", StringComparison.OrdinalIgnoreCase);

            // Фото меньше нужной ширины в WebP: копия = тот же файл, без повторного сжатия
            if (!isPng && size.Value.Width <= width && src.EndsWith(".webp", StringComparison.OrdinalIgnoreCase))
            {
                File.Copy(src, tmp);
            }
            else
            {
                // Тяжёлая работа (распаковка, уменьшение, сжатие) в пуле потоков, а не в потоке запроса
                var bytes = await Task.Run(() => MakeVariant(src, width, isPng));
                if (bytes is null) return false;
                await File.WriteAllBytesAsync(tmp, bytes, CancellationToken.None);
            }

            File.Move(tmp, target, overwrite: true);
            return true;
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "Could not make {Width}px copy of {Id}", width, id);
            return false;
        }
        finally
        {
            try { if (File.Exists(tmp)) File.Delete(tmp); } catch { /* временный файл не важен */ }
            Gate.Release();
        }
    }

    /// <summary>Размеры картинки по заголовку файла, без распаковки. null — файл не читается как картинка</summary>
    public static (int Width, int Height)? Identify(byte[] bytes)
    {
        using var data = SKData.CreateCopy(bytes);
        using var codec = SKCodec.Create(data);
        if (codec is null) return null;
        return (codec.Info.Width, codec.Info.Height);
    }

    /// <summary>Распаковывает оригинал, уменьшает до ширины width и сжимает в WebP (схемы — без потерь)</summary>
    private static byte[]? MakeVariant(string src, int width, bool isPng)
    {
        using var codec = SKCodec.Create(src);
        if (codec is null) return null;

        // 8 бит на канал, прозрачность без предумножения: пиксели схемы остаются точно такими же, как в файле
        var info = new SKImageInfo(codec.Info.Width, codec.Info.Height, SKColorType.Rgba8888, SKAlphaType.Unpremul);
        using var original = new SKBitmap(info);
        var result = codec.GetPixels(info, original.GetPixels());
        if (result != SKCodecResult.Success && result != SKCodecResult.IncompleteInput) return null;

        var drawing = isPng && IsDrawing(original);

        SKBitmap? resized = null;
        try
        {
            var bitmap = original;
            if (original.Width > width)
            {
                var height = Math.Max(1, (int)Math.Round((double)original.Height * width / original.Width));
                // Схемы: Митчелл (тонкие линии без «звона»), фото: Catmull-Rom (чуть резче)
                var sampling = new SKSamplingOptions(drawing ? SKCubicResampler.Mitchell : SKCubicResampler.CatmullRom);
                resized = original.Resize(new SKImageInfo(width, height, SKColorType.Rgba8888, SKAlphaType.Unpremul), sampling);
                if (resized is null) return null;
                bitmap = resized;
            }

            using var pixmap = bitmap.PeekPixels();
            using var encoded = drawing
                ? pixmap.Encode(SKEncodedImageFormat.Png, 100) // без потерь
                : pixmap.Encode(new SKWebpEncoderOptions(SKWebpEncoderCompression.Lossy, isPng ? PngPhotoQuality : PhotoQuality));
            return encoded?.ToArray();
        }
        finally
        {
            resized?.Dispose();
        }
    }

    /// <summary>
    /// Схема или фото? У чертежа, плана, схемы с подписями мало разных цветов (фон, линии, заливки и их сглаживание),
    /// у фото и рендера их десятки тысяч. Считаем цвета по выборке примерно из 250 тыс. точек.
    /// </summary>
    private static bool IsDrawing(SKBitmap bitmap)
    {
        var step = Math.Max(1, (int)Math.Sqrt((double)bitmap.Width * bitmap.Height / 250_000));
        var colors = new HashSet<uint>();
        for (var y = 0; y < bitmap.Height; y += step)
        {
            for (var x = 0; x < bitmap.Width; x += step)
            {
                colors.Add((uint)bitmap.GetPixel(x, y));
                if (colors.Count > DrawingColorLimit) return false;
            }
        }
        return true;
    }

    /// <summary>Удаляет копии картинок, оригинала которых больше нет (уборка после сохранения)</summary>
    public static void CleanupOrphans(IWebHostEnvironment env)
    {
        var uploads = UploadFiles.GetDirectory(env);
        var dir = Path.Combine(uploads, "sizes");
        if (!Directory.Exists(dir)) return;
        foreach (var path in Directory.EnumerateFiles(dir))
        {
            var name = Path.GetFileName(path);
            var m = NameRe.Match(name);
            if (!m.Success)
            {
                // недописанный временный файл старше часа
                if (name.EndsWith(".tmp", StringComparison.Ordinal) && File.GetLastWriteTimeUtc(path) < DateTime.UtcNow.AddHours(-1))
                    File.Delete(path);
                continue;
            }
            if (FindOriginal(uploads, m.Groups[1].Value) is null) File.Delete(path);
        }
    }
}
