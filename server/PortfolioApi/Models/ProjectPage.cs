using System.Text.Json;
using System.Text.Json.Serialization;

namespace PortfolioApi.Models;

// Страница проекта (ProjectDoc.Page). Повторяет формат фронтенда: src/projectPage/types.ts.
//
// Правила, чтобы старые версии из истории открывались без ошибок:
//  - у любого поля есть значение по умолчанию;
//  - id раскладок, анимаций, узоров и т. п. это строки: неизвестный id не ломает страницу,
//    сервер проверяет только их вид (буквы, цифры, - и _), а не список допустимых значений.
// Поля, которых нет в этих классах, сервер при сохранении отбрасывает.

/// <summary>Тексты картинки на одном языке</summary>
public class SlideImageTextDoc
{
    public string Title { get; set; } = "";
    public string Caption { get; set; } = "";
    public string Alt { get; set; } = "";
}

/// <summary>Окно просмотра (лайтбокс) для картинки</summary>
public class ImageViewerDoc
{
    public bool On { get; set; } = true;
    /// <summary>Группа лайтбокса. Пусто: группа по слайду</summary>
    public string Group { get; set; } = "";
}

/// <summary>Картинка слайда: обычная картинка + лупа, лайтбокс, автор и подписи</summary>
public class SlideImageDoc : ImageDoc
{
    /// <summary>Размеры оригинала (чтобы страница не прыгала при загрузке)</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public double? W { get; set; }

    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public double? H { get; set; }

    public bool Lens { get; set; }
    public double LensStrength { get; set; } = 2.5;
    public ImageViewerDoc Viewer { get; set; } = new();
    /// <summary>null: автор по умолчанию со страницы проекта (Page.DefaultCredit)</summary>
    public string? Credit { get; set; }
    public Dictionary<string, SlideImageTextDoc> Texts { get; set; } = new();
}

public class BlockTextDoc
{
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
}

/// <summary>Текстовый блок слайда. Role: heading | text | column | fact | quote</summary>
public class TextBlockDoc
{
    public string Id { get; set; } = "";
    public string Role { get; set; } = "text";
    public Dictionary<string, BlockTextDoc> Texts { get; set; } = new();
}

/// <summary>Пункт меню в шапке страницы проекта, ведущий к слайду</summary>
public class SlideMenuDoc
{
    public bool Enabled { get; set; }
    public Dictionary<string, string> Label { get; set; } = new();
}

public class GradientStopDoc
{
    public string Color { get; set; } = "";
    public double Pos { get; set; }
}

/// <summary>
/// Фон страницы или слайда. Type: none | color | gradient | pattern | image.
/// В JSON попадают только поля, нужные выбранному типу (остальные null и не пишутся).
/// </summary>
public class BackgroundDoc
{
    public string Type { get; set; } = "none";

    // color, pattern
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? Color { get; set; }

    // gradient
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public double? Angle { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public List<GradientStopDoc>? Stops { get; set; }

    // pattern
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? Id { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? Bg { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public double? Scale { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public double? Opacity { get; set; }

    // image
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public ImageDoc? Image { get; set; }
    /// <summary>cover | contain | tile</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? Fit { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? Overlay { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public double? OverlayOpacity { get; set; }
}

/// <summary>Разделитель у края слайда. Side: top | bottom | left | right</summary>
public class DividerDoc
{
    public string Style { get; set; } = "line";
    public string Side { get; set; } = "bottom";
    public string Color { get; set; } = "#000000";
    public double Width { get; set; } = 1;
}

/// <summary>Декоративный рисунок слайда (png / jpeg / webp / svg)</summary>
public class DecorDoc
{
    public ImageDoc? Image { get; set; }
    public double Size { get; set; } = 30;
    public double Rotate { get; set; }
    public double Opacity { get; set; } = 1;
    /// <summary>above | below</summary>
    public string Layer { get; set; } = "below";
    public double X { get; set; } = 50;
    public double Y { get; set; } = 50;
}

public class SlideShowDoc
{
    public bool Titles { get; set; }
    public bool Captions { get; set; }
}

public class SlideDoc
{
    public string Id { get; set; } = "";
    /// <summary>id раскладки из реестра фронтенда (src/projectPage/layouts/registry.tsx)</summary>
    public string Layout { get; set; } = "text";
    /// <summary>Настройки раскладки: значения только строки, числа или true/false</summary>
    public Dictionary<string, JsonElement> Options { get; set; } = new();
    public SlideShowDoc Show { get; set; } = new();
    public List<SlideImageDoc> Images { get; set; } = new();
    public List<TextBlockDoc> Blocks { get; set; } = new();

    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public SlideMenuDoc? Menu { get; set; }

    /// <summary>none | viewer | lens | both</summary>
    public string Magnify { get; set; } = "none";
    /// <summary>close | fullscreen</summary>
    public string LensSecondClick { get; set; } = "fullscreen";
    public BackgroundDoc? Background { get; set; }
    public List<DividerDoc> Dividers { get; set; } = new();
    public DecorDoc? Decor { get; set; }
    /// <summary>id анимации появления</summary>
    public string Anim { get; set; } = "none";
}

public class PageViewerDoc
{
    public bool ScrollToSlide { get; set; } = true;
}

/// <summary>Вид блока «предыдущий / следующий проект» внизу страницы проекта</summary>
public class SwitcherDoc
{
    /// <summary>null: прозрачный, как обычно</summary>
    public BackgroundDoc? Background { get; set; }
    /// <summary>Цвет текста, стрелок и линий. Пусто: по тону фона</summary>
    public string Color { get; set; } = "";
}

public class ProjectPageDoc
{
    /// <summary>Версия формата страницы</summary>
    public int V { get; set; } = 1;
    /// <summary>На каких языках есть страница. Пусто: языки карточки проекта</summary>
    public List<string> Languages { get; set; } = new();
    /// <summary>Автор картинок по умолчанию</summary>
    public string DefaultCredit { get; set; } = "";
    public BackgroundDoc? Background { get; set; }
    public PageViewerDoc Viewer { get; set; } = new();

    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public SwitcherDoc? Switcher { get; set; }

    public List<SlideDoc> Slides { get; set; } = new();
}
