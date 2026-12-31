import { cookies } from "next/headers";
import { isAuthEnabled } from "./auth-config";
import { ACCESS_COOKIE, LEGACY_SESSION_COOKIE } from "./auth-cookies";
import { verifyAccessCookie, type ActiveSession } from "./auth-server";
import { verifySession as verifyLegacySession } from "./session";

export async function getSession(): Promise<ActiveSession | null> {
  if (!isAuthEnabled(process.env)) return null;
  const jar = await cookies();
  const access = jar.get(ACCESS_COOKIE)?.value;
  const active = await verifyAccessCookie(access, process.env);
  if (active) return active;

  const legacy = jar.get(LEGACY_SESSION_COOKIE)?.value;
  if (legacy && process.env.AUTH_SECRET) {
    const parsed = await verifyLegacySession(legacy, process.env.AUTH_SECRET);
    if (parsed) {
      return { userId: parsed.email, email: parsed.email, sessionId: null };
    }
  }
  return null;
}
