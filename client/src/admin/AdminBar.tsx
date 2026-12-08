import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { assignSlugs, findAnyProject, hasPage } from "../projectPage/resolve";
import { projectPath } from "../utils/projectPage";
import { logout } from "../api/auth";
import { siteReady } from "../hooks/useSiteDocument";
import { useAdmin } from "./adminStore";
import { AnalyticsModal } from "./AnalyticsModal";
import { T } from "./analyticsText";
import { confirmUnapplied } from "../utils/leaveGuard";

export function AdminBar() {
  const { changeCount, saving, saveError, saveStatus, backendConnected, discard, save, openHistory, openSettings, draft, saved } =
    useAdmin();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  /**
   * Куда ведёт «View site»: со страницы проекта в админке на ту же страницу на сайте, если она там есть
   * (сохранена и проект не скрыт). Адрес берём из сохранённой версии: несохранённый новый адрес на сайте ещё не работает.
   */
  const publicPath = () => {
    const m = /^\/admin\/project\/([^/?#]+)/.exec(pathname);
    if (!m) return "/";
    let slug = m[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      /* адрес как есть */
    }
    const id = findAnyProject(draft.projects, slug)?.project.id ?? findAnyProject(saved.projects, slug)?.project.id;
    const before = saved.projects.find((p) => p.id === id);
    if (!before || !hasPage(before) || before.hidden) return "/";
    const savedSlug = assignSlugs(saved.projects).get(before.id);
    return savedSlug ? projectPath(savedSlug) : "/";
  };
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const dirty = changeCount > 0;

  const leave = (go: () => void) => {
    if (dirty && !window.confirm("You have unsaved changes. Leave without saving?")) return;
    // Непримененные изменения в открытом окне (окна обычно закрывают панель, но на всякий случай)
    if (!confirmUnapplied()) return;
    go();
  };

  return (
    <>
    <div className="adm-bar-spacer" aria-hidden="true" />
    <div className="adm-bar" role="region" aria-label="Editing toolbar">
      <div className="adm-bar-group">
        <span className="adm-bar-badge">Editing</span>
        <button type="button" className="adm-bar-link" onClick={() =>
            leave(async () => {
              // Если только что сохранили, ждём обновления данных (не дольше 2 с), чтобы сайт открылся уже новым
              await Promise.race([siteReady(), new Promise((r) => window.setTimeout(r, 2000))]);
              navigate(publicPath());
            })
          }>
          View site
        </button>
        <button type="button" className="adm-bar-link" onClick={openHistory}>
          History
        </button>
        <button type="button" className="adm-bar-link" onClick={openSettings}>
          Site settings
        </button>
        <button
          type="button"
          className="adm-bar-link"
          onClick={() => setAnalyticsOpen(true)}
          disabled={!backendConnected}
          title={backendConnected ? undefined : T.openButtonDemo}
        >
          {T.openButton}
        </button>
        <button
          type="button"
          className="adm-bar-link"
          onClick={() =>
            leave(async () => {
              await logout();
              navigate("/login", { replace: true });
            })
          }
        >
          Sign out
        </button>
      </div>

      <div className="adm-bar-group">
        {!backendConnected && (
          <span className="adm-bar-note">Demo mode: changes stay only until you reload the page</span>
        )}
        {saveError && <span className="adm-bar-error">{saveError}</span>}
        {dirty ? (
          <>
            <span className="adm-bar-status">
              {changeCount} unsaved {changeCount === 1 ? "change" : "changes"}
            </span>
            <button type="button" className="adm-btn adm-btn--sm" onClick={discard} disabled={saving}>
              Discard
            </button>
            <button type="button" className="adm-btn adm-btn--sm adm-btn--solid" onClick={save} disabled={saving}>
              {saving ? (saveStatus ?? "Saving…") : "Save changes"}
            </button>
          </>
        ) : (
          <span className="adm-bar-status">All changes saved</span>
        )}
      </div>
    </div>
    {analyticsOpen && (
      <AnalyticsModal
        onClose={() => setAnalyticsOpen(false)}
        // Все проекты черновика, и спрятанные тоже: удалённых здесь нет, и они пропадают из рейтинга
        projects={(() => {
          const slugs = assignSlugs(draft.projects);
          return draft.projects.map((p) => ({
            id: p.id,
            title: p.texts.pl?.title || p.texts.en?.title || p.texts.uk?.title || "",
            hidden: p.hidden,
            slug: slugs.get(p.id),
          }));
        })()}
      />
    )}
    </>
  );
}
