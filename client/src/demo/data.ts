// Демо-данные: вымышленный архитектор и фото Unsplash (как server/Data/DbSeeder.cs).
// Документ в «сыром» виде, как его отдаёт сервер: значения по умолчанию подставит normalizeDocument.
import type { AdminDocument, AdminImage, Lang } from "../admin/types";
import type { ProjectPage } from "../projectPage/types";

type L3<T> = Partial<Record<Lang, T>>;
const L = (pl: string, en: string, uk: string): L3<string> => ({ pl, en, uk });

let n = 0;
const id = (p: string) => `${p}-${++n}`;

const U = (photo: string, w = 1400, h?: number) =>
  `https://images.unsplash.com/photo-${photo}?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=${w}${h ? `&h=${h}` : ""}`;

const img = (url: string, x = 50, y = 50): AdminImage => ({ id: id("img"), url, x, y });

/** Картинка слайда; w/h — пропорции, чтобы страница не прыгала при загрузке */
const simg = (url: string, w: number, h: number, en = "", pl = en) => ({
  ...img(url),
  w,
  h,
  viewer: { on: true, group: "" },
  texts: en ? { pl: { title: "", caption: pl, alt: pl }, en: { title: "", caption: en, alt: en } } : {},
});

const block = (role: string, en: [string, string], pl: [string, string]) => ({
  id: id("b"),
  role,
  texts: { pl: { title: pl[0], body: pl[1] }, en: { title: en[0], body: en[1] } },
});

const slide = (layout: string, rest: Record<string, unknown> = {}) => ({
  id: id("s"),
  layout,
  options: {},
  images: [],
  blocks: [],
  magnify: "viewer",
  anim: "rise",
  ...rest,
});

const menu = (en: string, pl: string) => ({ enabled: true, label: { pl, en } });

// ---------- фото ----------
const P = {
  willa: "1600585154340-be6161a56a0c",
  willa2: "1512917774080-9991f1c4c750",
  willa3: "1600607687939-ce8a6c25118c",
  willa4: "1616486338812-3dadae4b4ace",
  willa5: "1600566753376-12c8ab7fb75b",
  willa6: "1600585154526-990dced4db0d",
  cer: "1577495508048-b635879837f1",
  cer2: "1590381105924-c72589b9ef3f",
  cer3: "1497366216548-37526070297c",
  cer4: "1497215728101-856f4ea42174",
  cer5: "1486406146926-c627a92ad1ab",
  cer6: "1513694203232-719a280e022f",
  lake: "1510798831971-661eb04b3739",
  lake2: "1507525428034-b723cf961d3e",
  lake3: "1470770841072-f978cf4d019e",
  lake4: "1513836279014-a89f7a76ae86",
  lake5: "1600566753190-17f0baa2a6c3",
  mono: "1545324418-cc1a3fa10c00",
  mono2: "1600607687920-4e2a09cf159d",
  mono3: "1512918728675-ed5a9ecdebfd",
  mono4: "1600585152220-90363fe7e115",
  mono5: "1600573472591-ee6b68d14c68",
  mono6: "1600566753086-00f18fb6b3ea",
  hero: "1635356200963-544fbe261517",
  avatar: "1534528741775-53994a69daeb",
};

