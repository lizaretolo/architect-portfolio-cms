import { API_URL } from "../utils/apiUrl";

export type LoginResult =
  | { ok: true; username: string }
  | { ok: false; status: number };

// credentials: "include" нужен, чтобы браузер сохранял и отправлял cookie входа
export async function login(username: string, password: string): Promise<LoginResult> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  if (res.ok) {
    const data = await res.json();
    return { ok: true, username: data.username };
  }
  return { ok: false, status: res.status };
}

export async function logout(): Promise<void> {
  await fetch(`${API_URL}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
}

// Возвращает данные пользователя, если вход выполнен, иначе null
export async function getMe(): Promise<{ username: string } | null> {
  try {
    const res = await fetch(`${API_URL}/api/auth/me`, { credentials: "include" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
