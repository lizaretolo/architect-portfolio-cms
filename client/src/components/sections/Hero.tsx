import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Arrow } from "../ui/Arrow";
import { HeroIcon } from "../ui/HeroIcon";
import { SiteLink } from "../ui/SiteLink";
import type { Hero as HeroData } from "../../api/portfolio";
import type { Language } from "../../data/translations";
import { HERO_VIEW_PROJECT, TEMP_HERO_SLIDES } from "../../data/heroSlides";
import { useAdminSlots } from "../../admin/slots";
import { withCurrentYear } from "../../utils/year";
import { assetUrl } from "../../utils/assets";
import { imgProps, preloadImage, SIZES } from "../../utils/images";

/** Сколько слайд показывается до автоматического переключения */
const SLIDE_MS = 17000;
/** Минимальный сдвиг пальца для листания */
const SWIPE_PX = 50;
// Пока прошлая картинка не растворилась (как --hero-fade-ms в CSS), листать нельзя: быстрые клики не копят слои
const FADE_LOCK_MS = 520;

/**
 * Стопка слоёв для плавной смены. Каждая смена слайда добавляет НОВЫЙ слой, существующие слои не меняются,
 * поэтому анимацию нельзя оборвать на полпути, даже если листать очень быстро.
 * settle(key): слой key полностью проявился, всё под ним убирается.
 * drop(key): слой key доиграл анимацию ухода, он убирается.
 */
