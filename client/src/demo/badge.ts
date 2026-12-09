// Плашка «Demo» в углу экрана: на сайте ведёт в админку, в админке объясняет, где хранятся правки, и сбрасывает демо.
// Обычный DOM без React: плашка живёт поверх всего приложения и не зависит от его маршрутов.
import { resetState } from "./store";

const CSS = `
.demo-badge{position:fixed;left:14px;bottom:14px;z-index:2147483000;display:flex;align-items:center;gap:10px;
  max-width:calc(100vw - 28px);padding:7px 8px 7px 7px;border-radius:999px;background:rgba(24,25,22,.92);color:#f2f0ea;
  font:500 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);backdrop-filter:blur(6px)}
.demo-badge *{box-sizing:border-box}
.demo-badge-tag{border:0;cursor:pointer;padding:5px 9px;border-radius:999px;background:#d9653b;color:#fff;font:700 11px/1 system-ui,sans-serif;letter-spacing:.12em}
.demo-badge-text{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.demo-badge a,.demo-badge-btn{flex:none;border:1px solid rgba(242,240,234,.35);background:transparent;color:inherit;cursor:pointer;
  padding:5px 11px;border-radius:999px;font:inherit;text-decoration:none;white-space:nowrap}
.demo-badge a:hover,.demo-badge-btn:hover{background:rgba(242,240,234,.12)}
.demo-badge.is-collapsed{padding:7px}
.demo-badge.is-collapsed>:not(.demo-badge-tag){display:none}
@media (max-width:600px){.demo-badge-text{display:none}}
@media print{.demo-badge{display:none}}
`;

export function mountBadge(): void {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const el = document.createElement("div");
  el.className = "demo-badge";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Demo mode");

  const render = () => {
    const path = location.pathname;
    const admin = /^\/admin(\/|$)/.test(path);
    const login = /^\/login(\/|$)/.test(path);
    const text = admin
      ? "Your changes are saved only in this browser"
      : login
        ? "Any username and password will do"
        : "Portfolio with its own CMS";
    el.innerHTML = "";
    const tag = document.createElement("button");
    tag.type = "button";
    tag.className = "demo-badge-tag";
    tag.textContent = "DEMO";
    tag.title = "Hide / show";
    tag.onclick = () => el.classList.toggle("is-collapsed");
    const span = document.createElement("span");
    span.className = "demo-badge-text";
    span.textContent = text;
    el.append(tag, span);

    if (!admin && !login) {
      const a = document.createElement("a");
      a.href = "/admin";
      a.textContent = "Try the admin →";
      el.append(a);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "demo-badge-btn";
    reset.textContent = "Reset demo";
    reset.onclick = async () => {
      if (!confirm("Reset the demo? All your changes, uploaded images and saved versions will be removed.")) return;
      await resetState();
      sessionStorage.removeItem("demo:signed-out");
      location.reload();
    };
    el.append(reset);
  };

  // Приложение меняет адрес через history API: перерисовываем плашку при каждом переходе
  for (const name of ["pushState", "replaceState"] as const) {
    const orig = history[name].bind(history);
    history[name] = (...args: Parameters<History["pushState"]>) => {
      orig(...args);
      queueMicrotask(render);
    };
  }
  window.addEventListener("popstate", render);

  // В админке внизу панель редактирования: плашка стоит над ней, чтобы не закрывать кнопки
  const place = () => {
    const bar = document.querySelector<HTMLElement>(".adm-bar");
    const h = bar ? bar.getBoundingClientRect().height : 0;
    el.style.bottom = `${Math.round(h) + 14}px`;
    // Открыто окно редактора: плашка прячется, иначе закрывает его кнопки внизу
    el.style.display = document.querySelector('[role="dialog"],[aria-modal="true"],dialog[open]') ? "none" : "";
  };
  setInterval(place, 500);
  window.addEventListener("resize", place);

  render();
  const attach = () => document.body.appendChild(el);
  if (document.body) attach();
  else document.addEventListener("DOMContentLoaded", attach);
}
