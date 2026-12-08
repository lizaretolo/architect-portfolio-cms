/**
 * Непримененные изменения в открытых окнах редактирования админки (Modal с проп changes).
 * Окно отмечается здесь, пока его форма отличается от той, что была при открытии.
 * Используется: предупреждение при уходе со страницы (beforeunload в AdminProvider), «назад»/«вперёд»
 * в браузере (перехват popstate ниже), закрытие окна крестиком/Esc/Cancel и кнопки AdminBar.
 */

const dirty = new Set<symbol>();

export const UNAPPLIED_LEAVE = "You have changes in an open window that are not applied yet. Leave without applying them?";
export const UNAPPLIED_CLOSE = "Close the window without applying your changes?";

export function setUnapplied(id: symbol, on: boolean) {
  if (on) dirty.add(id);
  else dirty.delete(id);
}

export function hasUnapplied() {
  return dirty.size > 0;
}

/** true — можно продолжать (изменений нет или пользователь согласился их потерять) */
export function confirmUnapplied(message = UNAPPLIED_LEAVE) {
  return !hasUnapplied() || window.confirm(message);
}

/* ---------- «Назад» и «вперёд» в браузере внутри одного приложения (react-router без перезагрузки) ---------- */

let lastPath = typeof window !== "undefined" ? window.location.pathname : "/";
let lastIdx: number | null = null;
let restoring = false;

/** Номер записи истории, который ставит react-router (history.state.idx) */
function idxOf(state: unknown): number | null {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" ? idx : null;
}

/** Вызывать после каждой смены адреса (AdminProvider): запоминаем, где мы сейчас */
export function noteLocation() {
  lastPath = window.location.pathname;
  lastIdx = idxOf(window.history.state);
}

function onPop(e: PopStateEvent) {
  // Возврат на прежнюю запись после отказа: никто, кроме нас, его видеть не должен
  if (restoring) {
    restoring = false;
    e.stopImmediatePropagation();
    return;
  }
  const path = window.location.pathname;
  const idx = idxOf(e.state);
  // Меняется только якорь или служебная запись окна картинок — страница та же
  if (path !== lastPath && hasUnapplied() && !window.confirm(UNAPPLIED_LEAVE)) {
    e.stopImmediatePropagation();
    // Браузер уже перешёл: возвращаемся на запись, где были («назад» → вперёд на столько же, и наоборот)
    const delta = idx !== null && lastIdx !== null ? lastIdx - idx : 1;
    if (delta !== 0) {
      restoring = true;
      window.history.go(delta);
    }
    return;
  }
  lastPath = path;
  lastIdx = idx;
}

/**
 * Вызывается один раз при старте, ДО initPopTransitions и создания роутера: слушатель должен сработать первым,
 * чтобы при отказе ни анимации переходов, ни роутер не узнали о «назад»
 */
export function initLeaveGuard() {
  if (typeof window === "undefined") return;
  noteLocation();
  window.addEventListener("popstate", onPop, true);
}
