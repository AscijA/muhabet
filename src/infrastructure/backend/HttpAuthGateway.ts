import { AuthGateway, AuthResult } from "src/domain/identity/AuthGateway";
import { AuthenticatedUser } from "src/domain/identity/User";
import { api, clearSessionToken, saveSessionToken, sessionToken } from "./backendClient";

type ApiUser = { id: string; email: string; emailVerified: boolean };
const user = (value: ApiUser): AuthenticatedUser => ({ uid: value.id, email: value.email, emailVerified: value.emailVerified, displayName: "", createdAt: "", contacts: [], profilePic: "", settings: null });
const fail = <T>(): AuthResult<T> => ({ ok: false, reason: "unknown" });

export class HttpAuthGateway implements AuthGateway {
  watchSession = (observer: (value: AuthenticatedUser | null) => void) => {
    if (!sessionToken()) { observer(null); return () => undefined; }
    api<ApiUser>("/me").then(value => observer(user(value))).catch(() => { clearSessionToken(); observer(null); });
    return () => undefined;
  };
  signIn = async (email: string, password: string): Promise<AuthResult<AuthenticatedUser>> => {
    try { const value = await api<{ token: string; user: ApiUser }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }); saveSessionToken(value.token); return { ok: true, value: user(value.user) }; } catch { return fail(); }
  };
  register = async (email: string, password: string): Promise<AuthResult<AuthenticatedUser>> => {
    try { await api("/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }); return this.signIn(email, password); } catch { return fail(); }
  };
  sendPasswordReset = async (_email: string): Promise<AuthResult<void>> => fail();
  sendEmailVerification = async (): Promise<AuthResult<void>> => fail();
  setDiscoverability = async (discoverable: boolean): Promise<AuthResult<void>> => { try { await api("/me/privacy", { method: "PATCH", body: JSON.stringify({ discoverable }) }); return { ok: true, value: undefined }; } catch { return fail(); } };
  signOut = async (): Promise<AuthResult<void>> => { clearSessionToken(); return { ok: true, value: undefined }; };
  deleteAccount = async (): Promise<AuthResult<void>> => { try { await api("/me", { method: "DELETE" }); clearSessionToken(); return { ok: true, value: undefined }; } catch { return fail(); } };
}
