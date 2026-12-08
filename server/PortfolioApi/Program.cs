using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Endpoints;
using PortfolioApi.Services;
using PortfolioApi.Security;

// ---------------------------------------------------------------
// Утилита для создания хэша пароля администратора:
//     dotnet run -- hash-password
// ---------------------------------------------------------------
if (args.Length > 0 && args[0] == "hash-password")
{
    Console.Write("Enter new admin password: ");
    var p1 = ReadPassword();
    Console.Write("Repeat password: ");
    var p2 = ReadPassword();

    if (p1 != p2) { Console.WriteLine("Passwords do not match."); return; }
    if (p1.Length < 12) { Console.WriteLine("Use at least 12 characters."); return; }

    Console.WriteLine();
    Console.WriteLine("Put this value into Admin:PasswordHash:");
    Console.WriteLine(PasswordHasher.Hash(p1));
    return;
}

// Папка для загруженных картинок должна существовать до старта, иначе сервер не будет её отдавать
Directory.CreateDirectory(Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads"));

var builder = WebApplication.CreateBuilder(args);

// --- База данных (SQLite-файл portfolio.db) ---
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Default") ?? "Data Source=portfolio.db"));

// Не сообщаем в ответах, что это Kestrel
builder.WebHost.ConfigureKestrel(o => o.AddServerHeader = false);

// За nginx сервер видит только nginx. Настоящий IP посетителя и схему (https) берём из его заголовков.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});

// --- Хранилище версий сайта ---
builder.Services.AddScoped<SiteStore>();

// --- Собственная аналитика посещаемости ---
builder.Services.AddSingleton<VisitorHasher>();
builder.Services.AddSingleton<IGeoResolver, HeaderGeoResolver>();   // позже можно заменить на MaxMind
builder.Services.AddScoped<AnalyticsCollector>();
builder.Services.AddScoped<AnalyticsStats>();
builder.Services.AddHostedService<AnalyticsRetention>();   // удаляет визиты старше Analytics:RetentionDays

// --- Ключи шифрования cookie входа ---
// Без явного места ключи могут жить только в памяти (например, у службы без домашней папки):
// тогда каждый перезапуск сервера выкидывает из админки. Храним их в папке:
// DataProtection:KeysPath (на сервере лучше вне папки сайта, например /var/lib/portfolio/keys),
// по умолчанию <папка сервера>/keys. Папку не класть в git и не открывать наружу: по этим ключам подделывается вход.
var keysPath = builder.Configuration["DataProtection:KeysPath"];
if (string.IsNullOrWhiteSpace(keysPath)) keysPath = Path.Combine(builder.Environment.ContentRootPath, "keys");
builder.Services.AddDataProtection()
    .SetApplicationName("portfolio")
    .PersistKeysToFileSystem(new DirectoryInfo(keysPath));

// --- CORS: читать ответы API могут только перечисленные сайты ---
// AllowCredentials нужен, чтобы браузер отправлял cookie входа
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddPolicy("frontend", p =>
    p.WithOrigins(origins)
     .WithMethods("GET", "POST", "PUT")
     .AllowAnyHeader()
     .AllowCredentials()));

// --- Вход по cookie: HttpOnly, JavaScript её прочитать не может ---
builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(o =>
    {
        o.Cookie.Name = "portfolio_admin";
        o.Cookie.HttpOnly = true;
        o.Cookie.SameSite = SameSiteMode.Lax;
        // Auth:InsecureCookies=true разрешает вход по http (только для проверки до подключения HTTPS!)
        var insecure = builder.Configuration.GetValue("Auth:InsecureCookies", false);
        o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() || insecure
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;

        // Сессия живёт, пока вы работаете: каждое обращение к серверу продлевает её.
        // Выход по простою: Auth:IdleHours (по умолчанию 24 часа).
        // Но не дольше Auth:MaxDays с момента входа (по умолчанию 7 дней).
        var idleHours = builder.Configuration.GetValue("Auth:IdleHours", 24);
        var maxDays = builder.Configuration.GetValue("Auth:MaxDays", 7);
        o.ExpireTimeSpan = TimeSpan.FromHours(idleHours);
        o.SlidingExpiration = true;
        o.Events.OnValidatePrincipal = async ctx =>
        {
            var claim = ctx.Principal?.FindFirst("login_at")?.Value;

            // Отзыв всех сессий: Auth:SessionVersion в настройках увеличили — старые cookie больше не действуют.
            // Значение читается при каждом запросе: правка appsettings.json действует без перезапуска.
            var cfg = ctx.HttpContext.RequestServices.GetRequiredService<IConfiguration>();
            var sessionVersion = ctx.Principal?.FindFirst("sv")?.Value ?? "0";

            if (!long.TryParse(claim, out var loginAt) ||
                DateTimeOffset.UtcNow - DateTimeOffset.FromUnixTimeSeconds(loginAt) > TimeSpan.FromDays(maxDays) ||
                sessionVersion != AuthEndpoints.SessionVersion(cfg).ToString())
            {
                ctx.RejectPrincipal();
                await ctx.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
                return;
            }

            ctx.ShouldRenew = true; // обновляем срок при каждом обращении
        };

        // API не должно редиректить на страницу логина, только отвечать кодом
        o.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; };
        o.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; };
    });
