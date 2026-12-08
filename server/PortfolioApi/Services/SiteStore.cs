using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Models;

namespace PortfolioApi.Services;

public record SaveResult(bool Conflict, int Revision);

/// <summary>Одна запись в истории версий (без самого документа)</summary>
public record RevisionInfo(int Id, DateTime CreatedUtc, string CreatedBy, string Summary, bool Current);

/// <summary>Хранилище версий сайта: каждая запись это полный документ сайта в JSON.</summary>
public class SiteStore(AppDbContext db)
{
    /// <summary>Единые настройки JSON: имена полей с маленькой буквы, как во фронтенде</summary>
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private const int KeepRevisions = 50;

    /// <summary>Создаёт таблицу версий и, если версий ещё нет, переносит в неё данные из старых таблиц.</summary>
    public static void EnsureInitial(AppDbContext db)
    {
        // Нужна для уже существующих баз: EnsureCreated добавляет таблицы только в пустую базу
        db.Database.ExecuteSqlRaw(
            """
            CREATE TABLE IF NOT EXISTS "DocumentRevisions" (
                "Id" INTEGER NOT NULL CONSTRAINT "PK_DocumentRevisions" PRIMARY KEY AUTOINCREMENT,
                "CreatedUtc" TEXT NOT NULL,
                "Json" TEXT NOT NULL,
                "CreatedBy" TEXT NOT NULL
            )
            """);

        if (db.Revisions.Any()) return;

        var document = LegacyImporter.Build(db);
        db.Revisions.Add(new DocumentRevision
        {
            CreatedUtc = DateTime.UtcNow,
            Json = JsonSerializer.Serialize(document, Json),
            CreatedBy = "import"
        });
        db.SaveChanges();
    }

    public async Task<(int Revision, SiteDocument Document)?> GetLatestAsync()
    {
        var rev = await db.Revisions.AsNoTracking().OrderByDescending(r => r.Id).FirstOrDefaultAsync();
        if (rev is null) return null;

        return (rev.Id, Parse(rev.Json));
    }

    public async Task<SiteDocument?> GetRevisionAsync(int id)
    {
        var rev = await db.Revisions.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
        return rev is null ? null : Parse(rev.Json);
    }

    /// <summary>История версий: от новых к старым</summary>
    public async Task<List<RevisionInfo>> ListRevisionsAsync()
    {
        var rows = await db.Revisions.AsNoTracking().OrderByDescending(r => r.Id).ToListAsync();
        var latestId = rows.FirstOrDefault()?.Id ?? 0;

        return rows
            .Select(r => new RevisionInfo(
                r.Id,
                DateTime.SpecifyKind(r.CreatedUtc, DateTimeKind.Utc),
                r.CreatedBy,
                Summarize(r.Json),
                r.Id == latestId))
            .ToList();
    }

    /// <summary>
    /// Сохраняет новую версию. Если за это время сайт уже сохранили в другом месте
    /// (baseRevision устарел), ничего не меняет и сообщает о конфликте.
    /// </summary>
    public async Task<SaveResult> SaveAsync(SiteDocument doc, int baseRevision, string user)
    {
        await using var tx = await db.Database.BeginTransactionAsync();

        var latestId = await db.Revisions
            .OrderByDescending(r => r.Id)
            .Select(r => r.Id)
            .FirstOrDefaultAsync();

        if (latestId != baseRevision) return new SaveResult(true, latestId);

        var id = await InsertAsync(doc, user);
        await tx.CommitAsync();
        return new SaveResult(false, id);
    }

    /// <summary>Откат: старая версия становится НОВОЙ записью, история при этом не стирается</summary>
    public async Task<int> AppendAsync(SiteDocument doc, string createdBy)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        var id = await InsertAsync(doc, createdBy);
        await tx.CommitAsync();
        return id;
    }

    private async Task<int> InsertAsync(SiteDocument doc, string createdBy)
    {
        var revision = new DocumentRevision
        {
            CreatedUtc = DateTime.UtcNow,
            Json = JsonSerializer.Serialize(doc, Json),
            CreatedBy = createdBy
        };
        db.Revisions.Add(revision);
        await db.SaveChangesAsync();

        // Храним последние версии: это резервные копии на случай ошибки
        var cutoff = revision.Id - KeepRevisions;
        await db.Revisions.Where(r => r.Id <= cutoff).ExecuteDeleteAsync();

        return revision.Id;
    }

    private static SiteDocument Parse(string json) =>
        JsonSerializer.Deserialize<SiteDocument>(json, Json) ?? new SiteDocument();

    private static string Summarize(string json)
    {
        try
        {
            var d = Parse(json);
            var pages = d.Projects.Count(p => p.Page is not null);
            return $"{d.Projects.Count} projects ({pages} with a page) · {d.Cv.Count} CV entries · {d.Contacts.Count} contact rows";
        }
        catch (JsonException)
        {
            return "";
        }
    }
}
