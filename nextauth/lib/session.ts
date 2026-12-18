import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { sessionConfig } from "@/lib/session-config";

// The real session check. Call it in every protected page's data component and at the top of
// every Server Action: a check in a layout alone does not protect the pages below it.
//
// Better Auth's expiresIn slides with activity, so it is the idle timeout. It has no absolute
// lifetime, so this enforces AUTH_SESSION_MAX_SECONDS from the session's createdAt.
export async function requireSession() {
  const h = await headers();
  const s = await auth.api.getSession({ headers: h });
  if (!s) redirect("/login");
  const ageMs = Date.now() - new Date(s.session.createdAt).getTime();
  if (ageMs > sessionConfig.max * 1000) {
    await auth.api.revokeSession({ body: { token: s.session.token }, headers: h });
    redirect("/login");
  }
  return s;
}
