namespace PortfolioApi.Models;

/// <summary>Одна сохранённая версия сайта. Актуальная версия: с самым большим Id.</summary>
public class DocumentRevision
{
    public int Id { get; set; }
    public DateTime CreatedUtc { get; set; }
    public string Json { get; set; } = "";
    public string CreatedBy { get; set; } = "";
}
