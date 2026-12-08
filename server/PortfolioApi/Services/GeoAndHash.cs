using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace PortfolioApi.Services;

public readonly record struct GeoInfo(string? Country, string? Region);

/// <summary>
/// Определение страны/региона. Сейчас — по заголовкам прокси (см. HeaderGeoResolver).
/// Чтобы подключить MaxMind GeoLite2 позже, достаточно написать другую реализацию
/// и заменить регистрацию в Program.cs: AddSingleton&lt;IGeoResolver, MyMaxMindResolver&gt;().
/// </summary>
public interface IGeoResolver
{
    GeoInfo Resolve(HttpContext ctx);
}

/// <summary>
/// Читает заголовки Cloudflare / nginx (geoip2) / CloudFront / Vercel.
/// ВАЖНО: эти заголовки можно подделать, если до бэкенда можно достучаться напрямую.
/// Держите Kestrel закрытым (слушает localhost, снаружи только nginx/Cloudflare),
/// а nginx пусть перезаписывает X-Country-Code своим значением.
///
/// Маппинг и заглушка (appsettings.json):
///   "Analytics": {
///     "FallbackCountry": "PL",                    // если заголовка нет (например, локальная разработка)
///     "CountryMap": { "UK": "GB", "XK": "RS" }    // переименование кодов; пустое значение = «неизвестно»
///   }
/// </summary>
public sealed class HeaderGeoResolver : IGeoResolver
{
    private static readonly string[] CountryHeaders =
        ["CF-IPCountry", "X-Country-Code", "CloudFront-Viewer-Country", "X-Vercel-IP-Country"];

    private static readonly string[] RegionHeaders = ["CF-Region-Code", "X-Region-Code", "X-Region"];

    private readonly Dictionary<string, string> _map = new(StringComparer.OrdinalIgnoreCase);
    private readonly string? _fallback;

    public HeaderGeoResolver(IConfiguration cfg)
    {
        foreach (var item in cfg.GetSection("Analytics:CountryMap").GetChildren())
        {
            if (item.Value is not null) _map[item.Key] = item.Value;
        }
        _fallback = NormalizeCountry(cfg["Analytics:FallbackCountry"]);
    }

    public GeoInfo Resolve(HttpContext ctx)
    {
        string? country = null;
        foreach (var header in CountryHeaders)
        {
            country = NormalizeCountry(ctx.Request.Headers[header].ToString());
            if (country is not null) break;
        }

        if (country is not null && _map.TryGetValue(country, out var mapped))
            country = NormalizeCountry(mapped);

        country ??= _fallback;

        string? region = null;
        foreach (var header in RegionHeaders)
        {
            region = CleanRegion(ctx.Request.Headers[header].ToString());
            if (region is not null) break;
        }

        return new GeoInfo(country, region);
    }

    // "XX" (неизвестно) и "T1" (Tor) не считаем страной
    private static string? NormalizeCountry(string? value)
    {
        var v = value?.Trim().ToUpperInvariant();
        return v is { Length: 2 } && v.All(char.IsAsciiLetterUpper) && v != "XX" ? v : null;
    }

    private static string? CleanRegion(string? value)
    {
        var v = value?.Trim();
        if (string.IsNullOrEmpty(v) || v.Length > 64) return null;
        return v.All(c => char.IsLetterOrDigit(c) || c is ' ' or '-' or '_' or '.') ? v : null;
    }
}

/// <summary>
/// Хэш посетителя: HMAC-SHA256(секрет, IP + User-Agent), берём первые 16 байт.
/// Без секрета хэш нельзя перебрать (у IPv4 всего ~4 млрд вариантов), поэтому
/// секрет обязателен: Analytics:HashSecret.
/// Analytics:RotateDaily=true добавляет в хэш дату: один человек в разные дни — разные хэши
/// (приватнее, но «уникальные за неделю» превращаются в сумму «уникальных за каждый день»).
/// </summary>
public sealed class VisitorHasher
{
    private readonly byte[] _key;
    private readonly bool _rotateDaily;

    public VisitorHasher(IConfiguration cfg, ILogger<VisitorHasher> logger)
    {
        var secret = cfg["Analytics:HashSecret"];
        if (string.IsNullOrWhiteSpace(secret) || secret.Length < 16)
        {
            logger.LogWarning(
                "Analytics:HashSecret is not set (at least 16 characters). A built-in key is used - set your own secret in production.");
            secret = "portfolio-analytics-default-secret";
        }

        _key = Encoding.UTF8.GetBytes(secret);
        _rotateDaily = cfg.GetValue("Analytics:RotateDaily", false);
    }

    public string Hash(string ip, string? userAgent, DateTime utcNow)
    {
        var input = _rotateDaily
            ? $"{utcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}|{ip}|{userAgent}"
            : $"{ip}|{userAgent}";

        var bytes = HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes.AsSpan(0, 16)).ToLowerInvariant();
    }
}
