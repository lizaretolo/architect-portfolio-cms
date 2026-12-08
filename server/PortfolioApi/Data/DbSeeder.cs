using PortfolioApi.Models;

namespace PortfolioApi.Data;

/// <summary>
/// Заполняет пустую БД данными, которые раньше лежали во фронтенде
/// (data/projects.ts, data/translations.ts). Выполняется только если таблицы пусты.
/// Дальше данные можно менять прямо в portfolio.db (например, через DB Browser for SQLite).
/// </summary>
public static class DbSeeder
{
    private static Localized L(string pl, string en, string uk) => new() { Pl = pl, En = en, Uk = uk };
    private static Localized Same(string v) => L(v, v, v);
    private static SocialLink S(string label, string url) => new() { Label = label, Url = url };

    private static List<ProjectImage> Images(params string[] urls) =>
        urls.Select((u, i) => new ProjectImage { Order = i + 1, Url = u }).ToList();

    public static void Seed(AppDbContext db)
    {
        if (!db.Hero.Any())
        {
            db.Hero.Add(new HeroSection
            {
                ImageUrl = "https://images.unsplash.com/photo-1635356200963-544fbe261517?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1600",
                Credit = "Llewellyn De Belder",
                ImageAlt = L("Detal architektury", "Architectural detail", "Архітектурна деталь"),
                Index = L("Portfolio — 2025", "Portfolio — 2025", "Портфоліо — 2025"),
                Eyebrow = L("Architektura / Urbanistyka / Wnętrza", "Architecture / Urbanism / Interiors", "Архітектура / Урбаністика / Інтер'єри"),
                TitleStart = L("Projektuję miejsca,", "Designing spaces that", "Створюю простори,"),
                TitleEm = L("na dłużej.", "endure.", "що залишаються надовго."),
                Description = L(
                    "Architektka z Warszawy. Łączę prostotę formy z uważnością na kontekst, światło i potrzeby człowieka.",
                    "Architect based in Warsaw. Combining minimalism with sensitivity to context, natural light, and human needs.",
                    "Архітекторка з Варшави. Поєдную простоту форми з увагою до контексту, природного світла та потреб людини.")
            });
        }

        if (!db.Projects.Any())
        {
            db.Projects.AddRange(new List<Project>
            {
        new()
        {
            Order = 1, Number = "01", Title = "Willa Nad Narwią", Year = "2024", Credit = "R ARCHITECTURE",
            Image = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400",
            Type = L("Architektura rezydencjalna", "Residential architecture", "Житлова архітектура"),
            Location = L("Serock", "Serock", "Серок"),
            Alt = L("Nowoczesna parterowa willa z dużymi przeszkleniami nad rzeką", "Modern single-storey villa with large glazing by the river", "Сучасна одноповерхова вілла з великими заскленими фасадами біля річки"),
            SubImages = Images(
                "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1000",
                "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1000",
                "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1600585154526-990dced4db0d?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500")
        },
        new()
        {
            Order = 2, Number = "02", Title = "Centrum Ceramiki Koneser", Year = "2023", Credit = "Moritz Kindler",
            Image = "https://images.unsplash.com/photo-1577495508048-b635879837f1?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400",
            Type = L("Rewitalizacja i kultura", "Revitalisation and culture", "Ревіталізація та культура"),
            Location = L("Warszawa, Praga", "Warsaw, Praga", "Варшава, Прага"),
            Alt = L("Ceglana zabytkowa hala zaadaptowana na nowoczesną przestrzeń wystawienniczą", "Historic brick hall converted into a modern exhibition space", "Історичний цегляний зал, перетворений на сучасний виставковий простір"),
            SubImages = Images(
                "https://images.unsplash.com/photo-1590381105924-c72589b9ef3f?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1100",
                "https://images.unsplash.com/photo-1497366216548-37526070297c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1497215728101-856f4ea42174?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1513694203232-719a280e022f?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500")
        },
        new()
        {
            Order = 3, Number = "03", Title = "Przystań Jeziorak", Year = "2024", Credit = "Sébastien Jermer",
            Image = "https://images.unsplash.com/photo-1510798831971-661eb04b3739?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400",
            Type = L("Infrastruktura rekreacyjna", "Recreational infrastructure", "Рекреаційна інфраструктура"),
            Location = L("Iława", "Iława", "Ілава"),
            Alt = L("Drewniany pawilon nad brzegiem jeziora o świcie", "Wooden pavilion on the lake shore at dawn", "Дерев'яний павільйон на березі озера на світанку"),
            SubImages = Images(
                "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1000",
                "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1000",
                "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500")
        },
        new()
        {
            Order = 4, Number = "04", Title = "Monolit Mokotów", Year = "2025", Credit = "Jonas Jacobsson",
            Image = "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400",
            Type = L("Wielorodzinny budynek mieszkalny", "Multi-family residential building", "Багатоквартирний житловий будинок"),
            Location = L("Warszawa", "Warsaw", "Варшава"),
            Alt = L("Grafitowa minimalistyczna fasada z geometrycznymi loggiami", "Minimalist graphite façade with geometric loggias", "Мінімалістичний графітовий фасад із геометричними лоджіями"),
            SubImages = Images(
                "https://images.unsplash.com/photo-1513694203232-719a280e022f?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1050",
                "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600&h=1000",
                "https://images.unsplash.com/photo-1600585152220-90363fe7e115?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500",
                "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=500")
        }
            });
        }

        if (!db.About.Any())
        {
            db.About.Add(new AboutSection
            {
                QuoteStart = L("Wierzę, że dobra architektura zaczyna się od ", "I believe that good architecture begins with ", "Я вірю, що хороша архітектура починається з "),
                QuoteEm = L("słuchania.", "listening.", "уміння слухати."),
                Bio = L(
                    "Jestem architektką z 7-letnim doświadczeniem w projektowaniu przestrzeni mieszkaniowych, publicznych i komercyjnych. Interesuje mnie architektura odpowiedzialna — osadzona w miejscu, trwała i bliska ludziom.",
                    "I am an architect with 7 years of experience in residential, public, and commercial spaces. I focus on responsible architecture — rooted in its place, durable, and human-centered.",
                    "Архітекторка з 7-річним досвідом проєктування житлових, громадських та комерційних об'єктів. Мене надихає відповідальна архітектура — довговічна, споріднена з місцем і близька людям.")
            });
        }

        if (!db.CvEntries.Any())
        {
            db.CvEntries.AddRange(
                new CvEntry
                {
                    Kind = CvKind.Education, Order = 1,
                    Period = Same("2020 – 2026"),
                    Role = L("Ukończone studia architektoniczne", "Degree in Architecture", "Закінчила архітектурний факультет"),
                    Place = L("Szczecin", "Szczecin", "Щецин")
                },
                new CvEntry
                {
                    Kind = CvKind.Job, Order = 1,
                    Period = L("2021 — obecnie", "2021 — present", "2021 — дотепер"),
                    Role = Same("Senior Architect"),
                    Place = L("Studio Forma, Warszawa", "Studio Forma, Warsaw", "Studio Forma, Варшава")
                },
                new CvEntry
                {
                    Kind = CvKind.Job, Order = 2,
                    Period = Same("2018 — 2021"),
                    Role = Same("Architect"),
                    Place = L("WXCA, Warszawa", "WXCA, Warsaw", "WXCA, Варшава")
                },
                new CvEntry
                {
                    Kind = CvKind.Job, Order = 3,
                    Period = Same("2016 — 2018"),
                    Role = Same("Junior Architect"),
                    Place = L("Atelier Nord, Kopenhaga", "Atelier Nord, Copenhagen", "Atelier Nord, Копенгаген")
                },
                new CvEntry
                {
                    Kind = CvKind.Job, Order = 4,
                    Period = Same("2010 — 2016"),
                    Role = L("Architektura i Urbanistyka", "Architecture & Urban Planning", "Архітектура та урбаністика"),
                    Place = L("Politechnika Warszawska", "Warsaw University of Technology", "Варшавська Політехніка")
                });
        }

        if (!db.Contacts.Any())
        {
            db.Contacts.Add(new ContactInfo
            {
                Name = "Aleksandra Kowalska",
                AvatarUrl = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=250",
                Email = "hello@akowalska.pl",
                Phone = "+48 500 123 456",
                RoleCity = L("Architektka / Warszawa", "Architect / Warsaw", "Архітекторка / Варшава"),
                Address = L(
                    "ul. Mokotowska 15/4\n00-640 Warszawa",
                    "ul. Mokotowska 15/4\n00-640 Warsaw",
                    "вул. Мокотовська 15/4\n00-640 Варшава"),
                Telegram = S("@akowalska_arch", "https://t.me/akowalska_arch"),
                WhatsApp = S("+48 500 123 456", "https://wa.me/48500123456"),
                Instagram = S("@akowalska.arch", "https://instagram.com"),
                Facebook = S("Aleksandra Kowalska Arch", "https://facebook.com"),
                LinkedIn = S("Aleksandra Kowalska", "https://linkedin.com"),
                Behance = S("Behance", "https://behance.net")
            });
        }

        db.SaveChanges();
    }
}
