using System.Net;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Models;

namespace PortfolioApi.Services;

/// <summary>Тело POST /api/analytics/track. Все поля необязательные: валидирует сервер.</summary>
public sealed record TrackRequest
{
    public string? Sid { get; init; }            // GUID вкладки
    public string? Path { get; init; }
    public string? Referrer { get; init; }
    public string? Language { get; init; }       // navigator.language
    public bool Interacted { get; init; }        // было реальное взаимодействие
    public int? ElapsedMs { get; init; }         // мс от загрузки страницы до отправки
    public bool Webdriver { get; init; }         // navigator.webdriver
    public string? Hp { get; init; }             // honeypot: у людей всегда пусто
    /// <summary>Часы клиента в момент отправки (мс с 1970). Вместе с TrackEvent.T даёт точное время события.</summary>
    public long? SentAt { get; init; }
    public List<TrackEvent>? Events { get; init; }
}

public sealed record TrackEvent
{
    public string? Type { get; init; }
    public string? ProjectId { get; init; }
    public int? TimeSpentMs { get; init; }
    public string? ContactType { get; init; }
    public string? Target { get; init; }
    /// <summary>Часы клиента в момент события (мс с 1970). Сервер берёт только разницу SentAt - T, поэтому неверные часы клиента не мешают.</summary>
    public long? T { get; init; }
    /// <summary>Для page_view: путь страницы.</summary>
    public string? Path { get; init; }
}

