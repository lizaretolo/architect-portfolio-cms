using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Models;

namespace PortfolioApi.Services;

public sealed record NamedCount(string Key, int Count);

/// <summary>
/// Агрегаты для админки. Для портфолио строк мало (тысячи, максимум сотни тысяч за год),
/// поэтому читаем узкие проекции и считаем в памяти: так результат не зависит от того,
/// какие функции дат умеет переводить в SQL провайдер SQLite.
///
/// Диапазоны (range):
///   day     — последние 24 часа, столбцы по часам
///   week    — последние 7 дней, по дням
///   month   — последние 30 дней, по дням
///   quarter — последние 13 недель, по неделям (неделя начинается в понедельник)
///   year    — последние 12 месяцев, по месяцам
///   all     — с первого визита; шаг выбирается по длине периода (дни / недели / месяцы)
/// Все границы считаются по UTC.
/// </summary>
public sealed class AnalyticsStats(AppDbContext db)
{
    private enum Bucket { Hour, Day, Week, Month }

    // Вкладку, забытую открытой на сутки, не считаем «сутками на сайте»
    private const double MaxSessionMs = 60 * 60 * 1000;

    private sealed record VisitRow(
        long Id, DateTime Timestamp, DateTime? LastSeenAt, string VisitorHash, bool IsBot,
        string? BotReason, string? Country, string? Region, string? Language, string? ReferrerHost);

    private sealed record EventRow(
        long VisitId, string Type, string? ProjectId, int? TimeSpentMs, string? ContactType, string? Target);

    public async Task<object> GetAsync(string range, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var today = Floor(now, Bucket.Day);

        Bucket bucket;
        DateTime rangeStart;

        switch (range)
        {
            case "day":
                bucket = Bucket.Hour;
                rangeStart = Floor(now, Bucket.Hour).AddHours(-23);
                break;
            case "week":
                bucket = Bucket.Day;
                rangeStart = today.AddDays(-6);
                break;
            case "month":
                bucket = Bucket.Day;
                rangeStart = today.AddDays(-29);
                break;
            case "quarter":
                bucket = Bucket.Week;
                rangeStart = Floor(today, Bucket.Week).AddDays(-7 * 12);
                break;
            case "year":
                bucket = Bucket.Month;
                rangeStart = Floor(now, Bucket.Month).AddMonths(-11);
                break;
            default: // "all"
            {
                var first = await db.AnalyticsVisits.AsNoTracking()
                    .OrderBy(v => v.Timestamp)
                    .Select(v => (DateTime?)v.Timestamp)
                    .FirstOrDefaultAsync(ct);

                var firstDay = first is null
                    ? today.AddDays(-13)
                    : Floor(DateTime.SpecifyKind(first.Value, DateTimeKind.Utc), Bucket.Day);

                // Даже если сайт собирает данные только пару дней, показываем минимум 14 дней:
                // график из одной точки ничего не говорит
                var minStart = today.AddDays(-13);
                if (firstDay > minStart) firstDay = minStart;

                var spanDays = (today - firstDay).TotalDays;
                bucket = spanDays <= 90 ? Bucket.Day : spanDays <= 540 ? Bucket.Week : Bucket.Month;
                rangeStart = Floor(firstDay, bucket);
                break;
            }
        }

        var current = Floor(now, bucket);

        var visits = await db.AnalyticsVisits.AsNoTracking()
            .Where(v => v.Timestamp >= rangeStart)
            .Select(v => new VisitRow(
                v.Id, v.Timestamp, v.LastSeenAt, v.VisitorHash, v.IsBot,
                v.BotReason, v.Country, v.Region, v.Language, v.ReferrerHost))
            .ToListAsync(ct);

        // События ботов в статистику не попадают
        var events = await db.AnalyticsEvents.AsNoTracking()
            .Where(e => e.Timestamp >= rangeStart && !e.Visit.IsBot)
            .Select(e => new EventRow(e.VisitId, e.Type, e.ProjectId, e.TimeSpentMs, e.ContactType, e.Target))
            .ToListAsync(ct);

        var humans = visits.Where(v => !v.IsBot).ToList();
        var bots = visits.Where(v => v.IsBot).ToList();
        var visitsById = visits.ToDictionary(v => v.Id);

        // ---- График по датам (пустые интервалы заполняем нулями) ----
        var byBucket = visits
            .GroupBy(v => Floor(DateTime.SpecifyKind(v.Timestamp, DateTimeKind.Utc), bucket))
            .ToDictionary(g => g.Key, g => g.ToList());

        var series = new List<object>();
        for (var t = rangeStart; t <= current; t = Next(t, bucket))
        {
            IReadOnlyList<VisitRow> list = byBucket.TryGetValue(t, out var found) ? found : Array.Empty<VisitRow>();
            var h = list.Where(v => !v.IsBot).ToList();
            series.Add(new
            {
                bucket = t,
                humans = h.Count,
                bots = list.Count - h.Count,
                uniqueVisitors = h.Select(v => v.VisitorHash).Distinct().Count(),
            });
        }

        // ---- Топ проектов по удержанию времени ----
        var topProjects = events
            .Where(e => e.Type == AnalyticsEventTypes.ProjectView && e.ProjectId != null)
            .GroupBy(e => e.ProjectId!)
            .Select(g =>
            {
                // Один человек мог прислать несколько project_view по одному проекту (частичные отправки):
                // «просмотром» считаем пару «визит + проект», а время суммируем.
                var views = g.Select(e => e.VisitId).Distinct().Count();
                var total = g.Sum(e => (long)(e.TimeSpentMs ?? 0));
                var viewers = g
                    .Select(e => visitsById.TryGetValue(e.VisitId, out var v) ? v.VisitorHash : "v" + e.VisitId)
                    .Distinct()
                    .Count();

                return new
                {
                    projectId = g.Key,
                    views,
                    uniqueViewers = viewers,
                    totalTimeMs = total,
                    avgTimeMs = views == 0 ? 0 : total / views,
                };
            })
            .OrderByDescending(x => x.totalTimeMs)
            .ThenByDescending(x => x.views)
            .Take(10)
            .ToList();

        // ---- Средняя длительность визита человека ----
        // LastSeenAt - Timestamp. Приблизительно: клиент шлёт «пульс» раз в 30 секунд и при уходе со страницы.
        // Старые визиты без LastSeenAt в среднее не входят.
        var durations = humans
            .Where(v => v.LastSeenAt.HasValue)
            .Select(v => Math.Clamp((v.LastSeenAt.GetValueOrDefault() - v.Timestamp).TotalMilliseconds, 0, MaxSessionMs))
            .ToList();
        long? avgSessionMs = durations.Count == 0 ? null : (long)durations.Average();

        var uniqueHumans = humans.Select(v => v.VisitorHash).Distinct().Count();

        return new
        {
            range,
            rangeStart,
            rangeEnd = now,
            bucket = bucket.ToString().ToLowerInvariant(),   // hour | day | week | month

            totals = new
            {
                visits = visits.Count,
                humans = humans.Count,
                bots = bots.Count,
                botShare = visits.Count == 0 ? 0 : Math.Round(bots.Count * 100.0 / visits.Count, 1),
                uniqueVisitors = uniqueHumans,
                avgSessionMs,
            },

            series,

            humanVsBot = new
            {
                humans = humans.Count,
                bots = bots.Count,
                botReasons = Top(bots, v => v.BotReason ?? "unknown", 30),
            },

            topProjects,

            contacts = new
            {
                copies = Top(events.Where(e => e.Type == AnalyticsEventTypes.ContactCopy), e => e.ContactType ?? "unknown", 10),
                clicks = Top(events.Where(e => e.Type == AnalyticsEventTypes.ContactClick), e => e.ContactType ?? "unknown", 10),
            },

            socials = Top(events.Where(e => e.Type == AnalyticsEventTypes.SocialClick), e => e.Target ?? "unknown", 10),

            countries = Top(humans, v => v.Country ?? "unknown", 20),
            // "PL-MZ": код страны и код региона из заголовка прокси (если он его передаёт)
            regions = Top(
                humans.Where(v => !string.IsNullOrEmpty(v.Region)),
                v => v.Country is null ? v.Region ?? "" : $"{v.Country}-{v.Region}",
                10),
            languages = Top(humans, v => PrimaryLanguage(v.Language), 10),
            referrers = Top(humans, v => v.ReferrerHost ?? "(direct)", 10),
        };
    }

