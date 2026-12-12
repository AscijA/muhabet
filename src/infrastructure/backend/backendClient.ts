const apiUrl = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");
const tokenKey = "muhabet-session";

export const sessionToken = () => localStorage.getItem(tokenKey);
export const saveSessionToken = (token: string) => localStorage.setItem(tokenKey, token);
export const clearSessionToken = () => localStorage.removeItem(tokenKey);

export const api = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(sessionToken() ? { authorization: `Bearer ${sessionToken()}` } : {}), ...init.headers },
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
};
