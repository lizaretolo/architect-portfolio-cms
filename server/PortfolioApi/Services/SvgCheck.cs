using System.Text;
using System.Text.RegularExpressions;
using System.Xml;

namespace PortfolioApi.Services;

/// <summary>
/// Проверка SVG перед загрузкой (декоративный рисунок слайда).
///
/// SVG это не картинка, а документ: в нём может быть скрипт, обработчик события или ссылка
/// на чужой адрес. Если такой файл открыть напрямую по адресу /uploads/…, скрипт выполнится
/// на домене сайта. Поэтому файл не «чистится», а принимается только целиком безопасный:
/// при любой находке загрузка отклоняется с понятной причиной.
///
/// Разрешено: обычные элементы рисунка (path, rect, g, градиенты, маски, фильтры, текст, style),
/// служебные данные редакторов (Inkscape, Illustrator, Sketch, Affinity), ссылки только внутрь
/// файла (#id) и встроенные картинки data:image/png|jpeg|gif|webp.
/// Запрещено: DTD и сущности, инструкции обработки (xml-stylesheet), script, foreignObject,
/// iframe/embed/object, анимации (set/animate могут подменить ссылку), a, атрибуты on*,
/// внешние ссылки, javascript:/vbscript:, @import, элементы из пространства имён XHTML и неизвестных.
/// </summary>
public static class SvgCheck
{
    public const int MaxBytes = 1024 * 1024; // 1 МБ: для рисунка-декора с запасом

    private const string SvgNs = "http://www.w3.org/2000/svg";
    private const string XlinkNs = "http://www.w3.org/1999/xlink";
    private const string XmlNs = "http://www.w3.org/XML/1998/namespace";
    private const string XmlnsNs = "http://www.w3.org/2000/xmlns/";

    private const int MaxElements = 50_000;
    private const int MaxDepth = 100;

    /// <summary>Элементы SVG, которые можно использовать в рисунке</summary>
    private static readonly HashSet<string> AllowedSvgElements = new(StringComparer.Ordinal)
    {
        "svg", "g", "defs", "symbol", "use", "switch", "title", "desc", "metadata", "style",
        "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
        "text", "tspan", "textPath",
        "linearGradient", "radialGradient", "stop", "pattern", "clipPath", "mask", "marker", "image",
        "filter", "feBlend", "feColorMatrix", "feComponentTransfer", "feComposite", "feConvolveMatrix",
        "feDiffuseLighting", "feDisplacementMap", "feDistantLight", "feDropShadow", "feFlood",
        "feFuncA", "feFuncB", "feFuncG", "feFuncR", "feGaussianBlur", "feImage", "feMerge", "feMergeNode",
        "feMorphology", "feOffset", "fePointLight", "feSpecularLighting", "feSpotLight", "feTile", "feTurbulence",
    };

    /// <summary>Служебные данные графических редакторов: браузер их не показывает и не выполняет</summary>
    private static readonly string[] EditorNamespaces =
    [
        "http://www.inkscape.org/namespaces/inkscape",
        "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd",
        "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
        "http://creativecommons.org/ns#",
        "http://web.resource.org/cc/",
        "http://purl.org/dc/elements/1.1/",
        "http://www.bohemiancoding.com/sketch/ns",
        "http://www.serif.com/",
        "http://svgjs.dev/svgjs",
        "http://svgjs.com/svgjs",
        "http://ns.adobe.com/", // все пространства имён Illustrator начинаются так
    ];

    /// <summary>Элементы, у которых href может быть встроенной картинкой data:image/…</summary>
    private static readonly HashSet<string> ImageElements = new(StringComparer.Ordinal) { "image", "feImage" };

