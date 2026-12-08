using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;

namespace PortfolioApi.Services;

/// <summary>
/// Удаляет старую аналитику: визиты и их события старше Analytics:RetentionDays
/// (по умолчанию 395 дней ≈ 13 месяцев: хватает сравнить год с прошлым годом).
/// 0 или меньше — ничего не удалять. Запускается через минуту после старта сервера, потом раз в сутки.
/// Хранить данные посетителей не дольше нужного требует GDPR.
/// </summary>
public sealed class AnalyticsRetention(
    IServiceScopeFactory scopes,
    IConfiguration cfg,
    ILogger<AnalyticsRetention> logger) : BackgroundService
{
    public const int DefaultDays = 395;

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        try
        {
            await Task.Delay(TimeSpan.FromMinutes(1), ct);
            while (!ct.IsCancellationRequested)
            {
                await RunOnceAsync(ct);
                await Task.Delay(TimeSpan.FromHours(24), ct);
            }
        }
        catch (OperationCanceledException)
        {
            // сервер останавливается
        }
    }

    private async Task RunOnceAsync(CancellationToken ct)
    {
        var days = cfg.GetValue("Analytics:RetentionDays", DefaultDays);
        if (days <= 0) return;

        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var cutoff = DateTime.UtcNow.AddDays(-days);

            // Сначала события (не надеемся на ON DELETE CASCADE: в SQLite он работает, только если включены внешние ключи)
            var events = await db.AnalyticsEvents
                .Where(e => e.Timestamp < cutoff || db.AnalyticsVisits.Any(v => v.Id == e.VisitId && v.Timestamp < cutoff))
                .ExecuteDeleteAsync(ct);
            var visits = await db.AnalyticsVisits
                .Where(v => v.Timestamp < cutoff)
                .ExecuteDeleteAsync(ct);

            if (visits > 0 || events > 0)
                logger.LogInformation("Analytics retention: removed {Visits} visits and {Events} events older than {Days} days.", visits, events, days);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // очистка не должна ронять сервер: попробуем завтра
            logger.LogWarning(ex, "Analytics retention failed.");
        }
    }
}
