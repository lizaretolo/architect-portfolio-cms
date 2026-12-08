using Microsoft.AspNetCore.Http.Features;
using PortfolioApi.Services;

namespace PortfolioApi.Endpoints;

public static class UploadEndpoints
{
    private const long MaxBytes = 8 * 1024 * 1024;     // 8 МБ: фото фронтенд заранее уменьшает и сжимает
    private const long MaxPngBytes = 30 * 1024 * 1024; // 30 МБ: PNG (схемы, чертежи) приходит без потерь, как есть
    private const int MaxSide = 10_000;                // самая длинная сторона картинки

    public static void MapUploadEndpoints(this WebApplication app)
    {
        // Файл приходит как есть, в теле запроса (без форм): так не нужны токены форм,
        // а запрос с таким Content-Type с чужого сайта браузер не пропустит без разрешения CORS.
        app.MapPost("/api/admin/uploads", async (HttpContext ctx, IWebHostEnvironment env, ILoggerFactory logs) =>
            {
                var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
                if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxPngBytes + 1024;

                using var ms = new MemoryStream();
                try
                {
                    await ctx.Request.Body.CopyToAsync(ms);
                }
                catch (BadHttpRequestException)
                {
                    return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
                }

                var bytes = ms.ToArray();
                if (bytes.Length == 0) return Results.BadRequest(new { error = "The file is empty." });

                // Тип определяется по самому файлу, а не по тому, что написал браузер
                var ext = DetectExtension(bytes);
                if (bytes.Length > (ext == ".png" ? MaxPngBytes : MaxBytes))
                    return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);

                if (ext is null && SvgCheck.LooksLikeSvg(bytes))
                {
                    // SVG (для рисунка-декора) принимается, только если в нём нет ничего опасного.
                    // Где SVG можно использовать, решает SiteValidator: только в decor.
                    var svgError = SvgCheck.Validate(bytes);
                    if (svgError is not null) return Results.BadRequest(new { error = svgError });
                    ext = ".svg";
                }
                if (ext is null) return Results.BadRequest(new { error = "Only JPEG, PNG, WebP and SVG images are allowed." });

                // Размеры картинки (по заголовку файла, без распаковки): огромная картинка заняла бы всю память
                if (ext != ".svg")
                {
                    var info = ImageVariants.Identify(bytes);
                    if (info is null)
                        return Results.BadRequest(new { error = "The image file is damaged or can't be read." });
                    var (w, h) = info.Value;
                    if (w > MaxSide || h > MaxSide || (long)w * h > ImageVariants.MaxPixels)
                        return Results.BadRequest(new { error = $"The image is too large ({w}×{h}). Max {MaxSide} px per side." });
                }

                var name = $"{Guid.NewGuid():N}{ext}";
                await File.WriteAllBytesAsync(Path.Combine(UploadFiles.GetDirectory(env), name), bytes);

                // Уменьшенные копии для сайта делаются сразу, в фоне
                ImageVariants.WarmUp(env, logs.CreateLogger("ImageVariants"), name);

                return Results.Json(new { url = $"/uploads/{name}" });
            })
            .RequireAuthorization()
            .RequireRateLimiting("api")
            .CacheOutput(p => p.NoCache());
    }

    private static string? DetectExtension(byte[] b)
    {
        // JPEG: FF D8 FF
        if (b.Length > 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return ".jpg";

        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (b.Length > 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
            && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) return ".png";

        // WebP: "RIFF" .... "WEBP"
        if (b.Length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
            && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return ".webp";

        return null;
    }
}