function useLayerStack(index: number) {
  const [layers, setLayers] = useState<{ key: number; slide: number }[]>([{ key: 0, slide: index }]);
  const nextKey = useRef(1);
  const lastIndex = useRef(index);

  useEffect(() => {
    if (lastIndex.current === index) return;
    lastIndex.current = index;
    // Больше 6 слоёв сразу не держим (возможно только при бешеном кликанье)
    setLayers((prev) => [...prev.slice(-5), { key: nextKey.current++, slide: index }]);
  }, [index]);

  const settle = useCallback((key: number) => {
    setLayers((prev) => {
      const i = prev.findIndex((l) => l.key === key);
      return i > 0 ? prev.slice(i) : prev;
    });
  }, []);

  const drop = useCallback((key: number) => {
    setLayers((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }, []);

  return { layers, settle, drop };
}

/**
 * Слайд главного экрана, который был виден, когда посетитель ушёл с главной (например, на страницу проекта).
 * При возвращении главный экран открывается на нём же, а не на первом слайде. Живёт до перезагрузки страницы.
 */
let lastHeroIndex = 0;

export function Hero({ hero, lang }: { hero: HeroData; lang: Language }) {
  const slots = useAdminSlots();

  // Слайды из админки. В старых версиях сайта их нет: тогда остаются слайды по умолчанию на основе главной картинки
  const slides = useMemo(() => {
    if (hero.slides && hero.slides.length > 0) {
      return hero.slides.map((s) => ({
        id: s.id,
        // Кнопка «Zobacz projekt» есть, только если админ выбрал слайду проект со страницей.
        // В админке она ведёт на страницу проекта внутри /admin (resolveHero даёт такой адрес), черновик остаётся
        projectHref: s.projectHref || undefined,
        imageUrl: s.imageUrl || hero.imageUrl,
        imagePosition: s.imageUrl ? s.imagePosition : hero.imagePosition,
        content: { tag: s.tag, project: s.project, title: s.title, desc: s.desc, features: s.features },
      }));
    }

    return TEMP_HERO_SLIDES.map((s) => ({
      id: s.id,
      projectHref: s.projectHref || undefined,
      imageUrl: s.imageUrl ?? hero.imageUrl,
      imagePosition: s.imagePosition ?? hero.imagePosition,
      content: s.text[lang] ?? s.text.pl,
    }));
  }, [hero.slides, hero.imageUrl, hero.imagePosition, lang, slots]);
  const count = slides.length;

  const [index, setIndex] = useState(() => (lastHeroIndex < count ? lastHeroIndex : 0));
  // Отдельные стопки: картинки (новая проявляется поверх старой) и тексты (старый мягко уходит, новый приходит)
  const images = useLayerStack(index);
  const copies = useLayerStack(index);
  // 1 — листаем вперёд, -1 — назад (линия рисуется с другой стороны)
  const [dir, setDir] = useState<1 | -1>(1);

  const indexRef = useRef(index);
  useEffect(() => {
    lastHeroIndex = index;
  }, [index]);
  const touchX = useRef<number | null>(null);
  // Сколько миллисекунд осталось до автоматической смены (нужно, чтобы продолжить после паузы)
  const remainingRef = useRef(SLIDE_MS);

  const lockUntil = useRef(0);

  const go = useCallback((next: number, d: 1 | -1) => {
    if (next === indexRef.current) return;
    // Смена идёт, прошлая картинка ещё видна: новый переход не запускаем
    const now = performance.now();
    if (now < lockUntil.current) return;
    lockUntil.current = now + FADE_LOCK_MS;
    indexRef.current = next;
    setDir(d);
    setIndex(next);
  }, []);

  const step = useCallback(
    (d: 1 | -1) => go((indexRef.current + d + count) % count, d),
    [go, count]
  );

  // Страница скрыта (другая вкладка, свёрнутое окно): автопереключение и все анимации ставятся на паузу
  const [pageHidden, setPageHidden] = useState(false);
  useEffect(() => {
    const onChange = () => setPageHidden(document.hidden);
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  // Скрытая вкладка: CSS-анимации нельзя поставить на паузу классом. Стили пересчитываются только когда браузер
  // рисует кадр, а у скрытой вкладки кадров нет. Пауза применяется уже после возвращения, и анимация «перематывается»
  // на всё время отсутствия. Поэтому в момент скрытия ставим на паузу сами анимации и запоминаем их время,
  // а при возвращении запускаем с того же места
  useEffect(() => {
    const root = sectionRef.current;
    if (!root || typeof root.getAnimations !== "function") return;
    let paused: Animation[] = [];

    const onChange = () => {
      if (document.hidden) {
        paused = root.getAnimations({ subtree: true }).filter((a) => a.playState === "running");
        for (const a of paused) {
          const t = a.currentTime;
          a.pause();
          // Присвоение времени сразу завершает паузу: точка остановки фиксируется сейчас, а не на следующем кадре
          a.currentTime = t;
        }
      } else {
        for (const a of paused) a.play();
        paused = [];
      }
    };

    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  // При смене слайда отсчёт всегда идёт заново с полного времени.
  // Этот эффект стоит ПЕРЕД автопереключением, чтобы выполниться раньше него
  useEffect(() => {
    remainingRef.current = SLIDE_MS;
  }, [index]);

  // Автопереключение. Таймер начинается заново при любой смене слайда, в том числе ручной.
  // Когда вкладка скрыта, он останавливается и после возвращения доотсчитывает оставшееся время,
  // поэтому слайды не листаются в фоне и не «догоняют» все пропущенные смены разом
  useEffect(() => {
    if (count < 2 || pageHidden) return;
    let remaining = remainingRef.current;
    const startedAt = Date.now();
    const id = window.setTimeout(() => {
      remainingRef.current = SLIDE_MS;
      step(1);
    }, remaining);
    return () => {
      window.clearTimeout(id);
      // Если эффект остановили паузой, запоминаем, сколько времени ещё оставалось
      remainingRef.current = Math.max(0, remaining - (Date.now() - startedAt));
    };
  }, [index, count, step, pageHidden]);

  // Стрелки ← → на клавиатуре листают слайды, пока главный экран виден (хотя бы наполовину).
  // Не мешаем вводу текста и открытым окнам: админке, карусели проекта, меню-бургеру
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useRef(true);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry.intersectionRatio >= 0.5;
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (count < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!inView.current || document.hidden) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector("[aria-modal='true'], .contact-drawer.is-open")) return;
      e.preventDefault();
      step(e.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, step]);

  // Следующую картинку подгружаем заранее, чтобы переход был плавным
  useEffect(() => {
    if (count < 2) return;
    const next = slides[(index + 1) % count];
    // та же копия, которую выберет <img> ниже (одинаковые srcset и sizes)
    preloadImage(assetUrl(next.imageUrl), SIZES.cover);
  }, [index, count, slides]);

  const active = Math.min(index, count - 1);

  // Содержимое текстового блока одного слайда. Используется и для видимого слоя, и для скрытых «меток размера»
  const renderCopy = (c: (typeof slides)[number]["content"]) => (
    <>
      <p className="hero-slide-tag hero-reveal" style={{ "--i": 0 } as CSSProperties}>
        {c.tag}
      </p>
      <p className="hero-slide-title hero-reveal" style={{ "--i": 1 } as CSSProperties}>
        {c.title}
      </p>
      <span className="hero-line hero-reveal hero-reveal--line" style={{ "--i": 2 } as CSSProperties} aria-hidden="true" />
      <p className="hero-slide-desc hero-reveal" style={{ "--i": 3 } as CSSProperties}>
        {c.desc}
      </p>
      <ul className="hero-features">
        {c.features.map((f, i) => (
          <li key={i} className="hero-feature hero-reveal" style={{ "--i": 4 + i } as CSSProperties}>
            <span className="hero-feature-icon">
              <HeroIcon name={f.icon} />
            </span>
            <strong>{f.title}</strong>
            <span>{f.text}</span>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <section
      ref={sectionRef}
      className={`hero ${slots ? "is-admin" : ""} ${pageHidden ? "is-paused" : ""}`}
      id="top"
      data-dir={dir === 1 ? "next" : "prev"}
      onContextMenu={(e) => e.preventDefault()}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null || count < 2) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) >= SWIPE_PX) step(dx < 0 ? 1 : -1);
      }}
    >
      <figure className="hero-image">
        {images.layers.map((layer, i) => {
          const slide = slides[Math.min(layer.slide, count - 1)];
          const isTop = i === images.layers.length - 1;
          return (
            <div
              key={layer.key}
              className={`hero-slide ${layer.key === 0 ? "is-first" : ""} ${isTop ? "" : "is-leaving"}`}
              aria-hidden={!isTop}
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) images.settle(layer.key);
              }}
            >
              <img
                {...imgProps(assetUrl(slide.imageUrl), SIZES.cover)}
                alt={isTop ? hero.imageAlt : ""}
                draggable={false}
                fetchPriority={layer.key === 0 ? "high" : "auto"}
                style={slide.imagePosition ? { objectPosition: slide.imagePosition } : undefined}
              />
              {/* Название проекта и кнопка лежат прямо в слое картинки: уходят вместе с ней, как будто нарисованы на ней.
                  А появляются по очереди после всего текста слева (название, затем кнопка) */}
              {slide.content.project && (
                <div className="hero-slide-meta">
                  <p className="hero-project-text hero-reveal" style={{ "--i": 7 } as CSSProperties}>
                    {slide.content.project}
                  </p>
                  {slide.projectHref && (
                    <SiteLink className="hero-project-link" href={slide.projectHref} tabIndex={isTop ? 0 : -1}>
                      <span>{HERO_VIEW_PROJECT[lang] ?? HERO_VIEW_PROJECT.pl}</span>
                      <span className="hero-project-link-icon" aria-hidden="true">
                        <Arrow />
                      </span>
                    </SiteLink>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {hero.credit && <figcaption>{hero.credit}</figcaption>}
      </figure>

      <div className="hero-content">
        {/* Год подставляется сам: «Portfolio — 2025» всегда показывает текущий год */}
        <div className="hero-index">{withCurrentYear(hero.index)}</div>

        <div className="hero-copy">
          {/* Заголовок из админки остаётся для поисковиков и экранных дикторов */}
          <h1 className="hero-visually-hidden">
            {hero.titleStart} {hero.titleEm}
          </h1>

          {/* Невидимые копии всех слайдов задают высоту блока по самому высокому тексту, поэтому он не прыгает при смене */}
          {slides.map((sl) => (
            <div key={sl.id} className="hero-copy-sizer" aria-hidden="true">
              {renderCopy(sl.content)}
            </div>
          ))}

          {/* Новый текст приходит сверху стопки и появляется по порядку (--i), прежний мягко растворяется */}
          {copies.layers.map((layer, i) => {
            const out = i < copies.layers.length - 1;
            return (
              <div
                key={layer.key}
                className={`hero-slide-copy ${out ? "is-out" : ""}`}
                aria-hidden={out}
                onAnimationEnd={(e) => {
                  if (e.target === e.currentTarget && out) copies.drop(layer.key);
                }}
              >
                {renderCopy(slides[Math.min(layer.slide, count - 1)].content)}
              </div>
            );
          })}
        </div>
      </div>

      {count > 1 && (
        <div className="hero-controls">
          <button type="button" className="hero-arrow hero-arrow--prev" aria-label="Previous slide" onClick={() => step(-1)}>
            <Arrow />
          </button>
          <div className="hero-dots" role="tablist">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === active}
                aria-label={`Slide ${i + 1}`}
                className={`hero-dot ${i === active ? "is-active" : ""}`}
                onClick={() => go(i, i > indexRef.current ? 1 : -1)}
              />
            ))}
          </div>
          <button type="button" className="hero-arrow" aria-label="Next slide" onClick={() => step(1)}>
            <Arrow />
          </button>
        </div>
      )}

      {slots?.heroControls?.(hero)}
    </section>
  );
}
