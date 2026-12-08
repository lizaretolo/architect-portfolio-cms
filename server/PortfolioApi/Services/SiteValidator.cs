using System.Text.RegularExpressions;
using PortfolioApi.Models;

namespace PortfolioApi.Services;

/// <summary>
/// Проверка документа перед сохранением. Сервер не доверяет фронтенду:
/// ограничивает размеры, допустимые значения и, главное, адреса ссылок
/// (чтобы нельзя было сохранить javascript: и подобное).
/// </summary>
public static class SiteValidator
{
    private static readonly string[] Langs = ["pl", "en", "uk"];
    private static readonly HashSet<string> ContactKinds =
        ["email", "phone", "telegram", "whatsapp", "instagram", "facebook", "linkedin", "behance", "address", "other"];
    private static readonly HashSet<string> LinkModes = ["none", "custom", "auto"];
    private static readonly HashSet<string> AboutLinkModes = ["email", "custom", "none"];
    private static readonly HashSet<string> Layouts = ["aligned", "even", "fill"];
    private static readonly HashSet<string> CvKinds = ["education", "job"];
    private static readonly HashSet<string> HeroIcons =
    ["sun", "cube", "eye", "leaf", "ruler", "layers", "home", "building", "compass", "pencil", "lightbulb", "key", "window", "stairs", "tree"];

    private const int MaxHeroSlides = 12;
    private const int HeroFeatureCount = 3;

    // страницы проектов
    private static readonly HashSet<string> MagnifyModes = ["none", "viewer", "lens", "both"];
    private static readonly HashSet<string> LensSecondClicks = ["close", "fullscreen"];
    private static readonly HashSet<string> BlockRoles = ["heading", "text", "column", "fact", "quote"];
    private static readonly HashSet<string> Sides = ["top", "bottom", "left", "right"];
    private static readonly HashSet<string> DecorLayers = ["above", "below"];
    private static readonly HashSet<string> BackgroundFits = ["cover", "contain", "tile"];
    private const int MaxSlides = 60;
    private const int MaxSlideImages = 24;
    private const int MaxSlideBlocks = 24;
    private const int MaxSlideOptions = 30;
    private const int MaxPageImages = 300;
    private const int MaxPreviousSlugs = 20;

    private static readonly Regex ColorRe = new(
        @"^(#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s/+-]{1,50}\)|[a-zA-Z]{3,30})$",
        RegexOptions.Compiled);

    private static readonly Regex IdRe = new("^[A-Za-z0-9_-]+$", RegexOptions.Compiled);
    private static readonly Regex YearRe = new(@"^\d{4}$", RegexOptions.Compiled);

    private sealed class Ctx
    {
        public readonly List<string> Errors = new();
        public void Add(string message)
        {
            if (Errors.Count < 30) Errors.Add(message);
        }
    }

