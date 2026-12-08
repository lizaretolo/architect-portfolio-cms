import { startTransition, useCallback, useEffect, useState } from "react";
import type { AdminDocument } from "../admin/types";
import { getSite } from "../api/portfolio";

/**
 * Сайт загружается один раз и лежит в общем кэше: переход на страницу проекта и обратно
 * не показывает пустой экран и не ждёт сервер. Если данным больше 30 секунд, они тихо обновляются.
 */
const FRESH_MS = 30_000;
/** Сервер не ответил: через столько запрос повторяется сам, пока данные не придут */
export const AUTO_RETRY_MS = 5_000;

let cached: AdminDocument | null = null;
let cachedAt = 0;

/** Документ из кэша (если он уже загружен). Нужен для подгрузки страницы проекта по наведению */
export function getCachedSite(): AdminDocument | null {
  return cached;
}

let pending: Promise<void> | null = null;

/**
 * Админка сохранила изменения: общий кэш сайта сбрасывается и сразу загружается заново с сервера,
 * чтобы «View site» показал уже новый сайт, а не прежний из кэша.
 */
export function refreshSite(): Promise<void> {
  cached = null;
  cachedAt = 0;
  const p: Promise<void> = getSite()
    .then((d) => {
      cached = d;
      cachedAt = Date.now();
    })
    .catch(() => {
      // не вышло: публичная страница загрузит сайт сама
      cached = null;
    })
    .finally(() => {
      if (pending === p) pending = null;
    });
  pending = p;
  return p;
}

/** Ждёт, пока идущее обновление кэша закончится (если оно идёт) */
export function siteReady(): Promise<void> {
  return pending ?? Promise.resolve();
}

export function useSiteDocument() {
  const [doc, setDoc] = useState<AdminDocument | null>(cached);
  const [error, setError] = useState<Error | null>(null);
  // Номер попытки: кнопка «Попробовать снова» на странице ошибки и возврат сети запускают загрузку заново
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (attempt === 0 && cached && Date.now() - cachedAt < FRESH_MS) return;
    const controller = new AbortController();

    getSite(controller.signal)
      .then((d) => {
        cached = d;
        cachedAt = Date.now();
        // Построение всей страницы — несколько десятков миллисекунд работы. В переходе (startTransition) React
        // строит её частями и между частями отдаёт кадры браузеру: анимация листа загрузки не замирает
        startTransition(() => {
          setDoc(d);
          setError(null);
          setRetrying(false);
        });
      })
      .catch((e) => {
        if (e.name === "AbortError") return;
        setError(e);
        setRetrying(false);
      });

    return () => controller.abort();
  }, [attempt]);

  // Кнопка «Попробовать снова»: на кнопке видно «Соединение…»
  const retry = useCallback(() => {
    setRetrying(true);
    setAttempt((a) => a + 1);
  }, []);

  // Тихий повтор (по таймеру и при возврате сети): кнопка не мигает
  const retrySilently = useCallback(() => setAttempt((a) => a + 1), []);

  // Сеть вернулась, а данных нет: пробуем сразу
  useEffect(() => {
    if (!error) return;
    window.addEventListener("online", retrySilently);
    return () => window.removeEventListener("online", retrySilently);
  }, [error, retrySilently]);

  // Пока данных нет, запрос повторяется каждые AUTO_RETRY_MS. В скрытой вкладке ждём, пока её откроют
  useEffect(() => {
    if (!error || retrying) return;
    let onVisible: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      if (!document.hidden) return retrySilently();
      onVisible = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", onVisible!);
        retrySilently();
      };
      document.addEventListener("visibilitychange", onVisible);
    }, AUTO_RETRY_MS);
    return () => {
      window.clearTimeout(timer);
      if (onVisible) document.removeEventListener("visibilitychange", onVisible);
    };
    // Таймер ставится заново после каждой неудачи (новый объект error), а не на каждую попытку:
    // медленный сервер успевает ответить, запрос не обрывается следующим повтором
  }, [error, retrying, retrySilently]);

  return { doc, error, retry, retrying };
}
