import { useEffect, type RefObject } from "react";
import { fitDecor, type ClipSide } from "./slideLook";

const VARS = ["--d-fx", "--d-fy", "--d-fs"];

/**
 * «At the edge: Shrink»: рисунок-декор не обрезается краями слайда, а сдвигается внутрь отмеченных краёв
 * и уменьшается, только если сам больше слайда (slideLook.fitDecor). Поправки — CSS-переменные --d-fx/--d-fy/--d-fs
 * на картинке (их читает transform из slideLook.decorTransform). Пересчёт при загрузке картинки, изменении размеров
 * рамки (слайда или схемы в редакторе) и окна.
 * frameRef — прямоугольник слайда (обёртка .pp-decor-box во весь слайд или схема слайда в редакторе), картинка — img внутри.
 */
export function useDecorFit(frameRef: RefObject<HTMLElement | null>, sides: string, enabled: boolean, deps: unknown[]) {
  useEffect(() => {
    const frame = frameRef.current;
    const img = frame?.querySelector("img");
    if (!frame || !img) return;
    const reset = () => VARS.forEach((v) => img.style.removeProperty(v));
    const set = new Set(sides.split("").filter((c): c is ClipSide => "tblr".includes(c)));
    if (!enabled || set.size === 0) {
      reset();
      return;
    }
    let frameId = 0;
    const fit = () => {
      frameId = 0;
      reset();
      const r = img.getBoundingClientRect();
      const s = frame.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || s.width < 1 || s.height < 1) return;
      const { dx, dy, k } = fitDecor(r, s, set);
      if (Math.abs(dx) > 0.5) img.style.setProperty("--d-fx", `${dx.toFixed(1)}px`);
      if (Math.abs(dy) > 0.5) img.style.setProperty("--d-fy", `${dy.toFixed(1)}px`);
      if (k < 0.999) img.style.setProperty("--d-fs", k.toFixed(4));
    };
    const schedule = () => {
      if (!frameId) frameId = requestAnimationFrame(fit);
    };
    schedule();
    img.addEventListener("load", schedule);
    window.addEventListener("resize", schedule);
    const ro = new ResizeObserver(schedule);
    ro.observe(frame);
    return () => {
      cancelAnimationFrame(frameId);
      img.removeEventListener("load", schedule);
      window.removeEventListener("resize", schedule);
      ro.disconnect();
      reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sides, enabled, ...deps]);
}