    public static List<string> Validate(SiteDocument d)
    {
        var c = new Ctx();

        // ---- общие ограничения ----
        if (d.Projects.Count > 40) c.Add("projects: too many (max 40)");
        if (d.Cv.Count > 60) c.Add("cv: too many entries (max 60)");
        if (d.Contacts.Count > 30) c.Add("contacts: too many rows (max 30)");

        // ---- настройки сайта ----
        Text(c, "site.title", d.Site.Title, 100);
        if (string.IsNullOrWhiteSpace(d.Site.Title)) c.Add("site.title: the site name is required");
        Image(c, "site.favicon", d.Site.Favicon, required: false);

        // ---- главный экран ----
        if (d.Hero is { } hero)
        {
            Image(c, "hero.image", hero.Image, required: true);
            Text(c, "hero.credit", hero.Credit, 300);
            LangKeys(c, "hero.texts", hero.Texts, required: true);
            foreach (var (l, t) in hero.Texts)
            {
                var p = $"hero.texts.{l}";
                if (t is null) { c.Add($"{p}: empty"); continue; }
                Text(c, p + ".index", t.Index, 100);
                Text(c, p + ".eyebrow", t.Eyebrow, 200);
                Text(c, p + ".titleStart", t.TitleStart, 200);
                Text(c, p + ".titleEm", t.TitleEm, 200);
                Text(c, p + ".description", t.Description, 1500, multiline: true);
                Text(c, p + ".imageAlt", t.ImageAlt, 300);
                if (string.IsNullOrWhiteSpace(t.TitleStart)) c.Add($"{p}: title (first line) is required");
            }

            HeroSlides(c, hero);
        }

        // ---- «О мне» ----
        if (d.About is { } about)
        {
            LangKeys(c, "about.texts", about.Texts, required: true);
            foreach (var (l, t) in about.Texts)
            {
                var p = $"about.texts.{l}";
                if (t is null) { c.Add($"{p}: empty"); continue; }
                Text(c, p + ".quoteStart", t.QuoteStart, 400);
                Text(c, p + ".quoteEm", t.QuoteEm, 200);
                Text(c, p + ".bio", t.Bio, 5000, multiline: true);
                if (string.IsNullOrWhiteSpace(t.QuoteStart) && string.IsNullOrWhiteSpace(t.Bio))
                    c.Add($"{p}: add the quote or the text");
            }
            if (!AboutLinkModes.Contains(about.LinkMode)) c.Add("about.linkMode: invalid value");
            if (about.LinkMode == "custom") Link(c, "about.url", about.Url);
        }

        // ---- образование и опыт ----
        Ids(c, "cv", d.Cv.Select(x => x.Id));
        for (var i = 0; i < d.Cv.Count; i++)
        {
            var e = d.Cv[i];
            var p = $"cv[{i + 1}]";
            if (!CvKinds.Contains(e.Kind)) c.Add($"{p}.kind: invalid value");
            if (!YearRe.IsMatch(e.StartYear ?? "")) c.Add($"{p}: the start year must have 4 digits");
            if (!e.Present)
            {
                if (!YearRe.IsMatch(e.EndYear ?? "")) c.Add($"{p}: the end year must have 4 digits");
                else if (YearRe.IsMatch(e.StartYear ?? "") && int.Parse(e.EndYear!) < int.Parse(e.StartYear!))
                    c.Add($"{p}: the end year is earlier than the start year");
            }
            LangKeys(c, p + ".texts", e.Texts, required: true);
            foreach (var (l, t) in e.Texts)
            {
                if (t is null) { c.Add($"{p}.texts.{l}: empty"); continue; }
                Text(c, $"{p}.texts.{l}.role", t.Role, 200);
                Text(c, $"{p}.texts.{l}.place", t.Place, 200);
                if (string.IsNullOrWhiteSpace(t.Role)) c.Add($"{p}.texts.{l}: role is required");
            }
        }

        // ---- футер ----
        LangKeys(c, "footer.texts", d.Footer.Texts, required: true);
        foreach (var (l, t) in d.Footer.Texts)
        {
            var p = $"footer.texts.{l}";
            if (t is null) { c.Add($"{p}: empty"); continue; }
            Text(c, p + ".eyebrow", t.Eyebrow, 200);
            Text(c, p + ".titleStart", t.TitleStart, 200);
            Text(c, p + ".titleEm", t.TitleEm, 200);
            if (string.IsNullOrWhiteSpace(t.TitleStart)) c.Add($"{p}: title (first line) is required");
        }
        var mail = d.Footer.Mail;
        Text(c, "footer.mail.text", mail.Text, 200);
        if (!LinkModes.Contains(mail.LinkMode)) c.Add("footer.mail.linkMode: invalid value");
        if (mail.LinkMode == "custom") Link(c, "footer.mail.url", mail.Url);
        if (mail.LinkMode == "auto" && string.IsNullOrWhiteSpace(mail.Text)) c.Add("footer.mail: the automatic link needs a text");

        // ---- шапка и меню ----
        var pr = d.Profile;
        var initials = (pr.Initials ?? "").Trim();
        if (initials.Length is < 1 or > 3) c.Add("profile.initials: 1 to 3 characters");
        Image(c, "profile.avatar", pr.Avatar, required: false);
        StrMap(c, "profile.names", pr.Names, 100);
        StrMap(c, "profile.headerRole", pr.HeaderRole, 100);
        StrMap(c, "profile.drawerLine", pr.DrawerLine, 200);
        if (!pr.Names.Values.Any(v => !string.IsNullOrWhiteSpace(v))) c.Add("profile.names: a name is required");

        // ---- строки контактов ----
        Ids(c, "contacts", d.Contacts.Select(x => x.Id));
        for (var i = 0; i < d.Contacts.Count; i++)
        {
            var r = d.Contacts[i];
            var p = $"contacts[{i + 1}]";
            if (!ContactKinds.Contains(r.Kind)) c.Add($"{p}.kind: invalid value");
            if (!LinkModes.Contains(r.LinkMode)) c.Add($"{p}.linkMode: invalid value");
            StrMap(c, p + ".customLabel", r.CustomLabel, 100);
            StrMap(c, p + ".texts", r.Texts, 500, multiline: true);
            if (r.LinkMode == "custom") Link(c, p + ".url", r.Url);
            if (r.LinkMode == "auto" && !r.Texts.Values.Any(v => !string.IsNullOrWhiteSpace(v)))
                c.Add($"{p}: the automatic link needs a text");
            if (r.InFooter && r.LinkMode == "none") c.Add($"{p}: a row shown in the footer needs a link");
            if (r.Kind == "other" && !r.CustomLabel.Values.Any(v => !string.IsNullOrWhiteSpace(v)))
                c.Add($"{p}: add a label");
        }

        // ---- проекты ----
        Ids(c, "projects", d.Projects.Select(x => x.Id));
        for (var i = 0; i < d.Projects.Count; i++)
        {
            var pj = d.Projects[i];
            var p = $"projects[{i + 1}]";
            Text(c, p + ".year", pj.Year, 20);
            Text(c, p + ".credit", pj.Credit, 300);
            Image(c, p + ".image", pj.Image, required: true);
            Image(c, p + ".cardImage", pj.CardImage, required: false);
            if (pj.Gallery.Count > 40) c.Add(p + ".gallery: too many images (max 40)");
            for (var g = 0; g < pj.Gallery.Count; g++) Image(c, $"{p}.gallery[{g + 1}]", pj.Gallery[g], required: true);
            if (!Layouts.Contains(pj.GalleryLayout)) c.Add(p + ".galleryLayout: invalid value");
            LangKeys(c, p + ".texts", pj.Texts, required: true);
            foreach (var (l, t) in pj.Texts)
            {
                if (t is null) { c.Add($"{p}.texts.{l}: empty"); continue; }
                Text(c, $"{p}.texts.{l}.title", t.Title, 200);
                Text(c, $"{p}.texts.{l}.type", t.Type, 200);
                Text(c, $"{p}.texts.{l}.location", t.Location, 200);
                Text(c, $"{p}.texts.{l}.alt", t.Alt, 400);
                if (string.IsNullOrWhiteSpace(t.Title)) c.Add($"{p}.texts.{l}: project name is required");
            }

            if (pj.Page is { } page) ProjectPage(c, p + ".page", page);
        }

        ProjectSlugs(c, d.Projects);

        // ---- ссылка на сайт со старыми проектами ----
        var oldProjects = d.OldProjects;
        StrMap(c, "oldProjects.texts", oldProjects.Texts, 100);
        if (!string.IsNullOrWhiteSpace(oldProjects.Url))
        {
            WebLink(c, "oldProjects.url", oldProjects.Url);
            var hasText = oldProjects.Texts?.Values.Any(v => !string.IsNullOrWhiteSpace(v)) == true;
            if (!hasText) c.Add("oldProjects: add the link text");
        }

        return c.Errors;
    }

