namespace PortfolioApi.Models;

// Весь сайт хранится одним документом (JSON). Эти классы повторяют структуру,
// с которой работает админка на фронтенде (src/admin/types.ts).
// Тексты по языкам лежат в словарях с ключами "pl" / "en" / "uk".

public class ImageDoc
{
    public string Id { get; set; } = "";
    public string Url { get; set; } = "";
    public double X { get; set; } = 50;
    public double Y { get; set; } = 50;
}

// ---------- главный экран ----------
public class HeroTextDoc
{
    public string Index { get; set; } = "";
    public string Eyebrow { get; set; } = "";
    public string TitleStart { get; set; } = "";
    public string TitleEm { get; set; } = "";
    public string Description { get; set; } = "";
    public string ImageAlt { get; set; } = "";
}

/// <summary>Один из трёх блоков с иконкой под текстом слайда (подпись и короткое пояснение)</summary>
public class HeroFeatureDoc
{
    public string Title { get; set; } = "";
    public string Text { get; set; } = "";
}

/// <summary>Тексты одного слайда на одном языке</summary>
public class HeroSlideTextDoc
{
    /// <summary>Маленькая метка над заголовком: направление работы</summary>
    public string Tag { get; set; } = "";
    /// <summary>Название проекта с картинки (надпись справа сверху)</summary>
    public string Project { get; set; } = "";
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    /// <summary>Блоки с иконками: до трёх, i-й блок использует Icons[i]</summary>
    public List<HeroFeatureDoc> Features { get; set; } = new();
}

/// <summary>Слайд главного экрана: своя картинка и тексты на нужных языках</summary>
public class HeroSlideDoc
{
    public string Id { get; set; } = "";
    public ImageDoc? Image { get; set; }
    /// <summary>Иконки трёх блоков (одни на все языки): sun | cube | eye | leaf | ruler | layers | home | building | compass | pencil | lightbulb | key | window | stairs | tree</summary>
    public List<string> Icons { get; set; } = new();
    public Dictionary<string, HeroSlideTextDoc> Texts { get; set; } = new();
    /// <summary>
    /// Проект, на страницу которого ведёт кнопка «Zobacz projekt».
    /// Нет поля: фронтенд ищет проект по названию из слайда.
    /// </summary>
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public string? ProjectId { get; set; }
}

public class HeroDoc
{
    public ImageDoc? Image { get; set; }
    public string Credit { get; set; } = "";
    public Dictionary<string, HeroTextDoc> Texts { get; set; } = new();
    /// <summary>
    /// Слайды главного экрана в порядке показа. В старых версиях из истории этого поля нет:
    /// тогда список пустой, а сайт показывает слайды по умолчанию на основе главной картинки.
    /// </summary>
    public List<HeroSlideDoc> Slides { get; set; } = new();
}

// ---------- «О мне» ----------
public class AboutTextDoc
{
    public string QuoteStart { get; set; } = "";
    public string QuoteEm { get; set; } = "";
    public string Bio { get; set; } = "";
}

public class AboutDoc
{
    public Dictionary<string, AboutTextDoc> Texts { get; set; } = new();
    /// <summary>email | custom | none</summary>
    public string LinkMode { get; set; } = "email";
    public string Url { get; set; } = "";
}

// ---------- образование и опыт ----------
public class CvTextDoc
{
    public string Role { get; set; } = "";
    public string Place { get; set; } = "";
}

public class CvEntryDoc
{
    public string Id { get; set; } = "";
    /// <summary>education | job</summary>
    public string Kind { get; set; } = "job";
    public string StartYear { get; set; } = "";
    public string EndYear { get; set; } = "";
    public bool Present { get; set; }
    public Dictionary<string, CvTextDoc> Texts { get; set; } = new();
}

// ---------- футер ----------
public class FooterTextDoc
{
    public string Eyebrow { get; set; } = "";
    public string TitleStart { get; set; } = "";
    public string TitleEm { get; set; } = "";
}

public class FooterMailDoc
{
    public string Text { get; set; } = "";
    /// <summary>none | custom | auto</summary>
    public string LinkMode { get; set; } = "none";
    public string Url { get; set; } = "";
}

