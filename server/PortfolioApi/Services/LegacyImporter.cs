using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PortfolioApi.Data;
using PortfolioApi.Models;

namespace PortfolioApi.Services;

/// <summary>
/// Один раз превращает данные из старых таблиц (Hero, Projects, About, CvEntries, Contacts)
/// в первую версию документа сайта. Выглядит сайт после этого так же, как раньше.
/// </summary>
public static class LegacyImporter
{
    private static readonly string[] Langs = ["pl", "en", "uk"];

    // Тексты, которые раньше жили только во фронтенде (translations.ts)
    private static readonly Dictionary<string, string> Profession = new()
    {
        ["pl"] = "Architekt",
        ["en"] = "Architect",
        ["uk"] = "Архітекторка"
    };

    private static readonly Dictionary<string, string> WriteWhatsApp = new()
    {
        ["pl"] = "Napisz na WhatsApp",
        ["en"] = "Chat on WhatsApp",
        ["uk"] = "Написати у WhatsApp"
    };

    private static readonly Dictionary<string, FooterTextDoc> FooterTexts = new()
    {
        ["pl"] = new() { Eyebrow = "Nowe projekty / Współpraca", TitleStart = "Stwórzmy coś", TitleEm = "wartościowego." },
        ["en"] = new() { Eyebrow = "New Projects / Collaboration", TitleStart = "Let's build something", TitleEm = "meaningful." },
        ["uk"] = new() { Eyebrow = "Нові проєкти / Співпраця", TitleStart = "Створімо щось", TitleEm = "значуще." }
    };

