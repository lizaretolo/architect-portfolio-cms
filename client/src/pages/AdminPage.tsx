import { Suspense, lazy, useEffect, useState, type ComponentType } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { SiteLink } from "../components/ui/SiteLink";
import App from "../App";
import { AdminProvider } from "../admin/AdminProvider";
import { AuthError, loadDocument, type LoadedDocument } from "../admin/loadDocument";
import { loadProjectPage } from "../utils/navigation";
import "../styles/auth.css";
import "../styles/admin.css";
import "../styles/admin-pages.css";

// Та же страница проекта, что на публичном сайте (тот же промис загрузки кода)
const ProjectPage = lazy(() => loadProjectPage() as Promise<{ default: ComponentType }>);

// /admin: тот же сайт, но с кнопками редактирования.
// /admin/project/<адрес>: страница проекта с редактором слайдов. Оба адреса внутри одного AdminProvider,
// поэтому несохранённый черновик не теряется при переходах между ними.
export function AdminPage() {
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<LoadedDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    loadDocument()
      .then((d) => {
        if (alive) setLoaded(d);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof AuthError) navigate("/login", { replace: true });
        else setError("Cannot load the site data. Is the backend running?");
      });
    return () => {
      alive = false;
    };
  }, [attempt, navigate]);

  if (error) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <p className="auth-eyebrow">Admin</p>
          <h1 className="auth-title">Oops</h1>
          <p className="auth-text">{error}</p>
          <div className="auth-actions">
            <SiteLink className="auth-link" href="/">
              View site
            </SiteLink>
            <button className="auth-submit" type="button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="auth-page">
        <p className="auth-text">Loading…</p>
      </div>
    );
  }

  return (
    <AdminProvider initial={loaded}>
      <Routes>
        <Route index element={<App />} />
        <Route
          path="project/:slug"
          element={
            <Suspense fallback={null}>
              <ProjectPage />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminProvider>
  );
}
