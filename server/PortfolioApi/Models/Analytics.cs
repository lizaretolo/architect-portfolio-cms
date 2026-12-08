using System.ComponentModel.DataAnnotations;

namespace PortfolioApi.Models;

/// <summary>Допустимые типы событий (всё остальное сервер отбрасывает).</summary>
public static class AnalyticsEventTypes
{
    public const string ProjectView = "project_view";   // просмотр карточки проекта (+ TimeSpentMs)
    public const string ContactCopy = "contact_copy";   // скопировали контакт (ContactType: email / telegram / ...)
    public const string ContactClick = "contact_click"; // кликнули по mailto:, tel:, t.me ...
    public const string SocialClick = "social_click";   // клик по соцсети (Target: instagram, behance ...)
    public const string PageView = "page_view";         // открыли страницу сайта (Target: путь, например /project/willa)
}

/// <summary>Один визит = одна вкладка браузера (SessionId приходит от клиента).</summary>
public class AnalyticsVisit
{
    public long Id { get; set; }

    /// <summary>GUID вкладки в формате "N" (32 символа). Уникален.</summary>
    [MaxLength(32)] public string SessionId { get; set; } = "";

    /// <summary>HMAC-хэш IP + User-Agent. Сам IP нигде не хранится.</summary>
    [MaxLength(32)] public string VisitorHash { get; set; } = "";

    /// <summary>Время первого обращения, UTC.</summary>
    public DateTime Timestamp { get; set; }

    [MaxLength(300)] public string Path { get; set; } = "/";
    [MaxLength(500)] public string? Referrer { get; set; }
    [MaxLength(255)] public string? ReferrerHost { get; set; }
    [MaxLength(400)] public string? UserAgent { get; set; }

    /// <summary>Язык браузера: navigator.language от клиента или первый тег Accept-Language.</summary>
    [MaxLength(16)] public string? Language { get; set; }

    /// <summary>ISO-код страны (2 буквы) из заголовков CF-IPCountry / X-Country-Code.</summary>
    [MaxLength(2)] public string? Country { get; set; }
    [MaxLength(64)] public string? Region { get; set; }

    public bool IsBot { get; set; }
    [MaxLength(64)] public string? BotReason { get; set; }

    /// <summary>Было ли настоящее действие пользователя (движение, скролл, клавиша, касание).</summary>
    public bool HasInteraction { get; set; }

    /// <summary>Последний пакет от этой вкладки (в т.ч. «пульс»). LastSeenAt - Timestamp = примерная длительность визита.</summary>
    public DateTime? LastSeenAt { get; set; }

    public List<AnalyticsEvent> Events { get; set; } = [];
}

public class AnalyticsEvent
{
    public long Id { get; set; }

    public long VisitId { get; set; }
    public AnalyticsVisit Visit { get; set; } = null!;

    public DateTime Timestamp { get; set; }

    [MaxLength(32)] public string Type { get; set; } = "";

    /// <summary>Для project_view.</summary>
    [MaxLength(64)] public string? ProjectId { get; set; }
    public int? TimeSpentMs { get; set; }

    /// <summary>Для contact_copy / contact_click: email, telegram, phone, whatsapp ...</summary>
    [MaxLength(32)] public string? ContactType { get; set; }

    /// <summary>Для social_click: instagram, facebook, linkedin, behance ... Для page_view: путь страницы (до 300 символов).</summary>
    [MaxLength(300)] public string? Target { get; set; }
}
