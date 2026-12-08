import { useMemo, useState } from "react";
import type { Language } from "../../data/translations";
import type { Project } from "../../types/project";
import { projectPagePath } from "../../utils/projectPage";
import { SiteLink } from "../ui/SiteLink";
import { imgProps, SIZES } from "../../utils/images";
import { AUTO_RETRY_MS } from "../../hooks/useSiteDocument";
import { BrokenBuilding, Drawing404 } from "./Blueprint";
import { statusStrings, type StatusKind } from "./strings";
import "../../styles/status.css";

export type { StatusKind };

/** Ошибка загрузки данных: нет сети или сервер не ответил */
export function errorKind(): StatusKind {
  return typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "server";
}

interface Props {
  kind: StatusKind;
  lang: Language;
  /** Ошибка загрузки: кнопка «Попробовать снова» */
  onRetry?: () => void;
  retrying?: boolean;
  /** Куда ведёт «Главная» (в админке /admin) */
  homeHref?: string;
  /** 404: проекты со страницей, из них до трёх показываются карточками («полёт» в первый экран по клику) */
  projects?: Project[];
}

const SUGGESTIONS = 3;

/**
 * Страница ошибки в стиле чертежа: 404 (неизвестный адрес, проект не найден), нет сети, сервер не отвечает, сбой.
 * Шапку и подвал рисует сама страница вокруг (если данные сайта есть).
 */
export function StatusPage({ kind, lang, onRetry, retrying, homeHref = "/", projects }: Props) {
  const t = statusStrings[lang];
  const k = t[kind];
  const missing = kind === "notfound" || kind === "noproject";

  // Каждый раз с другого проекта, но без перемешивания при смене языка
  const [seed] = useState(() => Math.random());
  const picks = useMemo(() => {
    const list = (projects ?? []).filter((p) => projectPagePath(p));
    if (list.length <= SUGGESTIONS) return list;
    const start = Math.floor(seed * list.length);
    return Array.from({ length: SUGGESTIONS }, (_, i) => list[(start + i) % list.length]);
  }, [projects, seed]);

  return (
    <section className={`st-page st--${kind}`} aria-labelledby="st-title">
      <div className="st-art">{missing ? <Drawing404 /> : <BrokenBuilding />}</div>

      <div className="st-copy">
        <p className="eyebrow st-rise" style={{ ["--i" as string]: 0 }}>
          {k.code}
        </p>
        <h1 id="st-title" className="st-title st-rise" style={{ ["--i" as string]: 1 }}>
          {k.title}
        </h1>
        <p className="st-text st-rise" style={{ ["--i" as string]: 2 }}>
          {k.text}
        </p>
        <div className="st-actions st-rise" style={{ ["--i" as string]: 3 }}>
          {missing && (
            <SiteLink href={homeHref} className="st-btn st-btn--solid">
              {t.home}
            </SiteLink>
          )}
          {(kind === "offline" || kind === "server") && onRetry && (
            <button type="button" className="st-btn st-btn--solid" onClick={onRetry} disabled={retrying} aria-busy={retrying}>
              {retrying && <span className="st-spin" aria-hidden="true" />}
              {retrying ? t.retrying : t.retry}
            </button>
          )}
          {(kind === "offline" || kind === "server") && onRetry && (
            <p className="st-auto">
              <span className="st-auto-dot" aria-hidden="true" />
              {t.auto(AUTO_RETRY_MS / 1000)}
            </p>
          )}
          {kind === "crash" && (
            <>
              <button type="button" className="st-btn st-btn--solid" onClick={() => window.location.reload()}>
                {t.reload}
              </button>
              {/* Обычная ссылка: после сбоя переходы без перезагрузки могут не работать */}
              <a href="/" className="st-btn">
                {t.home}
              </a>
            </>
          )}
        </div>
      </div>

      {missing && picks.length > 0 && (
        <div className="st-suggest">
          <p className="eyebrow st-rise" style={{ ["--i" as string]: 4 }}>
            {t.suggest}
          </p>
          <div className="st-cards">
            {picks.map((p, i) => (
              <SiteLink
                key={p.id ?? p.number}
                href={projectPagePath(p)!}
                className="st-card st-rise"
                style={{ ["--i" as string]: 5 + i }}
                aria-label={p.title}
              >
                <span className="st-card-img">
                  <img
                    {...imgProps(p.image, SIZES.small)}
                    alt={p.alt}
                    loading="lazy"
                    style={p.imagePosition ? { objectPosition: p.imagePosition } : undefined}
                  />
                </span>
                <span className="st-card-title">{p.title}</span>
                <span className="st-card-meta">{[p.type, p.year].filter(Boolean).join(" · ")}</span>
              </SiteLink>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