    private static readonly Regex DataImageRe = new(
        @"^data:image/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]*$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase);

    // url(...) в атрибутах и CSS: разрешены только ссылки внутрь файла (#id) и встроенные data:
    private static readonly Regex CssUrlRe = new(@"url\(\s*(['""]?)\s*([^'"")\s]*)", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    /// <summary>Похож ли файл на SVG (а не на другой текст): решает, проверять ли его как SVG</summary>
    public static bool LooksLikeSvg(byte[] bytes)
    {
        var head = Encoding.UTF8.GetString(bytes, 0, Math.Min(bytes.Length, 4096)).TrimStart('﻿', ' ', '\t', '\r', '\n');
        return head.StartsWith('<') && head.Contains("<svg", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>null: файл безопасен. Иначе причина отказа (по-английски, как остальные ошибки API)</summary>
    public static string? Validate(byte[] bytes)
    {
        if (bytes.Length > MaxBytes) return "The SVG file is too large (max 1 MB).";

        var settings = new XmlReaderSettings
        {
            DtdProcessing = DtdProcessing.Prohibit, // без DTD нет сущностей: ни «XML-бомбы», ни чтения файлов
            XmlResolver = null,
            IgnoreComments = true,
            IgnoreWhitespace = false,
            MaxCharactersInDocument = MaxBytes * 2L,
            CloseInput = true,
        };

        var stack = new Stack<string>();
        var elements = 0;
        var sawRoot = false;

        try
        {
            using var reader = XmlReader.Create(new MemoryStream(bytes), settings);
            while (reader.Read())
            {
                switch (reader.NodeType)
                {
                    case XmlNodeType.ProcessingInstruction:
                        // например <?xml-stylesheet href="…"?>: подгрузка внешних стилей
                        return "The SVG contains a processing instruction (<?…?>), which is not allowed.";

                    case XmlNodeType.DocumentType:
                    case XmlNodeType.EntityReference:
                        return "The SVG contains a DTD or entities, which are not allowed.";

                    case XmlNodeType.Element:
                    {
                        if (++elements > MaxElements) return "The SVG is too complex.";
                        if (reader.Depth > MaxDepth) return "The SVG is nested too deeply.";

                        var ns = reader.NamespaceURI;
                        var name = reader.LocalName;

                        if (!sawRoot)
                        {
                            sawRoot = true;
                            if (ns != SvgNs || name != "svg")
                                return "The file is not an SVG image (the root element must be <svg> with xmlns=\"http://www.w3.org/2000/svg\").";
                        }

                        if (ns == SvgNs)
                        {
                            if (!AllowedSvgElements.Contains(name))
                                return $"The SVG contains the element <{Clip(name)}>, which is not allowed (scripts, animations, links and embedded HTML are forbidden).";
                        }
                        else if (!IsEditorNamespace(ns))
                        {
                            return $"The SVG contains the element <{Clip(reader.Name)}> from an unknown namespace.";
                        }

                        var error = CheckAttributes(reader, name, ns == SvgNs);
                        if (error is not null) return error;

                        if (!reader.IsEmptyElement) stack.Push(ns == SvgNs ? name : "");
                        break;
                    }

                    case XmlNodeType.EndElement:
                        if (stack.Count > 0) stack.Pop();
                        break;

                    case XmlNodeType.Text:
                    case XmlNodeType.CDATA:
                        if (stack.Count > 0 && stack.Peek() == "style")
                        {
                            var cssError = CheckCss(reader.Value);
                            if (cssError is not null) return cssError;
                        }
                        break;
                }
            }
        }
        catch (XmlException)
        {
            return "The file is not a valid SVG (XML error, DTD or entities).";
        }

        return sawRoot ? null : "The file is not an SVG image.";
    }

    private static bool IsEditorNamespace(string ns) =>
        EditorNamespaces.Any(e => ns.StartsWith(e, StringComparison.Ordinal));

    private static string? CheckAttributes(XmlReader reader, string element, bool isSvgElement)
    {
        if (!reader.MoveToFirstAttribute()) return null;
        try
        {
            do
            {
                var ns = reader.NamespaceURI;
                var name = reader.LocalName;
                var value = reader.Value;

                // объявления пространств имён (xmlns, xmlns:xlink): сами по себе безопасны,
                // элементы из чужих пространств проверяются отдельно
                if (ns == XmlnsNs) continue;

                if (name.StartsWith("on", StringComparison.OrdinalIgnoreCase))
                    return $"The SVG contains the event handler attribute '{Clip(reader.Name)}', which is not allowed.";

                if (ns == XmlNs && name == "base")
                    return "The SVG contains xml:base, which is not allowed.";

                var compact = Compact(value);
                if (compact.Contains("javascript:") || compact.Contains("vbscript:") || compact.Contains("data:text/html")
                    || compact.Contains("data:application/xhtml") || compact.Contains("data:image/svg"))
                    return $"The SVG attribute '{Clip(reader.Name)}' contains a forbidden address.";

                // ссылки: только внутрь файла, у <image> ещё и встроенная картинка
                if (name == "href" && (ns == XlinkNs || ns.Length == 0))
                {
                    var href = value.Trim();
                    var ok = href.StartsWith('#')
                          || (isSvgElement && ImageElements.Contains(element) && DataImageRe.IsMatch(href));
                    if (!ok) return $"The SVG contains a link to '{Clip(href)}'. Only links inside the file (#id) and embedded PNG/JPEG/GIF/WebP images are allowed.";
                    continue;
                }

                if (name == "style")
                {
                    var cssError = CheckCss(value);
                    if (cssError is not null) return cssError;
                    continue;
                }

                var urlError = CheckUrls(value);
                if (urlError is not null) return urlError;
            } while (reader.MoveToNextAttribute());
        }
        finally
        {
            reader.MoveToElement();
        }
        return null;
    }

    private static string? CheckCss(string css)
    {
        var compact = Compact(css);
        if (compact.Contains("@import")) return "The SVG styles contain @import, which is not allowed.";
        if (compact.Contains("javascript:") || compact.Contains("vbscript:") || compact.Contains("expression(")
            || compact.Contains("-moz-binding") || compact.Contains("behavior:") || compact.Contains("data:text/html")
            || compact.Contains("data:image/svg"))
            return "The SVG styles contain forbidden code.";
        // экранирование в CSS (\6a…) могло бы спрятать запрещённые слова: такие стили не принимаем
        if (css.Contains('\\')) return "The SVG styles contain escape sequences (\\), which are not allowed.";
        return CheckUrls(css);
    }

    /// <summary>url(…) только на #id внутри файла или встроенные данные data:image|font</summary>
    private static string? CheckUrls(string value)
    {
        if (value.IndexOf("url(", StringComparison.OrdinalIgnoreCase) < 0) return null;
        foreach (Match m in CssUrlRe.Matches(value))
        {
            var target = m.Groups[2].Value.Trim().ToLowerInvariant();
            var ok = target.StartsWith('#')
                  || target.StartsWith("data:image/png") || target.StartsWith("data:image/jpeg")
                  || target.StartsWith("data:image/jpg") || target.StartsWith("data:image/gif")
                  || target.StartsWith("data:image/webp")
                  || target.StartsWith("data:font/") || target.StartsWith("data:application/font")
                  || target.StartsWith("data:application/x-font");
            if (!ok) return $"The SVG refers to an external address url({Clip(target)}). Only #id inside the file is allowed.";
        }
        return null;
    }

    /// <summary>Без пробелов и управляющих символов, маленькими буквами: «java script:» не пройдёт</summary>
    private static string Compact(string value)
    {
        var sb = new StringBuilder(value.Length);
        foreach (var ch in value)
        {
            if (char.IsWhiteSpace(ch) || char.IsControl(ch)) continue;
            sb.Append(char.ToLowerInvariant(ch));
        }
        return sb.ToString();
    }

    private static string Clip(string s) => s.Length > 60 ? s[..60] + "…" : s;
}
