using System.Text.RegularExpressions;

namespace PortfolioApi.Services;

/// <summary>Признаки, по которым решаем, бот это или человек.</summary>
public readonly record struct BotSignals(
    string? UserAgent,
    bool HasAcceptLanguage,
    bool Webdriver,        // navigator.webdriver === true (Selenium, Puppeteer, Playwright)
    bool HoneypotFilled,   // скрытое поле-ловушка в payload непустое
    bool TooFast);         // «визит» пришёл без взаимодействия и раньше чем через ~1 с после загрузки

public readonly record struct BotVerdict(bool IsBot, string? Reason)
{
    public static readonly BotVerdict Human = new(false, null);
}

public static class BotDetector
{
    private const RegexOptions Opts = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled;
    private static readonly TimeSpan MatchTimeout = TimeSpan.FromMilliseconds(50);

    private static Regex Make(string pattern) => new(pattern, Opts, MatchTimeout);

    // Порядок важен: сначала конкретные боты (чтобы в BotReason было понятное имя), потом общие признаки.
    private static readonly (string Name, Regex Pattern)[] Known =
    [
        // Поисковики
        ("Googlebot", Make(@"Googlebot|Google-InspectionTool|GoogleOther|AdsBot-Google|Mediapartners-Google|Storebot-Google|FeedFetcher-Google|Google-Read-Aloud")),
        ("Bingbot", Make(@"bingbot|BingPreview|msnbot|adidxbot")),
        ("YandexBot", Make(@"Yandex(Bot|Images|Direct|Metrika|MobileBot|Accessibility|Favicons|Screenshot|Webmaster|RenderResources)")),
        ("Baiduspider", Make(@"Baiduspider")),
        ("DuckDuckBot", Make(@"DuckDuckBot|DuckDuckGo-Favicons-Bot")),
        ("Applebot", Make(@"Applebot")),
        ("YahooSlurp", Make(@"Yahoo! Slurp|\bSlurp\b")),
        ("Seznambot", Make(@"SeznamBot")),
        ("Sogou", Make(@"Sogou")),
        ("Exabot", Make(@"Exabot")),

        // SEO-краулеры
        ("AhrefsBot", Make(@"AhrefsBot|AhrefsSiteAudit")),
        ("SemrushBot", Make(@"SemrushBot")),
        ("MJ12bot", Make(@"MJ12bot")),
        ("DotBot", Make(@"DotBot")),
        ("PetalBot", Make(@"PetalBot")),
        ("Bytespider", Make(@"Bytespider")),
        ("DataForSeoBot", Make(@"DataForSeoBot")),
        ("BLEXBot", Make(@"BLEXBot")),
        ("ia_archiver", Make(@"ia_archiver|archive\.org_bot")),

        // AI-краулеры
        ("OpenAI", Make(@"GPTBot|ChatGPT-User|OAI-SearchBot")),
        ("Anthropic", Make(@"ClaudeBot|Claude-Web|anthropic-ai")),
        ("CommonCrawl", Make(@"CCBot")),
        ("Perplexity", Make(@"PerplexityBot")),
        ("Amazonbot", Make(@"Amazonbot")),

        // Превью ссылок в соцсетях и мессенджерах
        ("FacebookBot", Make(@"facebookexternalhit|Facebot")),
        ("Twitterbot", Make(@"Twitterbot")),
        ("LinkedInBot", Make(@"LinkedInBot")),
        ("Slackbot", Make(@"Slackbot|Slack-ImgProxy")),
        ("TelegramBot", Make(@"TelegramBot")),
        ("WhatsAppPreview", Make(@"^WhatsApp/")),
        ("Discordbot", Make(@"Discordbot")),
        ("Pinterestbot", Make(@"Pinterestbot")),

        // Мониторинг и аудит
        ("UptimeMonitor", Make(@"UptimeRobot|Pingdom|StatusCake|Site24x7|NewRelicPinger|Better Uptime")),
        ("Lighthouse", Make(@"Lighthouse|PageSpeed|GTmetrix")),

        // Библиотеки и утилиты
        ("curl", Make(@"\bcurl/")),
        ("wget", Make(@"\bwget\b")),
        ("Python", Make(@"python-requests|python-urllib|python-httpx|\bPython/\d|aiohttp|urllib3")),
        ("Go-http-client", Make(@"Go-http-client|\bgo-resty\b")),
        ("Java", Make(@"\bJava/\d|Apache-HttpClient|okhttp")),
        ("libwww-perl", Make(@"libwww-perl")),
        ("Node", Make(@"node-fetch|\baxios/|\bundici\b")),
        ("Scrapy", Make(@"Scrapy")),
        ("Postman", Make(@"PostmanRuntime|insomnia")),
        ("HTTrack", Make(@"HTTrack")),

        // Автоматизация браузера
        ("HeadlessBrowser", Make(@"HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|Cypress")),

        // Общий признак — самым последним
        ("generic-bot", Make(@"\b(bot|crawler|spider|crawling|scraper)\b")),
    ];

    public static BotVerdict Detect(BotSignals s)
    {
        var ua = s.UserAgent?.Trim();
        if (string.IsNullOrEmpty(ua)) return new BotVerdict(true, "empty-user-agent");

        foreach (var (name, pattern) in Known)
        {
            try
            {
                if (pattern.IsMatch(ua)) return new BotVerdict(true, name);
            }
            catch (RegexMatchTimeoutException)
            {
                return new BotVerdict(true, "suspicious-user-agent");
            }
        }

        // Настоящие браузерные UA длинные
        if (ua.Length < 20) return new BotVerdict(true, "short-user-agent");

        // Поведенческие признаки (от клиента)
        if (s.HoneypotFilled) return new BotVerdict(true, "honeypot");
        if (s.Webdriver) return new BotVerdict(true, "webdriver");
        if (s.TooFast) return new BotVerdict(true, "too-fast");

        // Браузеры всегда шлют Accept-Language
        if (!s.HasAcceptLanguage) return new BotVerdict(true, "no-accept-language");

        return BotVerdict.Human;
    }
}
