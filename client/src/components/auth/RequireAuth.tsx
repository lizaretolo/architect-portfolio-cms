import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { getMe } from "../../api/auth";

// Пускает дальше только вошедшего администратора, остальных отправляет на /login
export function RequireAuth({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<"loading" | "yes" | "no">("loading");

  useEffect(() => {
    let alive = true;
    getMe().then((user) => {
      if (alive) setStatus(user ? "yes" : "no");
    });
    return () => {
      alive = false;
    };
  }, []);

  if (status === "loading") return null;
  if (status === "no") return <Navigate to="/login" replace />;
  return <>{children}</>;
}