    private static List<NamedCount> Top<T>(IEnumerable<T> source, Func<T, string> key, int take) =>
        source
            .GroupBy(key)
            .Select(g => new NamedCount(g.Key, g.Count()))
            .OrderByDescending(x => x.Count)
            .ThenBy(x => x.Key, StringComparer.Ordinal)
            .Take(take)
            .ToList();

    // "pl-PL" -> "pl"
    private static string PrimaryLanguage(string? language) =>
        string.IsNullOrEmpty(language) ? "unknown" : language.Split('-')[0].ToLowerInvariant();

    private static DateTime Floor(DateTime t, Bucket b) => b switch
    {
        Bucket.Hour => new DateTime(t.Year, t.Month, t.Day, t.Hour, 0, 0, DateTimeKind.Utc),
        Bucket.Day => new DateTime(t.Year, t.Month, t.Day, 0, 0, 0, DateTimeKind.Utc),
        // Неделя с понедельника: Mon=1 -> 0 дней назад, Sun=0 -> 6 дней назад
        Bucket.Week => new DateTime(t.Year, t.Month, t.Day, 0, 0, 0, DateTimeKind.Utc)
            .AddDays(-(((int)t.DayOfWeek + 6) % 7)),
        _ => new DateTime(t.Year, t.Month, 1, 0, 0, 0, DateTimeKind.Utc),
    };

    private static DateTime Next(DateTime t, Bucket b) => b switch
    {
        Bucket.Hour => t.AddHours(1),
        Bucket.Day => t.AddDays(1),
        Bucket.Week => t.AddDays(7),
        _ => t.AddMonths(1),
    };
}
