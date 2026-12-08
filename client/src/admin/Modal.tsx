import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { setUnapplied } from "../utils/leaveGuard";

// Стек окон: Escape закрывает только самое верхнее
const stack: symbol[] = [];

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Дополнительный CSS-класс окна (например, для особой ширины) */
  className?: string;
  /**
   * Состояние формы окна. Если оно отличается от того, что было при открытии (сравнение через JSON),
   * у окна есть непримененные изменения: тогда уход со страницы, «назад» в браузере и закрытие окна
   * (через AdminProvider) спрашивают подтверждение. Не передан — окно ничего не редактирует.
   */
  changes?: unknown;
}

const SCROLLABLE = /(auto|scroll|overlay)/;

/** Может ли что-то от target до root (включительно) прокрутиться в эту сторону */
function canScroll(target: EventTarget | null, root: HTMLElement, dx: number, dy: number) {
  let el = target instanceof Element ? target : null;
  while (el) {
    if (el instanceof HTMLElement) {
      const style = getComputedStyle(el);
      if (dy !== 0 && SCROLLABLE.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      }
      if (dx !== 0 && SCROLLABLE.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        // при письме справа налево scrollLeft отрицательный: берём модуль
        const left = Math.abs(el.scrollLeft);
        if (dx < 0 ? left > 0 : left + el.clientWidth < el.scrollWidth - 1) return true;
      }
    }
    if (el === root) break;
    el = el.parentElement;
  }
  return false;
}

/**
 * Прокрутка над окном не уходит на страницу под ним: колесо и палец над окном крутят только то,
 * что внутри окна может прокрутиться (тело окна, списки, поля текста). Над затемнением вокруг окна
 * страница крутится как обычно. CSS overscroll-behavior: contain (admin.css) — для перехода через край
 * у самих прокручиваемых частей, этот обработчик — для мест, которые не прокручиваются (шапка, кнопки, окно без прокрутки)
 */
function useContainScroll(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // масштаб страницы
      let dx = e.deltaX;
      let dy = e.deltaY;
      // Shift + колесо в Windows: прокрутка вбок
      if (e.shiftKey && dx === 0) {
        dx = dy;
        dy = 0;
      }
      if (!canScroll(e.target, root, dx, dy)) e.preventDefault();
    };

    let lastX = 0;
    let lastY = 0;
    const onTouchStart = (e: TouchEvent) => {
      lastX = e.touches[0]?.clientX ?? 0;
      lastY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !e.cancelable) return;
      const t = e.touches[0];
      // палец вверх = прокрутка вниз
      const dx = lastX - t.clientX;
      const dy = lastY - t.clientY;
      lastX = t.clientX;
      lastY = t.clientY;
      const main = Math.abs(dy) >= Math.abs(dx);
      if (!canScroll(e.target, root, main ? 0 : dx, main ? dy : 0)) e.preventDefault();
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
    };
  }, [ref]);
}

export function Modal({ title, onClose, children, footer, wide, className, changes }: ModalProps) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const modalRef = useRef<HTMLDivElement>(null);
  const idRef = useRef<symbol>(Symbol("modal-changes"));

  // Непримененные изменения: сравниваем с состоянием формы при открытии
  const tracked = changes !== undefined;
  const snapshot = useMemo(() => (tracked ? JSON.stringify(changes) : ""), [tracked, changes]);
  const baseRef = useRef<string | null>(null);
  if (baseRef.current === null) baseRef.current = snapshot;
  const unapplied = tracked && snapshot !== baseRef.current;

  useEffect(() => {
    const id = idRef.current;
    setUnapplied(id, unapplied);
    return () => setUnapplied(id, false);
  }, [unapplied]);

  useContainScroll(modalRef);

  useEffect(() => {
    const id = Symbol("modal");
    stack.push(id);
    document.body.classList.add("adm-modal-open");

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && stack[stack.length - 1] === id) {
        e.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      const i = stack.indexOf(id);
      if (i >= 0) stack.splice(i, 1);
      if (stack.length === 0) document.body.classList.remove("adm-modal-open");
    };
  }, []);

  return createPortal(
    <div className="adm-backdrop">
      <div
        ref={modalRef}
        className={`adm-modal ${wide ? "adm-modal--wide" : ""} ${className ?? ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="adm-modal-head">
          <h2>{title}</h2>
          <button type="button" className="adm-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="adm-modal-body">{children}</div>
        {footer && <footer className="adm-modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
}