    // ------------------------------------------------------------------ слайды главного экрана

    /// <summary>
    /// Слайды необязательны: в старых версиях из истории их нет, и такие версии должны открываться и откатываться.
    /// Если слайды есть, у каждого должна быть картинка и название хотя бы на одном языке.
    /// </summary>
    private static void HeroSlides(Ctx c, HeroDoc hero)
    {
        // null из JSON («slides»: null) считаем пустым списком
        var slides = hero.Slides ?? new List<HeroSlideDoc>();
        if (slides.Count > MaxHeroSlides) c.Add($"hero.slides: too many slides (max {MaxHeroSlides})");

        Ids(c, "hero.slides", slides.Select(x => x?.Id));

        for (var i = 0; i < slides.Count; i++)
        {
            var s = slides[i];
            var p = $"hero.slides[{i + 1}]";
            if (s is null) { c.Add($"{p}: empty"); continue; }

            Image(c, p + ".image", s.Image, required: true);

            // Проект может быть позже удалён: тогда фронтенд просто ищет проект по названию,
            // поэтому существование проекта здесь не проверяем, только вид id
            if (!string.IsNullOrEmpty(s.ProjectId) && (s.ProjectId.Length > 100 || !IdRe.IsMatch(s.ProjectId)))
                c.Add($"{p}.projectId: invalid value");

            var icons = s.Icons ?? new List<string>();
            if (icons.Count > HeroFeatureCount) c.Add($"{p}.icons: too many (max {HeroFeatureCount})");
            foreach (var icon in icons)
            {
                if (icon is null || !HeroIcons.Contains(icon)) c.Add($"{p}.icons: unknown icon");
            }

            LangKeys(c, p + ".texts", s.Texts, required: true);
            if (s.Texts is null) continue;

            foreach (var (l, t) in s.Texts)
            {
                var tp = $"{p}.texts.{l}";
                if (t is null) { c.Add($"{tp}: empty"); continue; }

                Text(c, tp + ".tag", t.Tag, 100);
                Text(c, tp + ".project", t.Project, 150);
                Text(c, tp + ".title", t.Title, 200);
                Text(c, tp + ".description", t.Description, 600, multiline: true);
                if (string.IsNullOrWhiteSpace(t.Title)) c.Add($"{tp}: title is required");

                var features = t.Features ?? new List<HeroFeatureDoc>();
                if (features.Count > HeroFeatureCount) c.Add($"{tp}.features: too many (max {HeroFeatureCount})");
                for (var f = 0; f < features.Count; f++)
                {
                    var feature = features[f];
                    if (feature is null) { c.Add($"{tp}.features[{f + 1}]: empty"); continue; }
                    Text(c, $"{tp}.features[{f + 1}].title", feature.Title, 100);
                    Text(c, $"{tp}.features[{f + 1}].text", feature.Text, 200);
                }
            }
        }
    }

