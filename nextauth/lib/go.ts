import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export type Account = { id: string; name: string; version: number };

// The user's Keycloak access token, refreshed by Better Auth when it has expired. Null when
// there is no session or the refresh fails (for example, the user was disabled in Keycloak).
async function getKeycloakToken(): Promise<string | null> {
  const h = await headers();
  try {
    // Better Auth 1.7 selects the account by its own id, not by providerId.
    const accounts = await auth.api.listUserAccounts({ headers: h });
    const keycloak = accounts.find((a) => a.providerId === "keycloak");
    if (!keycloak) return null;
    const { accessToken } = await auth.api.getAccessToken({
      body: { accountId: keycloak.id },
      headers: h,
    });
    return accessToken ?? null;
  } catch {
    return null;
  }
}

// Calls the Go API as the signed-in user. Returns the raw Response so callers can read the
// status and ETag. Never cached, so ETags stay current.
export async function goFetch(path: string, init: RequestInit = {}) {
  const token = await getKeycloakToken();
  if (!token) return new Response(null, { status: 401 });
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${process.env.GO_API_URL}${path}`, { ...init, headers, cache: "no-store" });
}

// If-Match from a body's version (a list item): Go's ETag is the version, quoted. A bare number
// is a malformed tag, which Go answers with 412.
export const etagFromVersion = (version: number) => `"${version}"`;

// The detail of a Go problem response (RFC 9457), if it has one.
export async function problemDetail(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    return typeof body.detail === "string" ? body.detail : undefined;
  } catch {
    return undefined;
  }
}
