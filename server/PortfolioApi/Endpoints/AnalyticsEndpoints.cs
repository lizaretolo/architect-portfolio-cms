using System.Text.Json;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.OutputCaching;
using PortfolioApi.Data;
using PortfolioApi.Services;

namespace PortfolioApi.Endpoints;

public static class AnalyticsEndpoints
{
    private const long MaxBodyBytes = 32_768; // батч из 40 событий занимает 3-5 КБ

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void MapAnalyticsEndpoints(this WebApplication app)
    {
        // ---------- Публичный приём событий ----------
        // Клиент шлёт тело как text/plain (так sendBeacon не вызывает CORS-preflight),
        // поэтому JSON читаем прямо из потока, не глядя на Content-Type.
        app.MapPost("/api/analytics/track", async (
                HttpContext ctx,
                AnalyticsCollector collector,
                CancellationToken ct) =>
            {
                var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
                if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxBodyBytes;

                // Свои визиты (вы вошли в админку) не считаем
                if (ctx.User.Identity?.IsAuthenticated == true) return Results.NoContent();

                TrackRequest? req;
                try
                {
                    req = await JsonSerializer.DeserializeAsync<TrackRequest>(ctx.Request.Body, Json, ct);
                }
                catch (BadHttpRequestException)
                {
                    return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
                }
                catch (JsonException)
                {
                    return Results.BadRequest();
                }

                if (req is null) return Results.BadRequest();

                return await collector.IngestAsync(ctx, req, ct)
                    ? Results.NoContent()
                    : Results.BadRequest();
            })
            .RequireRateLimiting("analytics");

        // ---------- Статистика: только администратор ----------
        // NoCache обязателен: в Program.cs включён кэш ответов на 5 минут для всех GET.
        app.MapGet("/api/analytics/stats", async (
                string? range,
                AnalyticsStats stats,
                CancellationToken ct) =>
            {
                var r = (range ?? "week").Trim().ToLowerInvariant();
                if (r is not ("day" or "week" or "month" or "quarter" or "year" or "all"))
                    return Results.BadRequest(new { error = "range must be one of: day, week, month, quarter, year, all." });

                return Results.Json(await stats.GetAsync(r, ct));
            })
            .RequireAuthorization()
            .RequireRateLimiting("api")
            .CacheOutput(p => p.NoCache());

        // ---------- История визитов: только администратор ----------
        // from/to: ISO-время (UTC или со смещением), промежуток не длиннее 8 дней. who: humans | bots | all
        app.MapGet("/api/analytics/visits", async (
                string? from,
                string? to,
                string? who,
                AppDbContext db,
                CancellationToken ct) =>
            {
                if (!TryParseTime(from, out var start) || !TryParseTime(to, out var end) || end <= start)
                    return Results.BadRequest(new { error = "from and to must be ISO date-times, from < to." });
                if (end - start > AnalyticsVisitLog.MaxRange)
                    return Results.BadRequest(new { error = "The range must not be longer than 8 days." });

                var w = (who ?? "humans").Trim().ToLowerInvariant();
                if (w is not ("humans" or "bots" or "all"))
                    return Results.BadRequest(new { error = "who must be one of: humans, bots, all." });

                return Results.Json(await AnalyticsVisitLog.GetAsync(db, start, end, w, ct));
            })
            .RequireAuthorization()
            .RequireRateLimiting("api")
            .CacheOutput(p => p.NoCache());
    }

    /// <summary>
    /// Безвозвратное удаление статистики (окно аналитики в админке).
    /// Путь под /api/admin: его закрывает проверка Origin (Security/OriginCheck.cs, CSRF), плюс вход и своя
    /// строгая частота запросов ("danger"). Сначала клиент спрашивает с dryRun = true — сколько будет удалено,
    /// потом удаляет; для массового удаления сервер требует confirm = "DELETE" (то самое слово, что вводит админ).
    ///   mode "all"   — всё (bots = true: только ботов)
    ///   mode "range" — визиты, начавшиеся в [from, to) (bots = true: только ботов)
    ///   mode "visit" — один визит visitId
    /// </summary>
    public static void MapAnalyticsAdminEndpoints(this WebApplication app)
    {
        app.MapPost("/api/admin/analytics/delete", async (
                AnalyticsDeleteRequest req,
                AppDbContext db,
                ILoggerFactory logs,
                CancellationToken ct) =>
            {
                var mode = (req.Mode ?? "").Trim().ToLowerInvariant();
                IQueryable<PortfolioApi.Models.AnalyticsVisit> visits = db.AnalyticsVisits;
                switch (mode)
                {
                    case "all":
                        break;
                    case "range":
                        if (!TryParseTime(req.From, out var start) || !TryParseTime(req.To, out var end) || end <= start)
                            return Results.BadRequest(new { error = "from and to must be ISO date-times, from < to." });
                        visits = visits.Where(v => v.Timestamp >= start && v.Timestamp < end);
                        break;
                    case "visit":
                        if (req.VisitId is not > 0) return Results.BadRequest(new { error = "visitId is required." });
                        var id = req.VisitId.Value;
                        visits = visits.Where(v => v.Id == id);
                        break;
                    default:
                        return Results.BadRequest(new { error = "mode must be one of: all, range, visit." });
                }
                if (req.Bots && mode != "visit") visits = visits.Where(v => v.IsBot);

                var ids = visits.Select(v => v.Id);
                var visitCount = await visits.CountAsync(ct);
                var eventCount = await db.AnalyticsEvents.Where(e => ids.Contains(e.VisitId)).CountAsync(ct);
                if (req.DryRun) return Results.Json(new { visits = visitCount, events = eventCount, deleted = false });

                if (mode != "visit" && req.Confirm != "DELETE")
                    return Results.BadRequest(new { error = "Type DELETE to confirm." });

                // Сначала события (не надеемся на ON DELETE CASCADE в SQLite), потом визиты; одной транзакцией
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                var events = await db.AnalyticsEvents.Where(e => ids.Contains(e.VisitId)).ExecuteDeleteAsync(ct);
                var removed = await visits.ExecuteDeleteAsync(ct);
                await tx.CommitAsync(ct);

                logs.CreateLogger("AnalyticsDelete").LogWarning(
                    "Analytics deleted by admin: mode {Mode}, bots only {Bots}, from {From}, to {To}, visit {Visit}: {Visits} visits, {Events} events.",
                    mode, req.Bots, req.From, req.To, req.VisitId, removed, events);
                return Results.Json(new { visits = removed, events, deleted = true });
            })
            .RequireAuthorization()
            .RequireRateLimiting("danger")
            .CacheOutput(p => p.NoCache());
    }

    private static bool TryParseTime(string? raw, out DateTime utc)
    {
        utc = default;
        if (string.IsNullOrWhiteSpace(raw) || raw.Length > 40) return false;
        if (!DateTimeOffset.TryParse(raw, System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.AssumeUniversal, out var dto)) return false;
        utc = dto.UtcDateTime;
        return true;
    }
}

/// <summary>Тело запроса удаления статистики (см. MapAnalyticsAdminEndpoints)</summary>
public sealed record AnalyticsDeleteRequest(
    string? Mode,
    bool Bots,
    string? From,
    string? To,
    long? VisitId,
    bool DryRun,
    string? Confirm);
