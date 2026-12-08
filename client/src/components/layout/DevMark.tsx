import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

/**
 * Подпись разработчика сайта в правом верхнем углу футера: «LK», при наведении или нажатии раскрывается в «Lizar K».
 * Не настраивается в админке. Стили в styles/signature.css.
 *
 * Как устроено, чтобы анимации не ломались при наложении:
 *  - раскрытие/закрытие — только CSS-переходы по классу is-open (всегда от текущего положения);
 *  - «сборка» L и K при раскрытии и отклик на нажатие — Web Animations с composite: "add": прибавляются к тому,
 *    что сейчас на экране, и всегда заканчиваются на нуле, поэтому их можно запускать поверх друг друга;
 *  - зона наведения (::before) с самого начала шириной с раскрытое слово: курсор не выпадает из неё,
 *    пока слово растёт или сжимается (раньше из-за этого подпись мигала). Закрытие с небольшой задержкой.
 * open = навели мышью ИЛИ закреплено нажатием (повторное нажатие снимает). На телефоне — только нажатие.
 */
const REST = "izar";
const ADD = { composite: "add" as CompositeOperation };
const SPRING = "cubic-bezier(.34,1.56,.64,1)";

export function DevMark() {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLButtonElement>(null);
  const leaveTimer = useRef(0);
  const open = hover || pinned;

  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(leaveTimer.current);
    setHover(true);
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => setHover(false), 140);
  };
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  // Каждый раз, когда слово раскрывается, L и K «собираются» из своих частей
  const wasOpen = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    if (open && !wasOpen.current && root && !reduced()) assemble(root);
    wasOpen.current = open;
  }, [open]);

  const onClick = () => {
    setPinned((p) => !p);
    const root = rootRef.current;
    if (root && !reduced()) wave(root);
  };

  return (
    <button
      ref={rootRef}
      type="button"
      className={`dev-mark${open ? " is-open" : ""}`}
      aria-label="Lizar K"
      aria-pressed={pinned}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onClick={onClick}
    >
      <span className="dm-word" aria-hidden="true">
        <span className="dm-ch dm-L">
          <span className="dm-size">L</span>
          <span className="dm-part dm-L-stem">L</span>
          <span className="dm-part dm-L-foot">L</span>
        </span>
        <span className="dm-slot">
          <span className="dm-rest">
            {REST.split("").map((ch, i) => (
              <span key={i} className="dm-ch dm-mask" style={{ "--i": i } as CSSProperties}>
                <span className="dm-new">{ch}</span>
              </span>
            ))}
            <span className="dm-line" />
          </span>
        </span>
        <span className="dm-ch dm-K">
          <span className="dm-size">K</span>
          <span className="dm-part dm-K-stem">K</span>
          <span className="dm-part dm-K-arms">K</span>
        </span>
      </span>
    </button>
  );
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const nudge = (el: Element | null, from: string, opts: KeyframeAnimationOptions) =>
  el?.animate([{ transform: from }, { transform: "none" }], { ...ADD, ...opts });

/** Сборка: у L стойка опускается сверху, а «нога» въезжает слева; у K стойка поднимается, а «плечи» доворачиваются в место */
function assemble(root: HTMLElement) {
  const q = (s: string) => root.querySelector(s);
  nudge(q(".dm-L-stem"), "translateY(-0.55em)", { duration: 620, easing: SPRING });
  nudge(q(".dm-L-foot"), "translateX(-0.6em)", { duration: 680, delay: 90, easing: SPRING });
  nudge(q(".dm-K-stem"), "translateY(0.55em)", { duration: 620, delay: 120, easing: SPRING });
  nudge(q(".dm-K-arms"), "rotate(-140deg) scale(0.4)", { duration: 820, delay: 180, easing: SPRING });
}

/**
 * Отклик на нажатие: по буквам слева направо пробегает волна (каждая подпрыгивает и чуть поворачивается),
 * «плечи» K в конце волны делают щелчок, линия под словом на миг вздрагивает.
 */
function wave(root: HTMLElement) {
  const letters = Array.from(root.querySelectorAll<HTMLElement>(".dm-L, .is-open .dm-mask, .dm-K"));
  letters.forEach((el, n) => {
    el.animate(
      [
        { transform: "none" },
        { transform: "translateY(-0.42em) rotate(-8deg)", offset: 0.35 },
        { transform: "translateY(0.06em) rotate(2deg)", offset: 0.7 },
        { transform: "none" },
      ],
      { ...ADD, duration: 560, delay: n * 55, easing: "ease-out" },
    );
  });
  const end = letters.length * 55;
  nudge(root.querySelector(".dm-K-arms"), "rotate(35deg)", { duration: 520, delay: end + 80, easing: SPRING });
  root.querySelector(".dm-line")?.animate(
    [{ transform: "none" }, { transform: "translateY(-0.12em)", offset: 0.3 }, { transform: "translateY(0.06em)", offset: 0.65 }, { transform: "none" }],
    { ...ADD, duration: 500, delay: 120 },
  );
}
