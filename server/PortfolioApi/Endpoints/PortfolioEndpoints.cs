using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Models;

namespace PortfolioApi.Endpoints;

public static class PortfolioEndpoints
{
    private static readonly string[] AllLangs = ["pl", "en", "uk"];

    // ВАЖНО: токен отмены запроса (RequestAborted) сюда намеренно НЕ передаётся.
    // Ответы кэшируются, и несколько одинаковых запросов делят одну и ту же работу.
    // Если бы работа зависела от запроса, который браузер отменил (это постоянно
    // делает React в режиме разработки), все остальные получили бы ошибку 500.
    public static void MapPortfolioEndpoints(this WebApplication app)
    {
        var api = app.MapGroup("/api").RequireRateLimiting("api");

        // Всё одним запросом: удобно для первой загрузки страницы
        api.MapGet("/portfolio", async (string? lang, AppDbContext db) =>
        {
            var l = Lang.Normalize(lang);
            return Results.Ok(new PortfolioDto(
                await LoadHero(db, l),
                await LoadProjects(db, l),
                await LoadAbout(db, l),
                await LoadCv(db, l),
                await LoadContact(db, l)));
        });

        api.MapGet("/hero", async (string? lang, AppDbContext db) =>
            await LoadHero(db, Lang.Normalize(lang)) is { } hero ? Results.Ok(hero) : Results.NotFound());

        api.MapGet("/projects", async (string? lang, AppDbContext db) =>
            Results.Ok(await LoadProjects(db, Lang.Normalize(lang))));

        api.MapGet("/about", async (string? lang, AppDbContext db) =>
            await LoadAbout(db, Lang.Normalize(lang)) is { } about ? Results.Ok(about) : Results.NotFound());

        api.MapGet("/cv", async (string? lang, AppDbContext db) =>
            Results.Ok(await LoadCv(db, Lang.Normalize(lang))));

        api.MapGet("/contact", async (string? lang, AppDbContext db) =>
            await LoadContact(db, Lang.Normalize(lang)) is { } contact ? Results.Ok(contact) : Results.NotFound());
    }

    // ---------- загрузка и преобразование в DTO ----------

    private static async Task<HeroDto?> LoadHero(AppDbContext db, string l)
    {
        var h = await db.Hero.AsNoTracking().FirstOrDefaultAsync(CancellationToken.None);
        return h is null
            ? null
            : new HeroDto(
                h.Index.Get(l), h.Eyebrow.Get(l), h.TitleStart.Get(l), h.TitleEm.Get(l),
                h.Description.Get(l), h.ImageUrl, h.ImageAlt.Get(l), h.Credit);
    }

    private static bool HasText(Project p, string lang) =>
        !string.IsNullOrWhiteSpace(p.Type.Get(lang)) ||
        !string.IsNullOrWhiteSpace(p.Location.Get(lang)) ||
        !string.IsNullOrWhiteSpace(p.Alt.Get(lang));

    /// <summary>Нужный язык → польский → английский → украинский</summary>
    private static string PickLang(Project p, string requested) =>
        new[] { requested }
            .Concat(AllLangs.Where(x => x != requested))
            .FirstOrDefault(x => HasText(p, x)) ?? requested;

    private static async Task<ProjectDto[]> LoadProjects(AppDbContext db, string l)
    {
        var projects = await db.Projects
            .AsNoTracking()
            .Include(p => p.SubImages)
            .OrderBy(p => p.Order)
            .ToListAsync(CancellationToken.None);

        return projects
            .Select(p =>
            {
                var shown = PickLang(p, l);
                return new ProjectDto(
                    p.Number, p.Title, p.Type.Get(shown), p.Year, p.Location.Get(shown),
                    p.Image, p.Alt.Get(shown), p.Credit,
                    p.SubImages.OrderBy(i => i.Order).Select(i => i.Url).ToArray(),
                    AllLangs.Where(x => HasText(p, x)).ToArray());
            })
            .ToArray();
    }

    private static async Task<AboutDto?> LoadAbout(AppDbContext db, string l)
    {
        var a = await db.About.AsNoTracking().FirstOrDefaultAsync(CancellationToken.None);
        return a is null ? null : new AboutDto(a.QuoteStart.Get(l), a.QuoteEm.Get(l), a.Bio.Get(l));
    }

    private static async Task<CvDto> LoadCv(AppDbContext db, string l)
    {
        var entries = await db.CvEntries.AsNoTracking().OrderBy(e => e.Order).ToListAsync(CancellationToken.None);

        CvEntryDto[] Pick(CvKind kind) => entries
            .Where(e => e.Kind == kind)
            .Select(e => new CvEntryDto(e.Period.Get(l), e.Role.Get(l), e.Place.Get(l)))
            .ToArray();

        return new CvDto(Pick(CvKind.Education), Pick(CvKind.Job));
    }

    private static async Task<ContactDto?> LoadContact(AppDbContext db, string l)
    {
        var c = await db.Contacts.AsNoTracking().FirstOrDefaultAsync(CancellationToken.None);
        if (c is null) return null;

        static SocialDto S(SocialLink s) => new(s.Label, s.Url);

        return new ContactDto(
            c.Name, c.RoleCity.Get(l), c.AvatarUrl, c.Email, c.Phone, c.Address.Get(l),
            S(c.Telegram), S(c.WhatsApp), S(c.Instagram), S(c.Facebook), S(c.LinkedIn), S(c.Behance));
    }
}
