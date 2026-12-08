using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using PortfolioApi.Models;

namespace PortfolioApi.Services;

/// <summary>
/// Адреса страниц проектов (/project/&lt;slug&gt;). Повторяет фронтенд один в один:
/// slugify — src/utils/slug.ts, Assign — assignSlugs в src/projectPage/resolve.ts.
/// Если меняете правила здесь, поменяйте и там (и наоборот), иначе адреса разойдутся.
/// </summary>
public static class Slugs
{
    public const int Max = 60;

    public static readonly Regex SlugRe = new("^[a-z0-9]+(?:-[a-z0-9]+)*$", RegexOptions.Compiled);

    /// <summary>Порядок языков, из которых берётся название для адреса (pickLang(p, "pl") на фронтенде)</summary>
    private static readonly string[] TitleLangs = ["pl", "en", "uk"];

    private static readonly Dictionary<char, string> Map = new()
    {
        ['ą'] = "a", ['ć'] = "c", ['ę'] = "e", ['ł'] = "l", ['ń'] = "n", ['ó'] = "o", ['ś'] = "s", ['ź'] = "z", ['ż'] = "z",
        ['ø'] = "o", ['ß'] = "ss", ['æ'] = "ae", ['œ'] = "oe", ['đ'] = "d",
        ['а'] = "a", ['б'] = "b", ['в'] = "v", ['г'] = "h", ['ґ'] = "g", ['д'] = "d", ['е'] = "e", ['є'] = "ye", ['ж'] = "zh",
        ['з'] = "z", ['и'] = "y", ['і'] = "i", ['ї'] = "yi", ['й'] = "y", ['к'] = "k", ['л'] = "l", ['м'] = "m", ['н'] = "n",
        ['о'] = "o", ['п'] = "p", ['р'] = "r", ['с'] = "s", ['т'] = "t", ['у'] = "u", ['ф'] = "f", ['х'] = "kh", ['ц'] = "ts",
        ['ч'] = "ch", ['ш'] = "sh", ['щ'] = "shch", ['ь'] = "", ['ю'] = "yu", ['я'] = "ya", ['ы'] = "y", ['э'] = "e", ['ё'] = "yo",
        ['ъ'] = "", ['’'] = "", ['\''] = "", ['ʼ'] = "",
    };

    private static readonly Regex NonAlnum = new("[^a-z0-9]+", RegexOptions.Compiled);

    public static bool IsValid(string? slug) =>
        !string.IsNullOrEmpty(slug) && slug.Length <= Max && SlugRe.IsMatch(slug);

    /// <summary>«Willa nad Narwią» → willa-nad-narwia, «Будинок» → budynok</summary>
    public static string Slugify(string? text)
    {
        if (string.IsNullOrEmpty(text)) return "";

        var sb = new StringBuilder();
        foreach (var ch in text.ToLowerInvariant())
        {
            if (Map.TryGetValue(ch, out var rep)) sb.Append(rep);
            else sb.Append(ch);
        }

        // Убираем диакритику (é → e) так же, как фронтенд: NFD и удаление знаков U+0300..U+036F
        var decomposed = sb.ToString().Normalize(NormalizationForm.FormD);
        var plain = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (ch is >= '̀' and <= 'ͯ') continue;
            plain.Append(ch);
        }

        var s = NonAlnum.Replace(plain.ToString(), "-").Trim('-');
        if (s.Length > Max) s = s[..Max];
        return s.TrimEnd('-');
    }

    /// <summary>Название проекта для адреса: польское, если есть, иначе английское, иначе украинское</summary>
    private static string TitleFor(ProjectDoc p)
    {
        if (p.Texts is null) return "";
        foreach (var l in TitleLangs)
        {
            if (p.Texts.TryGetValue(l, out var t) && t is not null && !string.IsNullOrWhiteSpace(t.Title)) return t.Title;
        }
        return "";
    }

    /// <summary>
    /// Адрес каждого проекта (id → slug). Заданный вручную (project.Slug) главнее; остальные берутся из названия.
    /// Если два проекта получают одинаковый адрес из названия, второму добавляется -2, -3 и т. д.
    /// Публичный сайт считает адреса только по видимым проектам, поэтому и сервер для публичных
    /// ответов передаёт сюда список без скрытых.
    /// </summary>
    public static Dictionary<string, string> Assign(IReadOnlyList<ProjectDoc> projects)
    {
        var result = new Dictionary<string, string>();
        var taken = new HashSet<string>();

        foreach (var p in projects)
        {
            var own = (p.Slug ?? "").Trim();
            if (own.Length > 0 && !taken.Contains(own) && !result.ContainsKey(p.Id))
            {
                result[p.Id] = own;
                taken.Add(own);
            }
        }

        for (var i = 0; i < projects.Count; i++)
        {
            var p = projects[i];
            if (result.ContainsKey(p.Id)) continue;

            var bas = Slugify(TitleFor(p));
            if (bas.Length == 0) bas = $"project-{(i + 1).ToString(CultureInfo.InvariantCulture)}";
            var slug = bas;
            for (var n = 2; taken.Contains(slug); n++) slug = $"{bas}-{n.ToString(CultureInfo.InvariantCulture)}";

            result[p.Id] = slug;
            taken.Add(slug);
        }

        return result;
    }
}