public sealed class AnalyticsCollector(
    AppDbContext db,
    VisitorHasher hasher,
    IGeoResolver geo,
    IConfiguration cfg)
{
    private const int MaxEventsPerBatch = 40;
    // У живого человека за визит десятки событий; больше — сверх лимита не записываем
    public const int MaxEventsPerVisit = 2000;
    private const int MaxTimeSpentMs = 30 * 60 * 1000; // больше 30 минут на одной карточке — это не чтение
    // Насколько раньше отправки могло произойти событие (вкладка долго была в фоне); старше — ставим время прихода
    private const long MaxEventAgeMs = 6L * 60 * 60 * 1000;
    private const int MaxVisitStartLagMs = 2 * 60 * 1000;

    private static readonly TimeSpan RxTimeout = TimeSpan.FromMilliseconds(50);
    private const RegexOptions RxOpts = RegexOptions.CultureInvariant | RegexOptions.Compiled;

    private static readonly Regex ProjectIdRx = new(@"^[A-Za-z0-9_\-.:]{1,64}$", RxOpts, RxTimeout);
    private static readonly Regex TokenRx = new(@"^[a-z0-9_\-]{1,32}$", RxOpts, RxTimeout);
    private static readonly Regex LangRx = new(@"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$", RxOpts, RxTimeout);

    /// <returns>false, если пакет некорректный (например, нет Sid).</returns>
    public async Task<bool> IngestAsync(HttpContext ctx, TrackRequest req, CancellationToken ct)
    {
        if (!TryNormalizeSession(req.Sid, out var sid)) return false;

        var now = DateTime.UtcNow;
        var userAgent = Cut(ctx.Request.Headers.UserAgent.ToString(), 400);
        var acceptLanguage = ctx.Request.Headers.AcceptLanguage.ToString();

        var verdict = BotDetector.Detect(new BotSignals(
            UserAgent: userAgent,
            HasAcceptLanguage: !string.IsNullOrWhiteSpace(acceptLanguage),
            Webdriver: req.Webdriver,
            HoneypotFilled: !string.IsNullOrEmpty(req.Hp),
            TooFast: !req.Interacted && (req.ElapsedMs is null or < 1000)));

        // Два пакета одной вкладки могут прийти почти одновременно (sendBeacon без подтверждения):
        // оба не найдут визит и оба попытаются его создать. Уникальный индекс по SessionId
        // отклонит второй, и мы повторяем: теперь визит уже есть.
        for (var attempt = 0; attempt < 2; attempt++)
        {
            var visit = await db.AnalyticsVisits.FirstOrDefaultAsync(v => v.SessionId == sid, ct);

            if (visit is null)
            {
                var geoInfo = geo.Resolve(ctx);
                var referrer = NormalizeReferrer(req.Referrer, ctx, out var referrerHost);

                visit = new AnalyticsVisit
                {
                    SessionId = sid,
                    VisitorHash = hasher.Hash(ClientIp(ctx), userAgent, now),
                    // Начало визита = загрузка страницы: клиент шлёт первый пакет через ~1,5 с (ElapsedMs), не больше 2 минут назад
                    Timestamp = now.AddMilliseconds(-Math.Clamp(req.ElapsedMs ?? 0, 0, MaxVisitStartLagMs)),
                    Path = NormalizePath(req.Path),
                    Referrer = referrer,
                    ReferrerHost = referrerHost,
                    UserAgent = userAgent,
                    Language = NormalizeLanguage(req.Language, acceptLanguage),
                    Country = geoInfo.Country,
                    Region = geoInfo.Region,
                    IsBot = verdict.IsBot,
                    BotReason = verdict.Reason,
                    HasInteraction = req.Interacted,
                    LastSeenAt = now,
                };
                db.AnalyticsVisits.Add(visit);
            }
            else
            {
                visit.LastSeenAt = now;
                if (req.Interacted) visit.HasInteraction = true;

                // Бот мог «проявиться» позже (например, webdriver пришёл не в первом пакете)
                if (verdict.IsBot && !visit.IsBot)
                {
                    visit.IsBot = true;
                    visit.BotReason = verdict.Reason;
                }
            }

            // Не больше MaxEventsPerVisit событий на визит: иначе одну вкладку можно раздуть пакетами
            // (60 в минуту × 40 событий) и открытие истории визитов в админке съест память сервера.
            // «Пульс» (LastSeenAt) при этом обновляется как обычно
            var room = MaxEventsPerVisit - (visit.Id == 0 ? 0 : await db.AnalyticsEvents.CountAsync(e => e.VisitId == visit.Id, ct));
            foreach (var e in SanitizeEvents(req.Events, now, req.SentAt).Take(Math.Max(0, room)))
            {
                // Событие не раньше начала визита (у первого пакета начало = время прихода)
                if (e.Timestamp < visit.Timestamp) e.Timestamp = visit.Timestamp;
                visit.Events.Add(e);
            }

            try
            {
                await db.SaveChangesAsync(ct);
                return true;
            }
            catch (DbUpdateException) when (attempt == 0)
            {
                db.ChangeTracker.Clear();
            }
        }

        return false;
    }

    // ---------- Проверка и очистка входных данных ----------

    /// <summary>
    /// Время события по серверным часам: время прихода минус «сколько прошло на клиенте от события до отправки».
    /// Нет T или SentAt (старый клиент), разница отрицательная или больше MaxEventAgeMs — время прихода.
    /// </summary>
    private static DateTime EventTime(DateTime now, long? sentAt, long? t)
    {
        if (sentAt is not { } s || t is not { } at) return now;
        var age = s - at;
        return age is >= 0 and <= MaxEventAgeMs ? now.AddMilliseconds(-age) : now;
    }

    private static List<AnalyticsEvent> SanitizeEvents(List<TrackEvent>? raw, DateTime batchTime, long? sentAt)
    {
        var result = new List<AnalyticsEvent>();
        if (raw is null) return result;

        foreach (var e in raw.Take(MaxEventsPerBatch))
        {
            var now = EventTime(batchTime, sentAt, e.T);
            switch (e.Type?.Trim().ToLowerInvariant())
            {
                case AnalyticsEventTypes.ProjectView:
                    if (e.ProjectId is { } projectId && SafeIsMatch(ProjectIdRx, projectId))
                    {
                        result.Add(new AnalyticsEvent
                        {
                            Timestamp = now,
                            Type = AnalyticsEventTypes.ProjectView,
                            ProjectId = projectId,
                            TimeSpentMs = Math.Clamp(e.TimeSpentMs ?? 0, 0, MaxTimeSpentMs),
                        });
                    }
                    break;

                case AnalyticsEventTypes.ContactCopy:
                    if (Token(e.ContactType) is { } copied)
                        result.Add(new AnalyticsEvent { Timestamp = now, Type = AnalyticsEventTypes.ContactCopy, ContactType = copied });
                    break;

                case AnalyticsEventTypes.ContactClick:
                    if (Token(e.ContactType) is { } clicked)
                        result.Add(new AnalyticsEvent { Timestamp = now, Type = AnalyticsEventTypes.ContactClick, ContactType = clicked });
                    break;

                case AnalyticsEventTypes.SocialClick:
                    if (Token(e.Target) is { } target)
                        result.Add(new AnalyticsEvent { Timestamp = now, Type = AnalyticsEventTypes.SocialClick, Target = target });
                    break;

                case AnalyticsEventTypes.PageView:
                    // Только путь: без домена, query и #hash (NormalizePath)
                    if (!string.IsNullOrWhiteSpace(e.Path))
                        result.Add(new AnalyticsEvent { Timestamp = now, Type = AnalyticsEventTypes.PageView, Target = NormalizePath(e.Path) });
                    break;
            }
        }

        return result;
    }

    private static bool SafeIsMatch(Regex rx, string value)
    {
        try { return rx.IsMatch(value); }
        catch (RegexMatchTimeoutException) { return false; }
    }

    private static string? Token(string? value)
    {
        var t = value?.Trim().ToLowerInvariant();
        return t is not null && SafeIsMatch(TokenRx, t) ? t : null;
    }

    private static bool TryNormalizeSession(string? raw, out string sid)
    {
        sid = "";
        if (string.IsNullOrWhiteSpace(raw) || raw.Length > 64 || !Guid.TryParse(raw, out var guid)) return false;
        sid = guid.ToString("N");
        return true;
    }

    /// <summary>Только путь: без домена, query и #hash (в них бывают токены и почта).</summary>
    private static string NormalizePath(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "/";

        var p = raw.Trim();
        if (Uri.TryCreate(p, UriKind.Absolute, out var abs)) p = abs.AbsolutePath;

        var cut = p.IndexOfAny(new[] { '?', '#' });
        if (cut >= 0) p = p[..cut];

        p = new string(p.Where(c => !char.IsControl(c)).ToArray());
        if (!p.StartsWith('/')) p = "/" + p;

        return Cut(p, 300) ?? "/";
    }

    /// <summary>Реферер без query. Переходы со своего же сайта не считаем реферером.</summary>
    private string? NormalizeReferrer(string? raw, HttpContext ctx, out string? host)
    {
        host = null;
        if (string.IsNullOrWhiteSpace(raw) || raw.Length > 2000) return null;

        if (!Uri.TryCreate(raw.Trim(), UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            return null;

        var h = uri.Host.ToLowerInvariant();
        if (IsOwnHost(h, ctx)) return null;

        host = Cut(h, 255);
        return Cut($"{uri.Scheme}://{uri.Host}{uri.AbsolutePath}", 500);
    }

    private bool IsOwnHost(string host, HttpContext ctx)
    {
        if (host.Equals(ctx.Request.Host.Host, StringComparison.OrdinalIgnoreCase)) return true;

        foreach (var origin in cfg.GetSection("Cors:AllowedOrigins").GetChildren())
        {
            if (Uri.TryCreate(origin.Value, UriKind.Absolute, out var u) &&
                u.Host.Equals(host, StringComparison.OrdinalIgnoreCase))
                return true;
        }

        return false;
    }

    private static string? NormalizeLanguage(string? clientLanguage, string acceptLanguage)
    {
        var candidate = clientLanguage?.Trim();
        if (string.IsNullOrEmpty(candidate) || candidate.Length > 16 || !SafeIsMatch(LangRx, candidate))
        {
            // Accept-Language: "pl-PL,pl;q=0.9,en;q=0.8" -> "pl-PL"
            var first = acceptLanguage.Split(',')[0].Split(';')[0].Trim();
            candidate = first.Length is > 0 and <= 16 && SafeIsMatch(LangRx, first) ? first : null;
        }

        return candidate;
    }

    /// <summary>
    /// IP посетителя. За nginx его уже подставил UseForwardedHeaders (X-Forwarded-For).
    /// За Cloudflare можно доверять CF-Connecting-IP, но только если бэкенд недоступен напрямую:
    /// Analytics:TrustCloudflareHeaders = true.
    /// </summary>
    private string ClientIp(HttpContext ctx)
    {
        if (cfg.GetValue("Analytics:TrustCloudflareHeaders", false) &&
            IPAddress.TryParse(ctx.Request.Headers["CF-Connecting-IP"].ToString(), out var cf))
            return cf.ToString();

        return ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }

    private static string? Cut(string? value, int max) =>
        value is null ? null : value.Length <= max ? value : value[..max];
}
