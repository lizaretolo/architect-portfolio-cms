namespace PortfolioApi;

// Поля ProjectDto совпадают с интерфейсом Project во фронтенде (src/types/project.ts).
public record ProjectDto(
    string Number,
    string Title,
    string Type,
    string Year,
    string Location,
    string Image,
    string Alt,
    string Credit,
    string[] SubImages,
    string[] Languages);

public record HeroDto(
    string Index,
    string Eyebrow,
    string TitleStart,
    string TitleEm,
    string Desc,
    string ImageUrl,
    string ImageAlt,
    string Credit);

public record AboutDto(string QuoteStart, string QuoteEm, string Bio);

public record CvEntryDto(string Period, string Role, string Place);

public record CvDto(CvEntryDto[] Education, CvEntryDto[] Jobs);

public record SocialDto(string Label, string Url);

public record ContactDto(
    string Name,
    string RoleCity,
    string AvatarUrl,
    string Email,
    string Phone,
    string Address,
    SocialDto Telegram,
    SocialDto WhatsApp,
    SocialDto Instagram,
    SocialDto Facebook,
    SocialDto LinkedIn,
    SocialDto Behance);

public record PortfolioDto(
    HeroDto? Hero,
    ProjectDto[] Projects,
    AboutDto? About,
    CvDto Cv,
    ContactDto? Contact);