    // ------------------------------------------------------------------ адреса страниц проектов

    /// <summary>
    /// Адреса проектов (slug) и прежние адреса (previousSlugs). Совпадения не исправляются
    /// автоматически, а отклоняются: адрес задаёт админ, пусть он и решает, какой оставить.
    /// Проверяются все проекты, включая скрытые: скрытый проект могут снова показать.
    /// </summary>
    private static void ProjectSlugs(Ctx c, List<ProjectDoc> projects)
    {
        var list = projects.Where(x => x is not null && !string.IsNullOrEmpty(x.Id)).ToList();
        string Name(int i) => $"projects[{projects.IndexOf(list[i]) + 1}]";

        // свой адрес и прежние адреса каждого проекта
        for (var i = 0; i < list.Count; i++)
        {
            var pj = list[i];
            var p = Name(i);
            var slug = pj.Slug ?? "";
            if (slug.Length > 0 && !Slugs.IsValid(slug))
                c.Add($"{p}.slug: use only small latin letters, digits and dashes (max {Slugs.Max} characters)");

            var prev = pj.PreviousSlugs ?? new List<string>();
            if (prev.Count > MaxPreviousSlugs) c.Add($"{p}.previousSlugs: too many (max {MaxPreviousSlugs})");
            var seen = new HashSet<string>();
            foreach (var old in prev)
            {
                if (!Slugs.IsValid(old)) { c.Add($"{p}.previousSlugs: invalid address '{Short(old)}'"); continue; }
                if (!seen.Add(old)) c.Add($"{p}.previousSlugs: duplicate address '{old}'");
            }
        }

        // два проекта с одним и тем же заданным адресом
        var explicitOwner = new Dictionary<string, int>();
        for (var i = 0; i < list.Count; i++)
        {
            var slug = list[i].Slug ?? "";
            if (slug.Length == 0) continue;
            if (explicitOwner.TryGetValue(slug, out var other))
                c.Add($"{Name(i)}.slug: the address '{slug}' is already used by {Name(other)}");
            else
                explicitOwner[slug] = i;
        }

        // Прежний адрес не должен совпадать ни с чьим текущим адресом
        // (иначе ссылка откроет другой проект, а не перенаправит) и с прежним адресом другого проекта
        var current = Slugs.Assign(list);
        var currentOwner = new Dictionary<string, int>();
        for (var i = 0; i < list.Count; i++)
        {
            if (current.TryGetValue(list[i].Id, out var s)) currentOwner.TryAdd(s, i);
        }

        var previousOwner = new Dictionary<string, int>();
        for (var i = 0; i < list.Count; i++)
        {
            foreach (var old in (list[i].PreviousSlugs ?? new List<string>()).Distinct())
            {
                if (!Slugs.IsValid(old)) continue;
                if (currentOwner.TryGetValue(old, out var owner))
                {
                    c.Add(owner == i
                        ? $"{Name(i)}.previousSlugs: '{old}' is the current address of this project"
                        : $"{Name(i)}.previousSlugs: '{old}' is the current address of {Name(owner)}");
                }
                else if (previousOwner.TryGetValue(old, out var other) && other != i)
                {
                    c.Add($"{Name(i)}.previousSlugs: '{old}' is also an old address of {Name(other)}");
                }
                else
                {
                    previousOwner[old] = i;
                }
            }
        }
    }

