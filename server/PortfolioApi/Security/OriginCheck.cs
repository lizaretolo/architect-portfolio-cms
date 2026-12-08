namespace PortfolioApi.Security;

/// <summary>
/// Защита от подделки запросов (CSRF) для админки и входа.
///
/// Cookie входа SameSite=Lax уже не уходит с чужих сайтов, но уходит с соседних поддоменов
/// того же домена (для браузера это «тот же сайт»). Поэтому изменяющие запросы
/// (POST/PUT/DELETE/PATCH) к /api/admin и /api/auth принимаются, только если пришли
/// со страницы самого сайта или с адреса из Cors:AllowedOrigins.
///
/// Как проверяем: современные браузеры ставят Origin на любой POST/PUT (и fetch, и форма).
/// Нет Origin — смотрим Sec-Fetch-Site. Нет ни того, ни другого — это не браузер (curl, скрипт):
/// у него нет чужой cookie, подделывать нечего, пропускаем.
/// Фронтенд менять не нужно: он и так ходит со своего адреса.
/// </summary>
public static class OriginCheck
{
    private static readonly string[] ProtectedPrefixes = ["/api/admin", "/api/auth"];

    public static IApplicationBuilder UseOriginCheck(this WebApplication app)
    {
        var allowed = new HashSet<string>(
            (app.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? []).Select(Normalize),
            StringComparer.OrdinalIgnoreCase);
        var logger = app.Logger;

        return app.Use(async (ctx, next) =>
        {
            var req = ctx.Request;
            if (NeedsCheck(req) && !IsAllowed(req, allowed))
            {
                logger.LogWarning("Blocked a cross-site {Method} {Path} (Origin: {Origin}, Sec-Fetch-Site: {Site})",
                    req.Method, req.Path.Value, Clip(req.Headers.Origin.ToString()), Clip(req.Headers["Sec-Fetch-Site"].ToString()));

                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new { error = "The request came from another site and was blocked." });
                return;
            }

            await next();
        });
    }

    private static bool NeedsCheck(HttpRequest req)
    {
        var m = req.Method;
        if (HttpMethods.IsGet(m) || HttpMethods.IsHead(m) || HttpMethods.IsOptions(m) || HttpMethods.IsTrace(m))
            return false;

        foreach (var prefix in ProtectedPrefixes)
        {
            if (req.Path.StartsWithSegments(prefix, StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    private static bool IsAllowed(HttpRequest req, HashSet<string> allowed)
    {
        var origin = req.Headers.Origin.ToString();
        if (!string.IsNullOrEmpty(origin))
        {
            // "null" присылают песочницы (iframe sandbox, file://) — своим страницам это не нужно
            if (origin == "null") return false;

            // Свой адрес: схема (https за nginx — из X-Forwarded-Proto) и Host
            var self = $"{req.Scheme}://{req.Host.Value}";
            return string.Equals(Normalize(origin), Normalize(self), StringComparison.OrdinalIgnoreCase)
                || allowed.Contains(Normalize(origin));
        }

        // Origin нет: старый браузер или не браузер
        var site = req.Headers["Sec-Fetch-Site"].ToString();
        return site is "" or "same-origin" or "none";
    }

    private static string Normalize(string origin) => origin.Trim().TrimEnd('/');

    private static string Clip(string s) => s.Length > 100 ? s[..100] + "…" : s;
}
