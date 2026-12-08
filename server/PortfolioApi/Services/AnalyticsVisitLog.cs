using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;

namespace PortfolioApi.Services;

/// <summary>
/// История визитов для админки (вкладка «Visits»): визиты за промежуток времени и что в них происходило.
/// Промежуток задаёт клиент (from/to в UTC: «день» в часовом поясе администратора), не длиннее MaxRange.
/// Наружу не уходят: IP (его и нет в базе), SessionId, полный хэш посетителя (только короткая метка для «тот же человек»).
/// </summary>
public static class AnalyticsVisitLog
{
    public static readonly TimeSpan MaxRange = TimeSpan.FromDays(8);
    private const int MaxVisits = 500;
    private const int MaxEventsPerVisit = 300;
    /// <summary>Всего событий обычных визитов в одном ответе (500 визитов × десятки событий с запасом)</summary>
    private const int MaxEventsTotal = 20_000;
    /// <summary>Сколько визитов с больше чем MaxEventsPerVisit событий читаем (каждый отдельным запросом); остальные — без хронологии</summary>
    private const int MaxBigVisits = 20;

    private sealed record EventRow(long VisitId, long Id, DateTime Timestamp, string Type, string? ProjectId, int? TimeSpentMs, string? ContactType, string? Target);

    private static DateTime Utc(DateTime t) => DateTime.SpecifyKind(t, DateTimeKind.Utc);

    /// <param name="who">humans | bots | all</param>
    public static async Task<object> GetAsync(AppDbContext db, DateTime from, DateTime to, string who, CancellationToken ct)
    {
        var q = db.AnalyticsVisits.AsNoTracking().Where(v => v.Timestamp >= from && v.Timestamp < to);
        if (who == "humans") q = q.Where(v => !v.IsBot);
        else if (who == "bots") q = q.Where(v => v.IsBot);

        var total = await q.CountAsync(ct);
        var visits = await q
            .OrderByDescending(v => v.Timestamp)
            .Take(MaxVisits)
            .Select(v => new
            {
                v.Id, v.Timestamp, v.LastSeenAt, v.VisitorHash, v.Path, v.ReferrerHost, v.Referrer, v.UserAgent,
                v.Language, v.Country, v.Region, v.IsBot, v.BotReason, v.HasInteraction,
            })
            .ToListAsync(ct);

        // События читаем с ограничениями, чтобы раздутый визит не съел память сервера:
        // сначала сколько событий у каждого визита; обычные (≤ MaxEventsPerVisit) читаем одним запросом,
        // но не больше MaxEventsTotal строк; у больших берём только первые MaxEventsPerVisit, каждому отдельным запросом
        var ids = visits.Select(v => v.Id).ToList();
        var counts = ids.Count == 0
            ? new Dictionary<long, int>()
            : await db.AnalyticsEvents.AsNoTracking()
                .Where(e => ids.Contains(e.VisitId))
                .GroupBy(e => e.VisitId)
                .Select(g => new { g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Key, x => x.Count, ct);
        var small = counts.Where(c => c.Value <= MaxEventsPerVisit).Select(c => c.Key).ToList();
        var big = counts.Where(c => c.Value > MaxEventsPerVisit).Select(c => c.Key).Take(MaxBigVisits).ToList();

        var events = small.Count == 0
            ? []
            : await db.AnalyticsEvents.AsNoTracking()
                .Where(e => small.Contains(e.VisitId))
                .OrderBy(e => e.Timestamp).ThenBy(e => e.Id)
                .Take(MaxEventsTotal)
                .Select(e => new EventRow(e.VisitId, e.Id, e.Timestamp, e.Type, e.ProjectId, e.TimeSpentMs, e.ContactType, e.Target))
                .ToListAsync(ct);
        foreach (var visitId in big)
        {
            events.AddRange(await db.AnalyticsEvents.AsNoTracking()
                .Where(e => e.VisitId == visitId)
                .OrderBy(e => e.Timestamp).ThenBy(e => e.Id)
                .Take(MaxEventsPerVisit)
                .Select(e => new EventRow(e.VisitId, e.Id, e.Timestamp, e.Type, e.ProjectId, e.TimeSpentMs, e.ContactType, e.Target))
                .ToListAsync(ct));
        }
        var eventsByVisit = events.GroupBy(e => e.VisitId).ToDictionary(g => g.Key, g => g.Take(MaxEventsPerVisit).ToList());

        // «Уже был раньше»: тот же обезличенный посетитель заходил до этого визита.
        // При Analytics:RotateDaily = true номер меняется каждый день, поэтому узнаём только повторы в тот же день.
        var hashes = visits.Select(v => v.VisitorHash).Distinct().ToList();
        var firstSeen = hashes.Count == 0
            ? new Dictionary<string, DateTime>()
            : await db.AnalyticsVisits.AsNoTracking()
                .Where(v => hashes.Contains(v.VisitorHash))
                .GroupBy(v => v.VisitorHash)
                .Select(g => new { Hash = g.Key, First = g.Min(v => v.Timestamp) })
                .ToDictionaryAsync(x => x.Hash, x => x.First, ct);

        return new
        {
            from,
            to,
            total,
            truncated = total > visits.Count,
            visits = visits.Select(v =>
            {
                var start = Utc(v.Timestamp);
                var last = v.LastSeenAt is { } l ? Utc(l) : start;
                var evs = eventsByVisit.TryGetValue(v.Id, out var list) ? list : [];
                var end = evs.Count > 0 && Utc(evs[^1].Timestamp) > last ? Utc(evs[^1].Timestamp) : last;
                return new
                {
                    id = v.Id,
                    start,
                    end,
                    durationMs = (long)Math.Max(0, (end - start).TotalMilliseconds),
                    // Короткая метка обезличенного посетителя: одинаковая у визитов одного человека (в пределах дня при RotateDaily)
                    visitor = v.VisitorHash.Length >= 6 ? v.VisitorHash[..6] : v.VisitorHash,
                    returning = firstSeen.TryGetValue(v.VisitorHash, out var first) && first < v.Timestamp,
                    device = UserAgentInfo.Parse(v.UserAgent, v.IsBot),
                    userAgent = v.UserAgent,
                    path = v.Path,
                    referrerHost = v.ReferrerHost,
                    referrer = v.Referrer,
                    language = v.Language,
                    country = v.Country,
                    region = v.Region,
                    isBot = v.IsBot,
                    botReason = v.BotReason,
                    interacted = v.HasInteraction,
                    events = evs.Select(e => new
                    {
                        at = Utc(e.Timestamp),
                        type = e.Type,
                        projectId = e.ProjectId,
                        timeSpentMs = e.TimeSpentMs,
                        contactType = e.ContactType,
                        target = e.Target,
                    }),
                };
            }),
        };
    }
}