    private static string Short(string? s) => s is null ? "" : s.Length > 40 ? s[..40] + "…" : s;

    // ------------------------------------------------------------------ страница проекта

    private static void ProjectPage(Ctx c, string p, ProjectPageDoc page)
    {
        if (page.V is < 1 or > 1000) c.Add($"{p}.v: invalid format version");

        var langs = page.Languages ?? new List<string>();
        foreach (var l in langs)
        {
            if (l is null || !Langs.Contains(l)) c.Add($"{p}.languages: unknown language '{Short(l)}'");
        }
        if (langs.Count != langs.Distinct().Count()) c.Add($"{p}.languages: a language is listed twice");

        Text(c, p + ".defaultCredit", page.DefaultCredit, 300);
        Background(c, p + ".background", page.Background);

        // блок «предыдущий / следующий проект»: свой фон и цвет текста
        if (page.Switcher is { } sw)
        {
            Background(c, p + ".switcher.background", sw.Background);
            if (!string.IsNullOrEmpty(sw.Color)) Color(c, p + ".switcher.color", sw.Color);
        }

        var slides = page.Slides ?? new List<SlideDoc>();
        if (slides.Count > MaxSlides) c.Add($"{p}.slides: too many slides (max {MaxSlides})");
        Ids(c, p + ".slides", slides.Select(x => x?.Id));

        var totalImages = 0;
        for (var i = 0; i < slides.Count; i++)
        {
            var s = slides[i];
            var sp = $"{p}.slides[{i + 1}]";
            if (s is null) { c.Add($"{sp}: empty"); continue; }
            totalImages += s.Images?.Count ?? 0;
            Slide(c, sp, s);
        }
        if (totalImages > MaxPageImages) c.Add($"{p}: too many images on the page (max {MaxPageImages})");
    }

