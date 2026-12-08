import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Language } from "../data/translations";
import { setPopGuard } from "../utils/navigation";
import { PageGallery, type ViewerItem, type ViewerLabels } from "./PageGallery";
import { getLayout } from "./layouts/registry";
import type { ImageView, ProjectPageView } from "./types";

const LABELS: Record<Language, ViewerLabels> = {
  pl: {
    close: "Zamknij",
    prev: "Poprzednie zdjęcie",
    next: "Następne zdjęcie",
    dialog: "Podgląd zdjęć",
    lens: "Kliknij zdjęcie, aby włączyć lupę. Kółko myszy zmienia powiększenie",
  },
  en: {
    close: "Close",
    prev: "Previous image",
    next: "Next image",
    dialog: "Image viewer",
    lens: "Click the image to turn on the magnifier. The mouse wheel changes the zoom",
  },
  uk: {
    close: "Закрити",
    prev: "Попереднє фото",
    next: "Наступне фото",
    dialog: "Перегляд фото",
    lens: "Натисніть на фото, щоб увімкнути лупу. Коліщатко миші змінює збільшення",
  },
};

interface Found {
  img: ImageView;
  slideId: string;
}

const toItem = (img: ImageView, slideId: string): ViewerItem => ({
  id: img.id,
  src: img.src,
  alt: img.alt,
  title: img.title,
  caption: img.caption,
  credit: img.credit,
  w: img.w,
  h: img.h,
  slideId,
  lens: img.lens,
});

/**
 * Увеличение картинок страницы проекта. Клик (касание, Enter) по картинке открывает окно-карусель (PageGallery)
 * с картинками её группы. Лупа работает только внутри окна: второй клик по центральной картинке.
 * События ловятся на всей странице (картинки помечены data-атрибутами в Figure), раскладкам ничего знать не нужно.
 */
export function useZoom(pageRef: RefObject<HTMLElement | null>, view: ProjectPageView | null, lang: Language): ReactNode {
  const [open, setOpen] = useState<{ items: ViewerItem[]; start: number; fromSlide: string; origin: HTMLElement | null } | null>(null);
  const closeRef = useRef<(() => void) | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  // Картинки каждой группы окна в порядке страницы. Только те, что раскладка показывает
  const { byId, groups } = useMemo(() => {
    const byId = new Map<string, Found>();
    const groups = new Map<string, ViewerItem[]>();
    for (const s of view?.slides ?? []) {
      const def = getLayout(s.layout);
      // Картинки «до / после» не открываются в окне и не попадают в его группы
      if (def.noZoom) continue;
      const max = def.images.max;
      for (const img of s.images.slice(0, max)) {
        byId.set(img.id, { img, slideId: s.id });
        if (!img.viewer) continue;
        const list = groups.get(img.group) ?? [];
        list.push(toItem(img, s.id));
        groups.set(img.group, list);
      }
    }
    return { byId, groups };
  }, [view]);

  const openViewer = useCallback(
    (f: Found, origin: HTMLElement | null) => {
      if (openRef.current) return;
      // Картинка только с лупой (не в окне просмотра) открывается одна
      const list = f.img.viewer ? (groups.get(f.img.group) ?? [toItem(f.img, f.slideId)]) : [toItem(f.img, f.slideId)];
      // У старых картинок размеры могут быть не записаны: берём их у уже загруженной картинки на странице
      const items = list.map((it) => {
        if (it.w && it.h) return it;
        const el = pageRef.current?.querySelector<HTMLImageElement>(`[data-img-id="${CSS.escape(it.id)}"] img`);
        return el?.naturalWidth ? { ...it, w: el.naturalWidth, h: el.naturalHeight } : it;
      });
      const start = Math.max(0, items.findIndex((i) => i.id === f.img.id));
      // Запись в истории: «назад» (особенно на телефоне) закрывает окно, а не уходит со страницы.
      // Текущая запись запоминает прокрутку, чтобы «назад» не сдвинуло страницу
      window.history.replaceState({ ...(window.history.state ?? {}), y: window.scrollY }, "");
      window.history.pushState({ ...(window.history.state ?? {}), ppViewer: true }, "");
      setOpen({ items, start, fromSlide: f.slideId, origin });
    },
    [groups, pageRef],
  );

  // «Назад» при открытом окне закрывает его; устаревшие записи окна («вперёд» после закрытия) пропускаем
  useEffect(() => {
    setPopGuard((e) => {
      if (closeRef.current) {
        closeRef.current();
        return true;
      }
      return !!(e.state as { ppViewer?: boolean } | null)?.ppViewer;
    });
    return () => setPopGuard(null);
  }, []);

  const onClose = useCallback(
    (index: number) => {
      const cur = openRef.current;
      setOpen(null);
      const last = cur?.items[index];
      if (!view?.scrollToSlide || !last || last.slideId === cur?.fromSlide) return;
      // Листали картинки других слайдов: страница переходит к слайду последней картинки
      document.getElementById(last.slideId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [view?.scrollToSlide],
  );

  const registerClose = useCallback((fn: (() => void) | null) => {
    closeRef.current = fn;
  }, []);

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;

    const findFor = (media: HTMLElement): Found | null => {
      const id = media.dataset.imgId;
      return id ? (byId.get(id) ?? null) : null;
    };

    const onClick = (e: MouseEvent) => {
      const media = (e.target as Element | null)?.closest?.<HTMLElement>(".pp-zoomable");
      if (!media || !page.contains(media)) return;
      const found = findFor(media);
      if (found) openViewer(found, media);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const media = (e.target as Element | null)?.closest?.<HTMLElement>(".pp-zoomable");
      if (!media || !page.contains(media)) return;
      const found = findFor(media);
      if (!found) return;
      e.preventDefault();
      openViewer(found, media);
    };

    page.addEventListener("click", onClick);
    page.addEventListener("keydown", onKey);
    return () => {
      page.removeEventListener("click", onClick);
      page.removeEventListener("keydown", onKey);
    };
  }, [pageRef, byId, openViewer]);

  if (!open || !view) return null;
  return (
    <PageGallery
      items={open.items}
      start={open.start}
      title={view.title}
      labels={LABELS[lang]}
      onClose={onClose}
      registerClose={registerClose}
      origin={open.origin}
    />
  );
}