// ---------- страницы проектов ----------
const willaPage = {
  v: 1,
  languages: ["pl", "en"],
  defaultCredit: "R ARCHITECTURE",
  viewer: { scrollToSlide: true },
  slides: [
    slide("cover", { magnify: "none", anim: "none" }),
    slide("media-text", {
      options: { side: "right", ratio: "natural" },
      images: [simg(U(P.willa2, 1200, 1500), 1200, 1500, "Entrance from the river side", "Wejście od strony rzeki")],
      blocks: [
        block("heading", ["A house that listens to the river", ""], ["Dom, który słucha rzeki", ""]),
        block(
          "text",
          ["", "A single-storey villa on a narrow plot above the Narew. Long, low and quiet — the building steps back so the landscape can lead."],
          ["", "Parterowa willa na wąskiej działce nad Narwią. Długa, niska i cicha — budynek cofa się, żeby prowadził krajobraz."],
        ),
        block(
          "text",
          ["", "Glazing runs the full length of the living zone; deep eaves keep the summer sun out and let the low winter light in."],
          ["", "Przeszklenia biegną przez całą strefę dzienną; głębokie okapy chronią przed letnim słońcem i wpuszczają niskie zimowe światło."],
        ),
      ],
      menu: menu("Concept", "Koncepcja"),
    }),
    slide("row", {
      options: { columns: 3, ratio: "4:3" },
      images: [
        simg(U(P.willa3, 1200, 900), 1200, 900, "Living room", "Salon"),
        simg(U(P.willa5, 1200, 900), 1200, 900, "Kitchen", "Kuchnia"),
        simg(U(P.willa6, 1200, 900), 1200, 900, "Terrace", "Taras"),
      ],
      show: { titles: false, captions: true },
      menu: menu("Interiors", "Wnętrza"),
    }),
    slide("full", {
      options: { height: "screen", text: "bottom-left" },
      images: [simg(U(P.willa, 2400), 2400, 1600, "Evening view from the garden", "Widok z ogrodu wieczorem")],
      blocks: [
        block("heading", ["Light first", ""], ["Najpierw światło", ""]),
        block("text", ["", "Every room faces the water. The roof line follows the bank."], ["", "Każde pomieszczenie patrzy na wodę. Linia dachu podąża za brzegiem."]),
      ],
    }),
    slide("numbers", {
      options: { align: "center" },
      blocks: [
        block("heading", ["In numbers", ""], ["W liczbach", ""]),
        block("fact", ["Usable area", "214 m²"], ["Powierzchnia użytkowa", "214 m²"]),
        block("fact", ["Glazed façade", "38 m"], ["Przeszklona elewacja", "38 m"]),
        block("fact", ["Energy demand", "A+"], ["Zapotrzebowanie na energię", "A+"]),
        block("fact", ["From sketch to keys", "22 mo."], ["Od szkicu do kluczy", "22 mies."]),
      ],
      menu: menu("Numbers", "Liczby"),
    }),
    slide("compare", {
      options: { direction: "left-right", start: 50 },
      magnify: "none",
      images: [simg(U(P.willa6, 1600, 1000), 1600, 1000, "Visualisation", "Wizualizacja"), simg(U(P.willa, 1600, 1000), 1600, 1000, "Built", "Realizacja")],
      blocks: [
        block("heading", ["Visualisation vs. reality", ""], ["Wizualizacja a realizacja", ""]),
        block("text", ["", "Drag the handle to compare."], ["", "Przeciągnij uchwyt, żeby porównać."]),
      ],
    }),
    slide("quote", {
      options: { align: "center" },
      blocks: [
        block(
          "quote",
          ["Client", "We wanted a house that does not compete with the view. We got one that frames it."],
          ["Inwestor", "Chcieliśmy domu, który nie konkuruje z widokiem. Dostaliśmy taki, który go oprawia."],
        ),
      ],
    }),
  ],
};

