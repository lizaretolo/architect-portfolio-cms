namespace PortfolioApi.Models;

public class Project
{
    public int Id { get; set; }
    public int Order { get; set; }
    public string Number { get; set; } = "";
    public string Title { get; set; } = "";
    public string Year { get; set; } = "";
    public string Image { get; set; } = "";
    public string Credit { get; set; } = "";

    public Localized Type { get; set; } = new();
    public Localized Location { get; set; } = new();
    public Localized Alt { get; set; } = new();

    public List<ProjectImage> SubImages { get; set; } = [];
}

public class ProjectImage
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public int Order { get; set; }
    public string Url { get; set; } = "";
}

/// <summary>Первый экран: картинка и тексты. В таблице одна строка.</summary>
public class HeroSection
{
    public int Id { get; set; }
    public string ImageUrl { get; set; } = "";
    public string Credit { get; set; } = "";

    public Localized ImageAlt { get; set; } = new();
    public Localized Index { get; set; } = new();
    public Localized Eyebrow { get; set; } = new();
    public Localized TitleStart { get; set; } = new();
    public Localized TitleEm { get; set; } = new();
    public Localized Description { get; set; } = new();
}

/// <summary>Блок "О мне". В таблице одна строка.</summary>
public class AboutSection
{
    public int Id { get; set; }
    public Localized QuoteStart { get; set; } = new();
    public Localized QuoteEm { get; set; } = new();
    public Localized Bio { get; set; } = new();
}

public enum CvKind
{
    Education = 0,
    Job = 1
}

/// <summary>Строка резюме: образование или место работы.</summary>
public class CvEntry
{
    public int Id { get; set; }
    public CvKind Kind { get; set; }
    public int Order { get; set; }

    public Localized Period { get; set; } = new();
    public Localized Role { get; set; } = new();
    public Localized Place { get; set; } = new();
}

/// <summary>Контакты из бургер-меню и футера. В таблице одна строка.</summary>
public class ContactInfo
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string AvatarUrl { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";

    public Localized RoleCity { get; set; } = new();
    public Localized Address { get; set; } = new();

    public SocialLink Telegram { get; set; } = new();
    public SocialLink WhatsApp { get; set; } = new();
    public SocialLink Instagram { get; set; } = new();
    public SocialLink Facebook { get; set; } = new();
    public SocialLink LinkedIn { get; set; } = new();
    public SocialLink Behance { get; set; } = new();
}