    private static void Slide(Ctx c, string p, SlideDoc s)
    {
        Key(c, p + ".layout", s.Layout, required: true);
        Key(c, p + ".anim", s.Anim, required: true);
        if (!MagnifyModes.Contains(s.Magnify ?? "")) c.Add($"{p}.magnify: invalid value");
        if (!LensSecondClicks.Contains(s.LensSecondClick ?? "")) c.Add($"{p}.lensSecondClick: invalid value");

        // настройки раскладки: только простые значения
        var options = s.Options ?? new Dictionary<string, System.Text.Json.JsonElement>();
        if (options.Count > MaxSlideOptions) c.Add($"{p}.options: too many (max {MaxSlideOptions})");
        foreach (var (k, v) in options)
        {
            if (k.Length > 50 || !IdRe.IsMatch(k)) { c.Add($"{p}.options: invalid name '{Short(k)}'"); continue; }
            switch (v.ValueKind)
            {
                case System.Text.Json.JsonValueKind.String:
                    Text(c, $"{p}.options.{k}", v.GetString(), 500);
                    break;
                case System.Text.Json.JsonValueKind.Number:
                    if (!v.TryGetDouble(out var n) || !double.IsFinite(n)) c.Add($"{p}.options.{k}: invalid number");
                    break;
                case System.Text.Json.JsonValueKind.True:
                case System.Text.Json.JsonValueKind.False:
                    break;
                default:
                    c.Add($"{p}.options.{k}: only text, numbers and yes/no are allowed");
                    break;
            }
        }

        // картинки
        var images = s.Images ?? new List<SlideImageDoc>();
        if (images.Count > MaxSlideImages) c.Add($"{p}.images: too many (max {MaxSlideImages})");
        Ids(c, p + ".images", images.Select(x => x?.Id));
        for (var i = 0; i < images.Count; i++)
        {
            var img = images[i];
            var ip = $"{p}.images[{i + 1}]";
            if (img is null) { c.Add($"{ip}: empty"); continue; }
            Image(c, ip, img, required: true);
            if (img.W is { } w && !(w > 0 && w <= 50000)) c.Add($"{ip}.w: out of range");
            if (img.H is { } h && !(h > 0 && h <= 50000)) c.Add($"{ip}.h: out of range");
            Range(c, ip + ".lensStrength", img.LensStrength, 1, 10);
            if (img.Viewer is { } viewer && !string.IsNullOrEmpty(viewer.Group)) Key(c, ip + ".viewer.group", viewer.Group, required: false);
            Text(c, ip + ".credit", img.Credit, 300);

            LangKeys(c, ip + ".texts", img.Texts, required: false);
            foreach (var (l, t) in img.Texts ?? new Dictionary<string, SlideImageTextDoc>())
            {
                if (t is null) { c.Add($"{ip}.texts.{l}: empty"); continue; }
                Text(c, $"{ip}.texts.{l}.title", t.Title, 200);
                Text(c, $"{ip}.texts.{l}.caption", t.Caption, 1000, multiline: true);
                Text(c, $"{ip}.texts.{l}.alt", t.Alt, 400);
            }
        }

        // текстовые блоки
        var blocks = s.Blocks ?? new List<TextBlockDoc>();
        if (blocks.Count > MaxSlideBlocks) c.Add($"{p}.blocks: too many (max {MaxSlideBlocks})");
        Ids(c, p + ".blocks", blocks.Select(x => x?.Id));
        for (var i = 0; i < blocks.Count; i++)
        {
            var b = blocks[i];
            var bp = $"{p}.blocks[{i + 1}]";
            if (b is null) { c.Add($"{bp}: empty"); continue; }
            if (!BlockRoles.Contains(b.Role ?? "")) c.Add($"{bp}.role: invalid value");
            LangKeys(c, bp + ".texts", b.Texts, required: false);
            foreach (var (l, t) in b.Texts ?? new Dictionary<string, BlockTextDoc>())
            {
                if (t is null) { c.Add($"{bp}.texts.{l}: empty"); continue; }
                Text(c, $"{bp}.texts.{l}.title", t.Title, 300);
                Text(c, $"{bp}.texts.{l}.body", t.Body, 10000, multiline: true);
            }
        }

        // пункт меню в шапке
        if (s.Menu is { } menu) StrMap(c, p + ".menu.label", menu.Label, 60);

        Background(c, p + ".background", s.Background);

        // разделители
        var dividers = s.Dividers ?? new List<DividerDoc>();
        if (dividers.Count > 4) c.Add($"{p}.dividers: too many (max 4)");
        for (var i = 0; i < dividers.Count; i++)
        {
            var dv = dividers[i];
            var dp = $"{p}.dividers[{i + 1}]";
            if (dv is null) { c.Add($"{dp}: empty"); continue; }
            Key(c, dp + ".style", dv.Style, required: true);
            if (!Sides.Contains(dv.Side ?? "")) c.Add($"{dp}.side: invalid value");
            Color(c, dp + ".color", dv.Color);
            Range(c, dp + ".width", dv.Width, 0, 200);
        }

        // декоративный рисунок: единственное место, где разрешён SVG
        if (s.Decor is { } decor)
        {
            var dp = p + ".decor";
            Image(c, dp + ".image", decor.Image, required: true, allowSvg: true);
            Range(c, dp + ".size", decor.Size, 1, 500);
            Range(c, dp + ".rotate", decor.Rotate, -360, 360);
            Range(c, dp + ".opacity", decor.Opacity, 0, 1);
            if (!DecorLayers.Contains(decor.Layer ?? "")) c.Add($"{dp}.layer: invalid value");
            // рисунок может выходить за край слайда, поэтому позиция шире 0..100
            Range(c, dp + ".x", decor.X, -100, 200);
            Range(c, dp + ".y", decor.Y, -100, 200);
        }
    }