builder.Services.AddAuthorization();

// --- Кэш ответов на 5 минут (контент меняется редко) ---
builder.Services.AddOutputCache(o => o.AddBasePolicy(b => b
    .Expire(TimeSpan.FromMinutes(5))
    .SetVaryByQuery("lang")
    .SetVaryByHeader("Origin")));

// --- Ограничение частоты запросов ---
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    // Обычное API: 120 запросов в минуту с одного IP
    o.AddPolicy("api", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.For(ctx),   // IPv4 — адрес, IPv6 — сеть /64 (Security/ClientKey.cs)
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 120,
            Window = TimeSpan.FromMinutes(1)
        }));

    // Сбор аналитики: до 60 запросов в минуту с одного IP (клиент шлёт 1 пакет в ~30 секунд)
    o.AddPolicy("analytics", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.For(ctx),   // IPv4 — адрес, IPv6 — сеть /64 (Security/ClientKey.cs)
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 60,
            Window = TimeSpan.FromMinutes(1)
        }));

    // Необратимые действия админки (удаление статистики): 20 запросов за 10 минут с одного IP
    o.AddPolicy("danger", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.For(ctx),
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(10)
        }));

    // Вход: не больше 10 попыток за 15 минут с одного IP (защита от подбора пароля)
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.For(ctx),   // IPv4 — адрес, IPv6 — сеть /64 (Security/ClientKey.cs)
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(15)
        }));
});

var app = builder.Build();

// Создаём БД и наполняем стартовыми данными (если пусто)
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
    DbSeeder.Seed(db);
    SiteStore.EnsureInitial(db);   // таблица версий и первая версия сайта из старых данных
    AnalyticsSchema.EnsureCreated(db);   // таблицы аналитики (в том числе в уже существующем portfolio.db)
}

if (string.IsNullOrWhiteSpace(app.Configuration["Admin:Username"]) ||
    string.IsNullOrWhiteSpace(app.Configuration["Admin:PasswordHash"]))
{
    app.Logger.LogWarning("Admin:Username / Admin:PasswordHash are not configured: login is disabled.");
}

// За nginx: настоящий IP и схема (https) из заголовков, которые он передаёт
app.UseForwardedHeaders();

if (!app.Environment.IsDevelopment())
{
    // Браузер запомнит: на этот сайт только по HTTPS. Перенаправление с http на https делает nginx.
    app.UseHsts();
}

// Защитные заголовки для всех ответов API
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["X-Frame-Options"] = "DENY";
    h["Referrer-Policy"] = "strict-origin-when-cross-origin";
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
    await next();
});

// Уменьшенные копии картинок /uploads/sizes/…: создаются при первом запросе (Services/ImageVariants.cs)
app.UseImageVariants();
// …и в фоне сразу после запуска — для всех картинок, у которых копий ещё нет
ImageVariants.WarmUpAll(app.Environment, app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("ImageVariants"));

app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        // Картинки, загруженные через админку, и их уменьшенные копии имеют случайные имена и не меняются:
        // браузер может хранить их долго. Файлы, положенные вручную, кэшируются как обычно.
        var path = ctx.Context.Request.Path;
        var fileName = Path.GetFileName(path.Value ?? "");
        if (path.StartsWithSegments("/uploads") && (UploadFiles.IsOwnName(fileName) || ImageVariants.IsVariantName(fileName)))
        {
            ctx.Context.Response.Headers.CacheControl = "public,max-age=31536000,immutable";
            ctx.Context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        }

        // Вторая линия защиты для SVG: даже если файл откроют напрямую по адресу,
        // браузер не выполнит в нём скрипты и не загрузит ничего извне
        if (path.Value?.EndsWith(".svg", StringComparison.OrdinalIgnoreCase) == true)
        {
            ctx.Context.Response.Headers.ContentSecurityPolicy =
                "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox";
        }
    }
});   // отдаёт wwwroot/uploads/...
app.UseCors("frontend");
app.UseOriginCheck();   // CSRF: изменяющие запросы к /api/admin и /api/auth только со своего сайта (Security/OriginCheck.cs)
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseOutputCache();

app.MapGet("/health", () => Results.Ok("ok"));
app.MapSiteEndpoints();
app.MapUploadEndpoints();
app.MapAuthEndpoints();
app.MapAnalyticsEndpoints();
app.MapAnalyticsAdminEndpoints();   // удаление статистики: POST /api/admin/analytics/delete

app.Run();

// Ввод пароля в консоли без показа символов
static string ReadPassword()
{
    var sb = new StringBuilder();
    while (true)
    {
        var key = Console.ReadKey(intercept: true);
        if (key.Key == ConsoleKey.Enter) break;
        if (key.Key == ConsoleKey.Backspace)
        {
            if (sb.Length > 0) sb.Length--;
        }
        else if (!char.IsControl(key.KeyChar))
        {
            sb.Append(key.KeyChar);
        }
    }
    Console.WriteLine();
    return sb.ToString();
}
