using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using PortfolioApi.Security;

namespace PortfolioApi.Endpoints;

public record LoginRequest(string? Username, string? Password);

public class AdminUser
{
    public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";
}

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this WebApplication app)
    {
        var auth = app.MapGroup("/api/auth").CacheOutput(p => p.NoCache());

        auth.MapPost("/login", async (LoginRequest req, HttpContext ctx, IConfiguration cfg) =>
        {
            var users = LoadUsers(cfg);
            if (users.Count == 0)
                return Results.Problem("Admin account is not configured.", statusCode: StatusCodes.Status503ServiceUnavailable);

            var username = req.Username ?? "";
            var password = req.Password ?? "";

            if (username.Length > 200 || password.Length > 200)
                return Results.BadRequest();

            // Проверяем ВСЕХ пользователей без досрочного выхода,
            // чтобы время ответа не выдавало, чей именно логин существует.
            AdminUser? matched = null;
            foreach (var u in users)
            {
                var userOk = SecureEquals(username, u.Username);
                var passOk = PasswordHasher.Verify(password, u.PasswordHash);
                if (userOk && passOk) matched = u;
            }

            if (matched is null)
            {
                await Task.Delay(500);
                return Results.Unauthorized();
            }

            var identity = new ClaimsIdentity(
                [
                    new Claim(ClaimTypes.Name, matched.Username),
                    new Claim(ClaimTypes.Role, "admin"),
                    // Момент входа: по нему сервер не даёт сессии жить дольше Auth:MaxDays
                    new Claim("login_at", DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString()),
                    // Номер «поколения» сессий: увеличьте Auth:SessionVersion — и все входы закроются (Program.cs)
                    new Claim("sv", SessionVersion(cfg).ToString())
                ],
                CookieAuthenticationDefaults.AuthenticationScheme);

            await ctx.SignInAsync(
                CookieAuthenticationDefaults.AuthenticationScheme,
                new ClaimsPrincipal(identity),
                // IsPersistent: вход переживает закрытие браузера (срок задаёт Program.cs)
                new AuthenticationProperties { IsPersistent = true });

            return Results.Ok(new { username = matched.Username });
        }).RequireRateLimiting("login");

        auth.MapPost("/logout", async (HttpContext ctx) =>
        {
            await ctx.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.NoContent();
        });

        auth.MapGet("/me", (ClaimsPrincipal user) => Results.Ok(new { username = user.Identity?.Name }))
            .RequireAuthorization();
    }

    // Читает список Admin:Users, а также пару Admin:Username / Admin:PasswordHash
    private static List<AdminUser> LoadUsers(IConfiguration cfg)
    {
        var users = cfg.GetSection("Admin:Users").Get<List<AdminUser>>() ?? [];

        users.Add(new AdminUser
        {
            Username = cfg["Admin:Username"] ?? "",
            PasswordHash = cfg["Admin:PasswordHash"] ?? ""
        });

        return users
            .Where(u => !string.IsNullOrWhiteSpace(u.Username) && !string.IsNullOrWhiteSpace(u.PasswordHash))
            .ToList();
    }

    /// <summary>Auth:SessionVersion (по умолчанию 0). У входов, сделанных до этой правки, номера нет — считается 0.</summary>
    public static int SessionVersion(IConfiguration cfg) => cfg.GetValue("Auth:SessionVersion", 0);

    private static bool SecureEquals(string a, string b) =>
        CryptographicOperations.FixedTimeEquals(
            SHA256.HashData(Encoding.UTF8.GetBytes(a)),
            SHA256.HashData(Encoding.UTF8.GetBytes(b)));
}