const ceramicsPage = {
  v: 1,
  languages: ["pl", "en"],
  defaultCredit: "Moritz Kindler",
  viewer: { scrollToSlide: true },
  background: { type: "color", color: "#efebe4" },
  slides: [
    slide("cover", { magnify: "none", anim: "none" }),
    slide("mosaic", {
      options: { side: "left" },
      images: [
        simg(U(P.cer2, 1200, 1600), 1200, 1600, "The old kiln hall", "Dawna hala pieców"),
        simg(U(P.cer3, 1200, 800), 1200, 800, "Workshop", "Pracownia"),
        simg(U(P.cer4, 1200, 800), 1200, 800, "Gallery", "Galeria"),
      ],
      menu: menu("Spaces", "Przestrzenie"),
    }),
    slide("sticky", {
      options: { side: "left", ratio: "natural" },
      images: [simg(U(P.cer5, 1400, 1000), 1400, 1000), simg(U(P.cer4, 1400, 1000), 1400, 1000), simg(U(P.cer, 1400, 933), 1400, 933)],
      blocks: [
        block("heading", ["Brick, steel, clay", ""], ["Cegła, stal, glina", ""]),
        block(
          "text",
          ["", "A 1920s vodka-factory hall in Praga becomes a ceramics centre: open studios, kilns, a shop and a gallery under one roof."],
          ["", "Hala dawnej wytwórni wódek z lat 20. na Pradze staje się centrum ceramiki: otwarte pracownie, piece, sklep i galeria pod jednym dachem."],
        ),
        block(
          "text",
          ["", "We kept the brick and the crane rails and added a light steel mezzanine that can be taken apart again."],
          ["", "Zachowaliśmy cegłę i tory suwnicy, a dodaliśmy lekką stalową antresolę, którą można znów rozebrać."],
        ),
      ],
      menu: menu("Approach", "Podejście"),
    }),
    slide("strip", {
      options: { size: "medium" },
      images: [
        simg(U(P.cer3, 1200, 800), 1200, 800),
        simg(U(P.cer2, 900, 1200), 900, 1200),
        simg(U(P.cer4, 1200, 800), 1200, 800),
        simg(U(P.cer6, 1200, 900), 1200, 900),
        simg(U(P.cer5, 1000, 1200), 1000, 1200),
      ],
      blocks: [block("heading", ["Details", ""], ["Detale", ""])],
    }),
    slide("steps", {
      blocks: [
        block("heading", ["Process", ""], ["Proces", ""]),
        block("column", ["Survey", "Measured drawings and a materials inventory of the hall."], ["Inwentaryzacja", "Pomiary i spis materiałów hali."]),
        block("column", ["Concept", "Three variants discussed with the conservator."], ["Koncepcja", "Trzy warianty uzgodnione z konserwatorem."]),
        block("column", ["Permit", "Building permit and fire strategy for the kilns."], ["Pozwolenie", "Pozwolenie na budowę i strategia pożarowa dla pieców."]),
        block("column", ["On site", "Author's supervision until opening day."], ["Budowa", "Nadzór autorski aż do otwarcia."]),
      ],
      menu: menu("Process", "Proces"),
    }),
    slide("carousel", {
      images: [
        simg(U(P.cer, 1600, 1067), 1600, 1067, "Main hall", "Główna hala"),
        simg(U(P.cer3, 1600, 1067), 1600, 1067, "Studios", "Pracownie"),
        simg(U(P.cer4, 1600, 1067), 1600, 1067, "Shop", "Sklep"),
        simg(U(P.cer5, 1600, 1067), 1600, 1067, "Courtyard", "Dziedziniec"),
      ],
      blocks: [block("heading", ["Opening day", ""], ["Dzień otwarcia", ""])],
    }),
    slide("credits", {
      options: { columns: 3 },
      blocks: [
        block("heading", ["Credits", ""], ["Zespół", ""]),
        block("fact", ["Architecture", "Aleksandra Kowalska, Studio Forma"], ["Architektura", "Aleksandra Kowalska, Studio Forma"]),
        block("fact", ["Structure", "Konstrukt Sp. z o.o."], ["Konstrukcja", "Konstrukt Sp. z o.o."]),
        block("fact", ["Photography", "Moritz Kindler"], ["Zdjęcia", "Moritz Kindler"]),
      ],
    }),
  ],
};