    private static void Background(Ctx c, string p, BackgroundDoc? bg)
    {
        if (bg is null) return;
        switch (bg.Type)
        {
            case "none":
                break;
            case "color":
                Color(c, p + ".color", bg.Color);
                break;
            case "gradient":
                Range(c, p + ".angle", bg.Angle ?? 0, -360, 360);
                var stops = bg.Stops ?? new List<GradientStopDoc>();
                if (stops.Count is < 2 or > 10) c.Add($"{p}.stops: 2 to 10 colors");
                for (var i = 0; i < stops.Count; i++)
                {
                    var st = stops[i];
                    if (st is null) { c.Add($"{p}.stops[{i + 1}]: empty"); continue; }
                    Color(c, $"{p}.stops[{i + 1}].color", st.Color);
                    Range(c, $"{p}.stops[{i + 1}].pos", st.Pos, 0, 100);
                }
                break;
            case "pattern":
                Key(c, p + ".id", bg.Id, required: true);
                Color(c, p + ".color", bg.Color);
                Color(c, p + ".bg", bg.Bg);
                Range(c, p + ".scale", bg.Scale ?? 1, 0.05, 20);
                Range(c, p + ".opacity", bg.Opacity ?? 1, 0, 1);
                break;
            case "image":
                Image(c, p + ".image", bg.Image, required: true);
                if (!BackgroundFits.Contains(bg.Fit ?? "")) c.Add($"{p}.fit: invalid value");
                if (bg.Overlay is { Length: > 0 }) Color(c, p + ".overlay", bg.Overlay);
                Range(c, p + ".overlayOpacity", bg.OverlayOpacity ?? 0, 0, 1);
                break;
            default:
                c.Add($"{p}.type: invalid value");
                break;
        }
    }

    // ------------------------------------------------------------------ помощники

