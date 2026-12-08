using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.OutputCaching;
using PortfolioApi.Data;
using PortfolioApi.Models;
using PortfolioApi.Services;

namespace PortfolioApi.Endpoints;

public static class SiteEndpoints
{
    private const long MaxBodyBytes = 4 * 1024 * 1024; // 4 МБ: весь сайт со страницами проектов (картинки грузятся отдельно)

    public static void MapSiteEndpoints(this WebApplication app)
    {
        // ---------- Публичный сайт: весь документ, но без скрытых проектов ----------
        app.MapGet("/api/site", async (SiteStore store) =>
            {
                var latest = await store.GetLatestAsync();
                if (latest is null) return Results.NotFound();

                var doc = latest.Value.Document;
                doc.Projects = doc.Projects.Where(p => !p.Hidden).ToList();
                return Results.Json(doc, SiteStore.Json);
            })
            .RequireRateLimiting("api")
            .CacheOutput(p => p.Tag("site"));

        // ---------- Публичная страница проекта: только этот проект ----------
        // 200 { slug, project }: проект найден по текущему адресу.
        // 302 → /api/project/<новый адрес>: открыт прежний адрес (previousSlugs). fetch сам переходит
        //       по перенаправлению, и в ответе slug отличается от запрошенного: фронтенд меняет адрес в строке.
        //       Не 301: адреса редактируются, а 301 браузер запоминает навсегда.
        // 404: нет такого адреса, проект скрыт или у него нет страницы.
        app.MapGet("/api/project/{slug}", async (string slug, SiteStore store) =>
            {
                var latest = await store.GetLatestAsync();
                if (latest is null) return Results.NotFound();

                // Кэш ответов не различает регистр в пути, поэтому и здесь /Willa = /willa
                // (в ответе slug в правильном виде: фронтенд поправит адрес в строке)
                slug = (slug ?? "").Trim().ToLowerInvariant();
                if (!Slugs.IsValid(slug)) return Results.NotFound();

                // Адреса считаются по видимым проектам, как на публичном сайте
                var visible = latest.Value.Document.Projects.Where(p => !p.Hidden).ToList();
                var slugs = Slugs.Assign(visible);

                var current = visible.FirstOrDefault(p => p.Page is not null && slugs.GetValueOrDefault(p.Id) == slug);
                if (current is not null)
                    return Results.Json(new { slug, project = current }, SiteStore.Json);

                var moved = visible.FirstOrDefault(p => p.Page is not null && (p.PreviousSlugs ?? []).Contains(slug));
                if (moved is not null && slugs.TryGetValue(moved.Id, out var newSlug))
                    return Results.Redirect($"/api/project/{Uri.EscapeDataString(newSlug)}", permanent: false);

                return Results.NotFound();
            })
            .RequireRateLimiting("api")
            .CacheOutput(p => p.Tag("site"));

        // ---------- Админка: только после входа ----------
        var admin = app.MapGroup("/api/admin")
            .RequireAuthorization()
            .RequireRateLimiting("api")
            .CacheOutput(p => p.NoCache());

        admin.MapGet("/site", async (SiteStore store) =>
        {
            var latest = await store.GetLatestAsync();
            if (latest is null) return Results.NotFound();
            return Results.Json(new { revision = latest.Value.Revision, document = latest.Value.Document }, SiteStore.Json);
        });

        admin.MapPut("/site", async (
            HttpContext ctx,
            SiteStore store,
            IOutputCacheStore cache,
            ClaimsPrincipal user,
            AppDbContext db,
            IWebHostEnvironment env) =>
        {
            var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
            if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxBodyBytes;

            SaveRequest? req;
            try
            {
                req = await ctx.Request.ReadFromJsonAsync<SaveRequest>(SiteStore.Json);
            }
            catch (BadHttpRequestException)
            {
                return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { errors = new[] { "The data is not valid JSON." } });
            }

            if (req?.Document is null)
                return Results.BadRequest(new { errors = new[] { "The document is missing." } });

            List<string> errors;
            try
            {
                errors = SiteValidator.Validate(req.Document);
            }
            catch (NullReferenceException)
            {
                // в документе пришло null там, где его быть не должно
                return Results.BadRequest(new { errors = new[] { "The document has an invalid structure." } });
            }
            if (errors.Count > 0) return Results.BadRequest(new { errors });

            var result = await store.SaveAsync(req.Document, req.BaseRevision, user.Identity?.Name ?? "admin");
            if (result.Conflict)
            {
                return Results.Json(
                    new { error = "The site was changed elsewhere. Reload the page.", revision = result.Revision },
                    SiteStore.Json,
                    statusCode: StatusCodes.Status409Conflict);
            }

            // Посетители сразу увидят новую версию, а не кэш
            await cache.EvictByTagAsync("site", default);
            await UploadFiles.CleanupAsync(db, env);

            return Results.Json(new { revision = result.Revision, document = req.Document }, SiteStore.Json);
        });

        // ---------- История версий и откат ----------
        admin.MapGet("/revisions", async (SiteStore store) =>
            Results.Json(await store.ListRevisionsAsync(), SiteStore.Json));

        admin.MapPost("/revisions/{id:int}/restore", async (
            int id,
            SiteStore store,
            IOutputCacheStore cache,
            ClaimsPrincipal user,
            AppDbContext db,
            IWebHostEnvironment env) =>
        {
            var doc = await store.GetRevisionAsync(id);
            if (doc is null) return Results.NotFound();

            // Правила проверки могли стать строже с тех пор: проверяем и старую версию
            List<string> errors;
            try
            {
                errors = SiteValidator.Validate(doc);
            }
            catch (NullReferenceException)
            {
                return Results.BadRequest(new { errors = new[] { "This version has an invalid structure." } });
            }
            if (errors.Count > 0) return Results.BadRequest(new { errors });

            var name = user.Identity?.Name ?? "admin";
            var newId = await store.AppendAsync(doc, $"restored #{id} ({name})");

            await cache.EvictByTagAsync("site", default);
            await UploadFiles.CleanupAsync(db, env);

            return Results.Json(new { revision = newId, document = doc }, SiteStore.Json);
        });
    }
}
