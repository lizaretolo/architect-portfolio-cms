import { useMemo } from "react";
import type { Language } from "../data/translations";
import { buildPortfolio } from "../site/buildPortfolio";
import { useSiteDocument } from "./useSiteDocument";

/**
 * Сайт загружается один раз, потом язык переключается мгновенно, без новых запросов.
 */
export function usePortfolio(lang: Language) {
  const { doc, error, retry, retrying } = useSiteDocument();
  const data = useMemo(() => (doc ? buildPortfolio(doc, lang) : null), [doc, lang]);

  return { data, doc, error, retry, retrying, loading: data === null && error === null };
}