    /// <summary>
    /// Цвет попадает прямо в CSS, поэтому разрешены только безопасные записи:
    /// #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba()/hsl()/hsla() с числами, слово (red, transparent).
    /// </summary>
    private static void Color(Ctx c, string path, string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) { c.Add($"{path}: the color is empty"); return; }
        if (value.Length > 60 || !ColorRe.IsMatch(value.Trim())) c.Add($"{path}: invalid color");
    }

    /// <summary>Идентификатор из списка фронтенда (раскладка, анимация, узор): неизвестный id допустим, но только простого вида</summary>
    private static void Key(Ctx c, string path, string? value, bool required)
    {
        if (string.IsNullOrEmpty(value))
        {
            if (required) c.Add($"{path}: is empty");
            return;
        }
        if (value.Length > 50 || !IdRe.IsMatch(value)) c.Add($"{path}: invalid value");
    }

    private static void Range(Ctx c, string path, double value, double min, double max)
    {
        if (!double.IsFinite(value) || value < min || value > max)
            c.Add(FormattableString.Invariant($"{path}: out of range ({min}..{max})"));
    }

    private static void Text(Ctx c, string path, string? value, int max, bool multiline = false)
    {
        if (value is null) return;
        if (value.Length > max) c.Add($"{path}: too long (max {max} characters)");
        foreach (var ch in value)
        {
            if (char.IsControl(ch) && !(multiline && (ch == '\n' || ch == '\r' || ch == '\t')))
            {
                c.Add($"{path}: contains invalid characters");
                break;
            }
        }
    }

    private static void LangKeys<T>(Ctx c, string path, Dictionary<string, T>? map, bool required)
    {
        if (map is null || map.Count == 0)
        {
            if (required) c.Add($"{path}: add at least one language");
            return;
        }
        foreach (var key in map.Keys)
        {
            if (!Langs.Contains(key)) c.Add($"{path}: unknown language '{key}'");
        }
    }

    private static void StrMap(Ctx c, string path, Dictionary<string, string>? map, int max, bool multiline = false)
    {
        LangKeys(c, path, map, required: false);
        if (map is null) return;
        foreach (var (k, v) in map) Text(c, $"{path}.{k}", v, max, multiline);
    }

    private static void Ids(Ctx c, string path, IEnumerable<string?> ids)
    {
        var seen = new HashSet<string>();
        foreach (var id in ids)
        {
            if (string.IsNullOrWhiteSpace(id) || id.Length > 100 || !IdRe.IsMatch(id))
                c.Add($"{path}: an item has an invalid id");
            else if (!seen.Add(id))
                c.Add($"{path}: duplicate id '{id}'");
        }
    }

    private static void Image(Ctx c, string path, ImageDoc? img, bool required, bool allowSvg = false)
    {
        if (img is null)
        {
            if (required) c.Add($"{path}: image is required");
            return;
        }
        if (string.IsNullOrWhiteSpace(img.Id) || img.Id.Length > 100 || !IdRe.IsMatch(img.Id))
            c.Add($"{path}: invalid image id");
        ImageUrl(c, path + ".url", img.Url);
        if (!allowSvg && IsSvgUrl(img.Url)) c.Add($"{path}: SVG is allowed only for the decorative drawing");
        if (!(img.X >= 0 && img.X <= 100 && img.Y >= 0 && img.Y <= 100))
            c.Add($"{path}: position is out of range");
    }

    private static bool IsSvgUrl(string? url)
    {
        if (string.IsNullOrEmpty(url)) return false;
        var path = url.Split('?', '#')[0];
        return path.EndsWith(".svg", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith(".svgz", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Картинка: https:// или свой файл на сервере /uploads/…
    /// http:// не принимается: сайт работает по HTTPS, и такую картинку браузер не покажет (смешанное содержимое).
    /// </summary>
    private static void ImageUrl(Ctx c, string path, string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) { c.Add($"{path}: address is empty"); return; }
        if (url.Length > 2000) c.Add($"{path}: address is too long");
        var ok = url.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
              || url.StartsWith("/uploads/", StringComparison.Ordinal);
        if (!ok) c.Add($"{path}: the address must start with https:// or /uploads/");
        if (url.Any(ch => char.IsWhiteSpace(ch) || char.IsControl(ch))) c.Add($"{path}: the address contains spaces");
    }

    /// <summary>Адрес другого сайта: только https:// или http:// (без mailto:, tel: и #якорей)</summary>
    private static void WebLink(Ctx c, string path, string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) { c.Add($"{path}: link is empty"); return; }
        if (url.Length > 2000) c.Add($"{path}: link is too long");
        var ok = Uri.TryCreate(url, UriKind.Absolute, out var uri)
              && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp)
              && uri.Host.Length > 0;
        if (!ok) c.Add($"{path}: the link must be a full address starting with https:// or http://");
        if (url.Any(ch => char.IsWhiteSpace(ch) || char.IsControl(ch))) c.Add($"{path}: the link contains spaces");
    }

    /// <summary>Ссылка: https://, http://, mailto:, tel: или #якорь</summary>
    private static void Link(Ctx c, string path, string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) { c.Add($"{path}: link is empty"); return; }
        if (url.Length > 2000) c.Add($"{path}: link is too long");
        var ok = url.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
              || url.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
              || url.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase)
              || url.StartsWith("tel:", StringComparison.OrdinalIgnoreCase)
              || url.StartsWith("#", StringComparison.Ordinal);
        if (!ok) c.Add($"{path}: the link must start with https://, mailto:, tel: or #");
        if (url.Any(ch => char.IsWhiteSpace(ch) || char.IsControl(ch))) c.Add($"{path}: the link contains spaces");
    }
}
