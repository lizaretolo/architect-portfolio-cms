using System.Text.RegularExpressions;

namespace PortfolioApi.Services;

/// <summary>Устройство, система и браузер, разобранные из User-Agent (для истории визитов в админке).</summary>
public sealed record DeviceInfo(string Type, string? Os, string? Browser);

/// <summary>
/// Простой разбор User-Agent без сторонних пакетов. Точность «для людей»: тип устройства (phone / tablet / desktop),
/// система с основной версией, браузер с основной версией. Сам User-Agent в базе не меняется.
/// Известное ограничение: iPad с iPadOS 13+ по умолчанию представляется компьютером Mac — будет desktop / macOS.
/// </summary>
public static class UserAgentInfo
{
    private const RegexOptions Opts = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled;
    private static readonly TimeSpan Timeout = TimeSpan.FromMilliseconds(50);
    private static Regex R(string pattern) => new(pattern, Opts, Timeout);

    // Порядок важен: браузеры на движке Chrome тоже пишут "Chrome/" и "Safari/"
    private static readonly (string Name, Regex Rx)[] Browsers =
    [
        ("Edge", R(@"\bEdg(?:e|A|iOS)?/(\d+)")),
        ("Opera", R(@"\b(?:OPR|OPiOS|Opera)/(\d+)")),
        ("Samsung Internet", R(@"\bSamsungBrowser/(\d+)")),
        ("Yandex", R(@"\bYaBrowser/(\d+)")),
        ("Firefox", R(@"\b(?:Firefox|FxiOS)/(\d+)")),
        ("Chrome", R(@"\b(?:CriOS|Chrome)/(\d+)")),
        ("Safari", R(@"\bVersion/(\d+)(?:\.\d+)*.*\bSafari/")),
    ];

    private static readonly Regex Android = R(@"\bAndroid (\d+)");
    private static readonly Regex IOs = R(@"\b(?:iPhone|CPU) OS (\d+)");
    private static readonly Regex Mac = R(@"\bMac OS X");
    private static readonly Regex Windows = R(@"\bWindows NT (\d+\.\d+)");
    private static readonly Regex ChromeOs = R(@"\bCrOS\b");
    private static readonly Regex Linux = R(@"\bLinux\b");
    private static readonly Regex Tablet = R(@"\biPad\b|\bTablet\b|\bKindle\b|\bSilk/");
    private static readonly Regex Phone = R(@"\bMobi|\biPhone\b|\biPod\b|\bWindows Phone\b");

    public static DeviceInfo Parse(string? userAgent, bool isBot)
    {
        var ua = userAgent ?? "";
        try
        {
            return new DeviceInfo(DeviceType(ua, isBot), Os(ua), Browser(ua));
        }
        catch (RegexMatchTimeoutException)
        {
            return new DeviceInfo(isBot ? "bot" : "unknown", null, null);
        }
    }

    private static string DeviceType(string ua, bool isBot)
    {
        if (isBot) return "bot";
        if (ua.Length == 0) return "unknown";
        if (Tablet.IsMatch(ua)) return "tablet";
        if (Phone.IsMatch(ua)) return "phone";
        // Android без "Mobile" — планшет
        if (Android.IsMatch(ua)) return "tablet";
        return "desktop";
    }

    private static string? Os(string ua)
    {
        Match m;
        if ((m = Android.Match(ua)).Success) return $"Android {m.Groups[1].Value}";
        if (ua.Contains("iPad", StringComparison.Ordinal) && (m = IOs.Match(ua)).Success) return $"iPadOS {m.Groups[1].Value}";
        if ((m = IOs.Match(ua)).Success) return $"iOS {m.Groups[1].Value}";
        if ((m = Windows.Match(ua)).Success)
            return m.Groups[1].Value switch
            {
                "10.0" => "Windows 10/11", // 11 по User-Agent не отличить
                "6.3" => "Windows 8.1",
                "6.2" => "Windows 8",
                "6.1" => "Windows 7",
                _ => "Windows",
            };
        if (Mac.IsMatch(ua)) return "macOS";
        if (ChromeOs.IsMatch(ua)) return "ChromeOS";
        if (Linux.IsMatch(ua)) return "Linux";
        return null;
    }

    private static string? Browser(string ua)
    {
        foreach (var (name, rx) in Browsers)
        {
            var m = rx.Match(ua);
            if (m.Success) return $"{name} {m.Groups[1].Value}";
        }
        return null;
    }
}