// ---------- документ ----------
const project = (
  key: string,
  year: string,
  credit: string,
  main: string,
  gallery: string[],
  texts: Record<Lang, { title: string; type: string; location: string; alt: string }>,
  extra: { slug?: string; page?: unknown } = {},
) => ({
  id: `demo-${key}`,
  hidden: false,
  year,
  credit,
  image: img(U(main)),
  cardImage: null,
  gallery: gallery.map((g) => img(g)),
  galleryLayout: "aligned" as const,
  texts,
  slug: extra.slug ?? "",
  previousSlugs: [],
  page: (extra.page ?? null) as ProjectPage | null,
});

const t = (title: string, type: L3<string>, location: L3<string>, alt: L3<string>) =>
  Object.fromEntries((["pl", "en", "uk"] as Lang[]).map((l) => [l, { title, type: type[l]!, location: location[l]!, alt: alt[l]! }])) as Record<
    Lang,
    { title: string; type: string; location: string; alt: string }
  >;

export function demoDocument(): AdminDocument {
  n = 0;
  const projects = [
    project(
      "willa",
      "2024",
      "R ARCHITECTURE",
      P.willa,
      [U(P.willa2, 600, 1000), U(P.willa3, 500), U(P.willa4, 600, 1000), U(P.willa5, 500), U(P.willa6, 500)],
      t(
        "Willa Nad Narwią",
        L("Architektura rezydencjalna", "Residential architecture", "Житлова архітектура"),
        L("Serock", "Serock", "Серок"),
        L(
          "Nowoczesna parterowa willa z dużymi przeszkleniami nad rzeką",
          "Modern single-storey villa with large glazing by the river",
          "Сучасна одноповерхова вілла з великими заскленими фасадами біля річки",
        ),
      ),
      { slug: "willa-nad-narwia", page: willaPage },
    ),
    project(
      "koneser",
      "2023",
      "Moritz Kindler",
      P.cer,
      [U(P.cer2, 600, 1100), U(P.cer3, 500), U(P.cer4, 500), U(P.cer5, 500), U(P.cer6, 500)],
      t(
        "Centrum Ceramiki Koneser",
        L("Rewitalizacja i kultura", "Revitalisation and culture", "Ревіталізація та культура"),
        L("Warszawa, Praga", "Warsaw, Praga", "Варшава, Прага"),
        L(
          "Ceglana zabytkowa hala zaadaptowana na nowoczesną przestrzeń wystawienniczą",
          "Historic brick hall converted into a modern exhibition space",
          "Історичний цегляний зал, перетворений на сучасний виставковий простір",
        ),
      ),
      { slug: "centrum-ceramiki-koneser", page: ceramicsPage },
    ),
    project(
      "jeziorak",
      "2024",
      "Sébastien Jermer",
      P.lake,
      [U(P.lake2, 600, 1000), U(P.lake3, 500), U(P.lake4, 600, 1000), U(P.willa, 500), U(P.lake5, 500)],
      t(
        "Przystań Jeziorak",
        L("Infrastruktura rekreacyjna", "Recreational infrastructure", "Рекреаційна інфраструктура"),
        L("Iława", "Iława", "Ілава"),
        L("Drewniany pawilon nad brzegiem jeziora o świcie", "Wooden pavilion on the lake shore at dawn", "Дерев'яний павільйон на березі озера на світанку"),
      ),
    ),
    project(
      "mokotow",
      "2025",
      "Jonas Jacobsson",
      P.mono,
      [U(P.cer6, 600, 1050), U(P.mono2, 500), U(P.mono3, 600, 1000), U(P.mono4, 500), U(P.mono5, 500), U(P.mono6, 500)],
      t(
        "Monolit Mokotów",
        L("Wielorodzinny budynek mieszkalny", "Multi-family residential building", "Багатоквартирний житловий будинок"),
        L("Warszawa", "Warsaw", "Варшава"),
        L(
          "Grafitowa minimalistyczna fasada z geometrycznymi loggiami",
          "Minimalist graphite façade with geometric loggias",
          "Мінімалістичний графітовий фасад із геометричними лоджіями",
        ),
      ),
    ),
  ];

  const heroSlide = (projectId: string, tag: L3<string>, title: L3<string>, desc: L3<string>) => ({
    id: id("hs"),
    image: null,
    icons: ["sun", "cube", "eye"],
    projectId,
    texts: Object.fromEntries(
      (["pl", "en", "uk"] as Lang[]).map((l) => [
        l,
        {
          tag: tag[l]!,
          project: projects.find((p) => p.id === projectId)!.texts[l].title,
          title: title[l]!,
          description: desc[l]!,
          features: [
            { title: L("Światło", "Light", "Світло")[l]!, text: L("Okna na południe", "South-facing glazing", "Вікна на південь")[l]! },
            { title: L("Forma", "Form", "Форма")[l]!, text: L("Prosta bryła", "A simple volume", "Проста форма")[l]! },
            { title: L("Widok", "View", "Краєвид")[l]!, text: L("Krajobraz w centrum", "Landscape first", "Краєвид у центрі")[l]! },
          ],
        },
      ]),
    ),
  });

  const doc = {
    site: { title: "Aleksandra Kowalska — architect (demo)", favicon: null },
    hero: {
      image: img(U(P.hero, 1600)),
      credit: "Llewellyn De Belder",
      texts: Object.fromEntries(
        (["pl", "en", "uk"] as Lang[]).map((l) => [
          l,
          {
            index: L("Portfolio — 2025", "Portfolio — 2025", "Портфоліо — 2025")[l]!,
            eyebrow: L("Architektura / Urbanistyka / Wnętrza", "Architecture / Urbanism / Interiors", "Архітектура / Урбаністика / Інтер'єри")[l]!,
            titleStart: L("Projektuję miejsca,", "Designing spaces that", "Створюю простори,")[l]!,
            titleEm: L("na dłużej.", "endure.", "що залишаються надовго.")[l]!,
            description: L(
              "Architektka z Warszawy. Łączę prostotę formy z uważnością na kontekst, światło i potrzeby człowieka.",
              "Architect based in Warsaw. Combining minimalism with sensitivity to context, natural light, and human needs.",
              "Архітекторка з Варшави. Поєдную простоту форми з увагою до контексту, природного світла та потреб людини.",
            )[l]!,
            imageAlt: L("Detal architektury", "Architectural detail", "Архітектурна деталь")[l]!,
          },
        ]),
      ),
      slides: [
        heroSlide(
          "demo-willa",
          L("Dom jednorodzinny", "Private house", "Приватний будинок"),
          L("Dom nad rzeką", "A house by the river", "Будинок над річкою"),
          L("Parterowa willa, która oddaje pierwszy plan krajobrazowi.", "A single-storey villa that lets the landscape lead.", "Одноповерхова вілла, що поступається краєвиду."),
        ),
        heroSlide(
          "demo-koneser",
          L("Rewitalizacja", "Revitalisation", "Ревіталізація"),
          L("Nowe życie starej hali", "New life for an old hall", "Нове життя старого цеху"),
          L("Hala z lat 20. jako centrum ceramiki.", "A 1920s hall turned into a ceramics centre.", "Цех 1920-х став центром кераміки."),
        ),
      ],
    },
    about: {
      texts: Object.fromEntries(
        (["pl", "en", "uk"] as Lang[]).map((l) => [
          l,
          {
            quoteStart: L("Wierzę, że dobra architektura zaczyna się od ", "I believe that good architecture begins with ", "Я вірю, що хороша архітектура починається з ")[l]!,
            quoteEm: L("słuchania.", "listening.", "уміння слухати.")[l]!,
            bio: L(
              "Jestem architektką z 7-letnim doświadczeniem w projektowaniu przestrzeni mieszkaniowych, publicznych i komercyjnych. Interesuje mnie architektura odpowiedzialna — osadzona w miejscu, trwała i bliska ludziom.",
              "I am an architect with 7 years of experience in residential, public, and commercial spaces. I focus on responsible architecture — rooted in its place, durable, and human-centered.",
              "Архітекторка з 7-річним досвідом проєктування житлових, громадських та комерційних об'єктів. Мене надихає відповідальна архітектура — довговічна, споріднена з місцем і близька людям.",
            )[l]!,
          },
        ]),
      ),
      linkMode: "email",
      url: "",
    },
    cv: [
      cv("education", "2010", "2016", false, L("Architektura i Urbanistyka", "Architecture & Urban Planning", "Архітектура та урбаністика"), L("Politechnika Warszawska", "Warsaw University of Technology", "Варшавська Політехніка")),
      cv("job", "2021", "", true, L("Senior Architect", "Senior Architect", "Senior Architect"), L("Studio Forma, Warszawa", "Studio Forma, Warsaw", "Studio Forma, Варшава")),
      cv("job", "2018", "2021", false, L("Architekt", "Architect", "Архітекторка"), L("WXCA, Warszawa", "WXCA, Warsaw", "WXCA, Варшава")),
      cv("job", "2016", "2018", false, L("Junior Architect", "Junior Architect", "Junior Architect"), L("Atelier Nord, Kopenhaga", "Atelier Nord, Copenhagen", "Atelier Nord, Копенгаген")),
    ],
    profile: {
      initials: "AK",
      avatar: img(U(P.avatar, 250)),
      names: L("Aleksandra Kowalska", "Aleksandra Kowalska", "Олександра Ковальська"),
      headerRole: L("Architektka", "Architect", "Архітекторка"),
      drawerLine: L("Architektka / Warszawa", "Architect / Warsaw", "Архітекторка / Варшава"),
    },
    contacts: [
      contact("email", "hello@example.com", "auto", "", true, true),
      contact("phone", "+48 500 123 456", "auto", "", true, false),
      contact("instagram", "@akowalska.arch", "custom", "https://instagram.com", true, true),
      contact("linkedin", "Aleksandra Kowalska", "custom", "https://linkedin.com", true, true),
      {
        ...contact("address", "", "none", "", true, false),
        sameText: false,
        texts: L("ul. Mokotowska 15/4\n00-640 Warszawa", "ul. Mokotowska 15/4\n00-640 Warsaw", "вул. Мокотовська 15/4\n00-640 Варшава"),
      },
    ],
    footer: {
      texts: Object.fromEntries(
        (["pl", "en", "uk"] as Lang[]).map((l) => [
          l,
          {
            eyebrow: L("Kontakt", "Contact", "Контакт")[l]!,
            titleStart: L("Porozmawiajmy o ", "Let's talk about ", "Поговорімо про ")[l]!,
            titleEm: L("Twoim projekcie.", "your project.", "ваш проєкт.")[l]!,
          },
        ]),
      ),
      mail: { text: "hello@example.com", linkMode: "auto", url: "" },
    },
    oldProjects: { sameText: false, texts: {}, url: "" },
    projects,
  };

  return doc as unknown as AdminDocument;
}

function cv(kind: string, startYear: string, endYear: string, present: boolean, role: L3<string>, place: L3<string>) {
  return {
    id: id("cv"),
    kind,
    startYear,
    endYear,
    present,
    texts: Object.fromEntries((["pl", "en", "uk"] as Lang[]).map((l) => [l, { role: role[l], place: place[l] }])),
  };
}

function contact(kind: string, text: string, linkMode: string, url: string, inMenu: boolean, inFooter: boolean) {
  return { id: id("c"), kind, customLabel: {}, sameText: true, texts: { pl: text }, linkMode, url, inMenu, inFooter };
}

/** id и названия проектов: для фальшивой статистики */
export const DEMO_PROJECTS = [
  { id: "demo-willa", slug: "willa-nad-narwia", weight: 5 },
  { id: "demo-koneser", slug: "centrum-ceramiki-koneser", weight: 4 },
  { id: "demo-jeziorak", slug: "", weight: 2 },
  { id: "demo-mokotow", slug: "", weight: 3 },
];