    public static SiteDocument Build(AppDbContext db)
    {
        var doc = new SiteDocument();

        // ---------- главный экран ----------
        var h = db.Hero.AsNoTracking().FirstOrDefault();
        if (h is not null)
        {
            var texts = new Dictionary<string, HeroTextDoc>();
            foreach (var l in Langs)
            {
                var t = new HeroTextDoc
                {
                    Index = h.Index.Get(l),
                    Eyebrow = h.Eyebrow.Get(l),
                    TitleStart = h.TitleStart.Get(l),
                    TitleEm = h.TitleEm.Get(l),
                    Description = h.Description.Get(l),
                    ImageAlt = h.ImageAlt.Get(l)
                };
                if (Any(t.TitleStart, t.Eyebrow, t.Description)) texts[l] = t;
            }
            doc.Hero = new HeroDoc { Image = Img(h.ImageUrl), Credit = Credit(h.Credit), Texts = texts };
        }

        // ---------- проекты ----------
        var projects = db.Projects.AsNoTracking().Include(p => p.SubImages).OrderBy(p => p.Order).ToList();
        for (var i = 0; i < projects.Count; i++)
        {
            var p = projects[i];
            var texts = new Dictionary<string, ProjectTextDoc>();
            foreach (var l in Langs)
            {
                var t = new ProjectTextDoc { Title = p.Title, Type = p.Type.Get(l), Location = p.Location.Get(l), Alt = p.Alt.Get(l) };
                if (Any(t.Type, t.Location, t.Alt)) texts[l] = t;
            }
            doc.Projects.Add(new ProjectDoc
            {
                Id = $"p{i + 1}",
                Hidden = false,
                Year = p.Year,
                Credit = Credit(p.Credit),
                Image = Img(p.Image),
                Gallery = p.SubImages.OrderBy(s => s.Order).Select(s => Img(s.Url)!).ToList(),
                GalleryLayout = "aligned",
                Texts = texts
            });
        }

        // ---------- «О мне» ----------
        var a = db.About.AsNoTracking().FirstOrDefault();
        if (a is not null)
        {
            var texts = new Dictionary<string, AboutTextDoc>();
            foreach (var l in Langs)
            {
                var t = new AboutTextDoc { QuoteStart = a.QuoteStart.Get(l), QuoteEm = a.QuoteEm.Get(l), Bio = a.Bio.Get(l) };
                if (Any(t.QuoteStart, t.Bio)) texts[l] = t;
            }
            doc.About = new AboutDoc { Texts = texts, LinkMode = "email", Url = "" };
        }

        // ---------- образование и опыт ----------
        var entries = db.CvEntries.AsNoTracking().OrderBy(e => e.Order).ToList();
        var eduN = 0;
        var jobN = 0;
        foreach (var e in entries)
        {
            var isEdu = e.Kind == CvKind.Education;
            var (start, end, present) = ParsePeriod(e.Period.Get("pl"));
            var texts = new Dictionary<string, CvTextDoc>();
            foreach (var l in Langs)
            {
                var t = new CvTextDoc { Role = e.Role.Get(l), Place = e.Place.Get(l) };
                if (Any(t.Role)) texts[l] = t;
            }
            doc.Cv.Add(new CvEntryDoc
            {
                Id = isEdu ? $"education-{++eduN}" : $"job-{++jobN}",
                Kind = isEdu ? "education" : "job",
                StartYear = start,
                EndYear = end,
                Present = present,
                Texts = texts
            });
        }

        // ---------- шапка, меню контактов и футер ----------
        var c = db.Contacts.AsNoTracking().FirstOrDefault() ?? new ContactInfo();

        doc.Profile = new ProfileDoc
        {
            Initials = "AK",
            Avatar = string.IsNullOrWhiteSpace(c.AvatarUrl) ? null : Img(c.AvatarUrl),
            Names = Langs.ToDictionary(l => l, _ => c.Name),
            HeaderRole = Langs.ToDictionary(l => l, l => Profession[l]),
            DrawerLine = Langs.ToDictionary(l => l, l => c.RoleCity.Get(l))
        };

        ContactRowDoc Row(string kind, string pl, string linkMode, string url, bool inMenu = true, bool inFooter = false) => new()
        {
            Id = $"row-{kind}",
            Kind = kind,
            SameText = true,
            Texts = new() { ["pl"] = pl },
            LinkMode = linkMode,
            Url = url,
            InMenu = inMenu,
            InFooter = inFooter
        };

        var whatsapp = Row("whatsapp", "", "custom", c.WhatsApp.Url);
        whatsapp.SameText = false;
        whatsapp.Texts = new(WriteWhatsApp);

        var address = Row("address", "", "none", "");
        address.SameText = false;
        address.Texts = Langs.ToDictionary(l => l, l => c.Address.Get(l));

        doc.Contacts =
        [
            Row("email", c.Email, "auto", ""),
            Row("phone", c.Phone, "auto", ""),
            Row("telegram", c.Telegram.Label, "custom", c.Telegram.Url),
            whatsapp,
            Row("instagram", c.Instagram.Label, "custom", c.Instagram.Url, inFooter: true),
            Row("facebook", c.Facebook.Label, "custom", c.Facebook.Url),
            address,
            Row("linkedin", c.LinkedIn.Label, "custom", c.LinkedIn.Url, inFooter: true),
            // Behance раньше показывался только в футере
            Row("behance", string.IsNullOrWhiteSpace(c.Behance.Label) ? "Behance" : c.Behance.Label, "custom", c.Behance.Url, inMenu: false, inFooter: true)
        ];

        doc.Footer = new FooterDoc
        {
            Texts = new(FooterTexts),
            Mail = new FooterMailDoc { Text = c.Email, LinkMode = "auto", Url = "" }
        };

        return doc;
    }

    // ------------------------------------------------------------------ помощники

    private static bool Any(params string[] values) => values.Any(v => !string.IsNullOrWhiteSpace(v));

    private static ImageDoc? Img(string url) =>
        string.IsNullOrWhiteSpace(url) ? null : new ImageDoc { Id = Guid.NewGuid().ToString("N"), Url = url, X = 50, Y = 50 };

    /// <summary>Подпись фото теперь обычный текст: «Fot. Имя / Unsplash», как показывалось раньше</summary>
    private static string Credit(string credit) =>
        string.IsNullOrWhiteSpace(credit) ? "" : $"Fot. {credit} / Unsplash";

    private static (string Start, string End, bool Present) ParsePeriod(string raw)
    {
        var years = Regex.Matches(raw, @"\b(19|20)\d{2}\b").Select(m => m.Value).ToList();
        var start = years.Count > 0 ? years[0] : "";
        if (years.Count >= 2) return (start, years[1], false);
        return (start, "", years.Count == 1 && Regex.IsMatch(raw, @"\p{L}"));
    }
}
