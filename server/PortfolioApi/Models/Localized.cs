namespace PortfolioApi.Models;

/// <summary>Текст на трёх языках сайта: pl / en / uk.</summary>
public class Localized
{
    public string Pl { get; set; } = "";
    public string En { get; set; } = "";
    public string Uk { get; set; } = "";

    public string Get(string lang) => lang switch
    {
        "en" => En,
        "uk" => Uk,
        _ => Pl
    };
}

public class SocialLink
{
    public string Label { get; set; } = "";
    public string Url { get; set; } = "";
}

public static class Lang
{
    /// <summary>Приводит ?lang= к "pl" | "en" | "uk" (по умолчанию pl).</summary>
    public static string Normalize(string? lang) => lang?.Trim().ToLowerInvariant() switch
    {
        "en" => "en",
        "uk" => "uk",
        _ => "pl"
    };
}
