using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;

namespace PortfolioApi.Services;

/// <summary>Загруженные картинки: папка, имена и удаление файлов, которые больше нигде не используются</summary>
public static class UploadFiles
{
    private static readonly Regex UrlRe = new(@"/uploads/([A-Za-z0-9._-]+)", RegexOptions.Compiled);

    // Имена, которые создаёт сам сервер при загрузке: 32 символа + расширение
    private static readonly Regex OwnNameRe = new(@"^[0-9a-f]{32}\.(jpg|png|webp|svg)$", RegexOptions.Compiled);

    public static string GetDirectory(IWebHostEnvironment env)
    {
        var root = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var dir = Path.Combine(root, "uploads");
        Directory.CreateDirectory(dir);
        return dir;
    }

    public static bool IsOwnName(string name) => OwnNameRe.IsMatch(name);

    /// <summary>
    /// Удаляет загруженные файлы, на которые не ссылается НИ ОДНА сохранённая версия сайта
    /// (включая историю для отката). Файлы моложе часа не трогаем, чтобы не задеть загрузку,
    /// которая ещё не успела сохраниться. Файлы, положенные вручную, никогда не удаляются.
    /// </summary>
    public static async Task CleanupAsync(AppDbContext db, IWebHostEnvironment env)
    {
        try
        {
            var dir = GetDirectory(env);
            var jsons = await db.Revisions.AsNoTracking().Select(r => r.Json).ToListAsync();

            var referenced = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var json in jsons)
            {
                foreach (Match m in UrlRe.Matches(json)) referenced.Add(m.Groups[1].Value);
            }

            var cutoff = DateTime.UtcNow.AddHours(-1);
            foreach (var path in Directory.EnumerateFiles(dir))
            {
                var name = Path.GetFileName(path);
                if (!IsOwnName(name) || referenced.Contains(name)) continue;
                if (File.GetLastWriteTimeUtc(path) > cutoff) continue;
                File.Delete(path);
            }

            // Уменьшенные копии удалённых картинок
            ImageVariants.CleanupOrphans(env);
        }
        catch (Exception)
        {
            // уборка не должна ломать сохранение
        }
    }
}
