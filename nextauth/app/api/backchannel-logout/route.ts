import { createRemoteJWKSet, jwtVerify } from "jose";
import { pool } from "@/lib/db";

// Keycloak calls this server-to-server when a Keycloak session ends by logout (OpenID Connect
// Back-Channel Logout 1.0). It sends no cookie, so the proxy matcher excludes this path, and
// there is no Origin check: the signed logout token is the proof.
const issuer = process.env.KEYCLOAK_ISSUER!;
const jwks = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));
const EVENT = "http://schemas.openid.net/event/backchannel-logout";

const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  let token: FormDataEntryValue | null;
  try {
    token = (await req.formData()).get("logout_token");
  } catch {
    return reply(400); // not a form body
  }
  if (typeof token !== "string") return reply(400);

  // Any failed check is 400, which the back-channel spec asks for on an invalid logout token.
  // A database failure below is not caught, so it is a 500: Keycloak sees the logout failed.
  let sub: string;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: process.env.KEYCLOAK_CLIENT_ID,
      maxTokenAge: "2 minutes",
    });
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || typeof events !== "object" || !(EVENT in events)) return reply(400);
    if ("nonce" in payload || !payload.sub) return reply(400);
    sub = payload.sub;
  } catch {
    return reply(400);
  }

  // Signs the user out of every browser: deletes all their sessions, found by Keycloak's sub.
  await pool.query(
    `DELETE FROM "session" WHERE "userId" IN (
       SELECT "userId" FROM "account"
       WHERE "providerId" = 'keycloak' AND "accountId" = $1)`,
    [sub],
  );
  return reply(200);
}