public class FooterDoc
{
    public Dictionary<string, FooterTextDoc> Texts { get; set; } = new();
    public FooterMailDoc Mail { get; set; } = new();
}

// ---------- шапка и меню контактов ----------
public class ProfileDoc
{
    public string Initials { get; set; } = "";
    public ImageDoc? Avatar { get; set; }
    public Dictionary<string, string> Names { get; set; } = new();
    public Dictionary<string, string> HeaderRole { get; set; } = new();
    public Dictionary<string, string> DrawerLine { get; set; } = new();
}

public class ContactRowDoc
{
    public string Id { get; set; } = "";
    public string Kind { get; set; } = "other";
    public Dictionary<string, string> CustomLabel { get; set; } = new();
    public bool SameText { get; set; } = true;
    public Dictionary<string, string> Texts { get; set; } = new();
    /// <summary>none | custom | auto</summary>
    public string LinkMode { get; set; } = "none";
    public string Url { get; set; } = "";
    public bool InMenu { get; set; } = true;
    public bool InFooter { get; set; }
}

// ---------- проекты ----------
public class ProjectTextDoc
{
    public string Title { get; set; } = "";
    public string Type { get; set; } = "";
    public string Location { get; set; } = "";
    public string Alt { get; set; } = "";
}

public class ProjectDoc
{
    public string Id { get; set; } = "";
    public bool Hidden { get; set; }
    public string Year { get; set; } = "";
    public string Credit { get; set; } = "";
    /// <summary>Главная картинка проекта: карточка (если нет CardImage), первый экран страницы, слайды главного экрана</summary>
    public ImageDoc? Image { get; set; }
    /// <summary>Своя картинка карточки на главной. null (и в старых версиях): карточка показывает главную картинку Image</summary>
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public ImageDoc? CardImage { get; set; }
    public List<ImageDoc> Gallery { get; set; } = new();
    /// <summary>aligned | even | fill</summary>
    public string GalleryLayout { get; set; } = "aligned";
    public Dictionary<string, ProjectTextDoc> Texts { get; set; } = new();

    /// <summary>
    /// Адрес страницы: /project/&lt;slug&gt;. Один на все языки.
    /// Пусто (и в старых версиях из истории): адрес берётся из названия, см. Services/Slugs.cs.
    /// </summary>
    public string Slug { get; set; } = "";
    /// <summary>Прежние адреса: открываются и перенаправляют на текущий</summary>
    public List<string> PreviousSlugs { get; set; } = new();
    /// <summary>Страница проекта. null: страницы нет, ссылок на неё нет</summary>
    public ProjectPageDoc? Page { get; set; }
}

// ---------- ссылка на сайт со старыми проектами ----------
public class OldProjectsDoc
{
    /// <summary>true: один текст на всех языках (лежит в Texts["pl"])</summary>
    public bool SameText { get; set; } = true;
    public Dictionary<string, string> Texts { get; set; } = new();
    /// <summary>Адрес сайта со старыми проектами. Пусто: ссылка на сайте скрыта</summary>
    public string Url { get; set; } = "";
}

// ---------- настройки сайта ----------
public class SiteSettingsDoc
{
    /// <summary>Название сайта: заголовок вкладки браузера</summary>
    public string Title { get; set; } = "Aleksandra Kowalska";
    /// <summary>Значок сайта (рядом с названием во вкладке)</summary>
    public ImageDoc? Favicon { get; set; }
}

public class SiteDocument
{
    public SiteSettingsDoc Site { get; set; } = new();
    public FooterDoc Footer { get; set; } = new();
    public AboutDoc? About { get; set; }
    public List<CvEntryDoc> Cv { get; set; } = new();
    public HeroDoc? Hero { get; set; }
    public ProfileDoc Profile { get; set; } = new();
    public List<ContactRowDoc> Contacts { get; set; } = new();
    public List<ProjectDoc> Projects { get; set; } = new();
    /// <summary>В старых версиях из истории этого поля нет: тогда остаётся значение по умолчанию (ссылка скрыта)</summary>
    public OldProjectsDoc OldProjects { get; set; } = new();
}

/// <summary>Запрос на сохранение: документ + номер версии, на основе которой он сделан</summary>
public class SaveRequest
{
    public int BaseRevision { get; set; }
    public SiteDocument? Document { get; set; }
}
