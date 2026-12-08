import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { SiteLink } from "../components/ui/SiteLink";
import { getMe, login } from "../api/auth";
import "../styles/auth.css";

export function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Страница входа не должна попадать в поисковики
  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Login";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      document.title = prevTitle;
      meta.remove();
    };
  }, []);

  // Уже вошли? Сразу в админку
  useEffect(() => {
    getMe().then((user) => {
      if (user) navigate("/admin", { replace: true });
    });
  }, [navigate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const result = await login(username.trim(), password);
      if (result.ok) {
        // replace: запись /login не остаётся в истории, «Назад» не вернёт на форму
        navigate("/admin", { replace: true });
        return;
      }

      if (result.status === 429) setError("Too many attempts. Try again in a few minutes.");
      else if (result.status === 401) setError("Wrong username or password.");
      else setError("Something went wrong. Try again.");
    } catch {
      setError("Cannot reach the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <SiteLink className="auth-back" href="/">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 12H5" />
          <path d="M11 6l-6 6 6 6" />
        </svg>
        <span>Back to site</span>
      </SiteLink>

      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <p className="auth-eyebrow">Admin</p>
        <h1 className="auth-title">Sign in</h1>

        <label className="auth-field">
          <span>Username</span>
          <input
            type="text"
            name="username"
            autoComplete="username"
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <div className="auth-password">
            <input
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="auth-toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </label>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button className="auth-submit" type="submit" disabled={loading || !username || !password}>
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
