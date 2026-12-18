# Prototype spec: Next.js + Better Auth + Keycloak + Go

Dec 17, 2026 · @Robert Jackiewicz

A greenfield Next.js app that signs users in through Keycloak with Better Auth, keeps sessions in a small Postgres store, and calls the existing Go API with the user’s Keycloak access token.

## Goal and scope

The prototype proves one thing end to end: a user signs in through Keycloak, and every kind of Next.js code can call Go on their behalf with a valid Keycloak token. It uses the middle-ground session approach: Better Auth with a small Postgres store.

In scope:

- Sign-in through the `admin-ui` Keycloak client, sent straight to the upstream identity provider with `kc_idp_hint`.
- A Postgres session store, run with Podman Compose, holding Better Auth’s `user`, `session`, `account` and `verification` tables only.
- Configurable session idle and maximum lifetimes.
- Protected pages, with an optimistic cookie check in the proxy (middleware) and a real session check on the server in every page and Server Action.
- All four `/accounts` endpoints called from a Server Component, Server Actions and a client component (through a `/api/go/*` proxy route).
- ETag and `If-Match` handling for the Go API’s optimistic locking, including a visible conflict on a stale write.
- Automatic access token refresh and sign-out through Keycloak’s end-session endpoint.
- Optional: Keycloak back-channel logout into the app (documented, not required).

Out of scope:

- Changes to the Go API or to the Keycloak clients: both already exist and are configured.
- Refresh token rotation.
- Production hardening: deployment, CI/CD, monitoring, secret management.
- Direct calls from the browser to Go, including WebSockets and SSE.
- UI design beyond a working page per call type.

## Architecture

*Diagram: Only the Next.js server holds Keycloak tokens (prototype architecture · 6 parts)*

The browser only ever holds a Better Auth session cookie. Better Auth keeps Keycloak’s tokens in Postgres, `goFetch()` attaches the access token to every call, and Go verifies it against Keycloak’s JWKS. Keycloak brokers sign-in to the upstream provider and, when a Keycloak session ends, can call the app’s optional back-channel logout endpoint.

## Stack and project layout

| Part | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js, App Router, TypeScript | From `create-next-app`, current stable release |
| Auth library | `better-auth` 1.4 or later, exact version pinned | Uses the Generic OAuth plugin’s `keycloak()` helper |
| Session store | Postgres 16 via Podman Compose, `pg` driver | Holds Better Auth tables only |
| Identity provider | Keycloak at `https://keycloak.example.com`, realm `Example` | Brokers the upstream OIDC provider |
| UI client | `admin-ui` | Confidential client with PKCE S256; see Configuration |
| API | Existing Go service, client `admin-api` | Already validates Keycloak access tokens and their `aud` |
| Logout token checks | `jose` | Verifies Keycloak’s back-channel logout tokens |
| Server-only guard | `server-only` package | Keeps token code out of client bundles |

```
app/
  login/page.tsx                  # "Sign in" button
  (protected)/
    layout.tsx                    # shell and user menu; not the access check
    accounts/page.tsx             # Server Component → GET /accounts
    accounts/new/page.tsx         # form → createAccount() action
    accounts/[id]/page.tsx        # Server Component → GET /accounts/{id}, keeps the ETag
    accounts/actions.ts           # Server Actions → POST, DELETE with If-Match
    client-demo/page.tsx          # client component → /api/go/accounts
  api/
    auth/[...all]/route.ts        # Better Auth handler
    go/[...path]/route.ts         # proxy to Go, passes ETag headers
    backchannel-logout/route.ts   # Keycloak back-channel logout
lib/
  auth.ts                         # Better Auth server config
  auth-client.ts                  # Better Auth React client
  db.ts                           # shared pg Pool
  session-config.ts               # lifetimes from environment variables
  session.ts                      # requireSession() helper
  go.ts                           # goFetch() helper, server-only
proxy.ts                          # optimistic cookie check (middleware.ts on older Next.js)
compose.yaml                      # Postgres for the session store (Podman Compose)
.env.local
```

## Configuration

Both Keycloak clients already exist in the `Example` realm, so nothing is created; the table lists what to check on `admin-ui`. Values assume local development on `http://127.0.0.1:3000`.

The app uses `admin-ui` as a confidential client with PKCE: Better Auth sends the client secret on the token request and a PKCE S256 challenge on every sign-in (Better Auth turns PKCE on by default).

Client authentication was turned on for `admin-ui` on Dec 17, 2026; a token request without the secret now gets `unauthorized_client`. `go-api/scripts/keycloak-setup.sh` sets the client up as public, because the Go team’s `cmd/token` tool and Bruno collection sign in through it with no secret. So:

- `cmd/token` and the Bruno collection fail until they send the secret too.
- Running `keycloak-setup.sh` again makes the client public again and sets its redirect URIs back to `http://127.0.0.1:8765/callback` only, which removes the app’s URIs. Agree with the Go team before either change, or update the script to match.

Settings to verify on `admin-ui`:

| Setting | Expected value |
| --- | --- |
| Client authentication | On (confidential client) |
| Flows | Standard flow on; direct access grants off |
| Valid redirect URIs | Includes `http://127.0.0.1:3000/api/auth/callback/keycloak` |
| Valid post-logout redirect URIs | Includes `http://127.0.0.1:3000/*` |
| Web origins | Includes `http://127.0.0.1:3000` |
| PKCE method | S256 |
| Client scopes | `admin-api` assigned as an Optional scope |
| Access token audience | Contains `admin-api` when the app asks for the `admin-api` scope; without it Go answers 401 |
| Revoke Refresh Token (rotation) | Off |
| Backchannel logout URL (optional) | `https://<app host reachable from Keycloak>/api/backchannel-logout` |
| Backchannel logout session required (optional) | On |

### Redirect URI

`admin-ui` gets two new URIs: `http://127.0.0.1:3000/api/auth/callback/keycloak` as a valid redirect URI and `http://127.0.0.1:3000/*` as a valid post-logout redirect URI. Better Auth builds the callback from `BETTER_AUTH_URL`, so no code change is needed. On Better Auth 1.6 and earlier the path is `/api/auth/oauth2/callback/keycloak` instead.

Use `127.0.0.1`, never `localhost`, in `BETTER_AUTH_URL` and in the browser. Cookies are bound to the host name, so mixing the two breaks sign-in.

Environment variables (`.env.local`):

| Variable | Example | Used by |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | 32+ random characters | Better Auth cookie signing |
| `BETTER_AUTH_URL` | `http://127.0.0.1:3000` | Better Auth base URL and callback |
| `AUTH_DATABASE_URL` | `postgres://auth:auth@127.0.0.1:5433/auth` | Session store |
| `KEYCLOAK_ISSUER` | `https://keycloak.example.com/realms/Example` | Better Auth, logout token checks |
| `KEYCLOAK_CLIENT_ID` | `admin-ui` | Better Auth, logout token checks |
| `KEYCLOAK_CLIENT_SECRET` | From the client’s Credentials tab | Better Auth |
| `KEYCLOAK_IDP_HINT` | `corp-idp` (the alias of the realm’s “Corporate SSO” identity provider) | Better Auth `kc_idp_hint` |
| `GO_API_URL` | `http://127.0.0.1:8080` (the Go compose stack) | `goFetch()` |
| `AUTH_SESSION_IDLE_SECONDS` | `1800` | Session idle timeout |
| `AUTH_SESSION_MAX_SECONDS` | `36000` | Absolute session lifetime |
| `AUTH_SESSION_UPDATE_AGE_SECONDS` | `300` | How often activity extends the session |
| `AUTH_COOKIE_CACHE_SECONDS` | `60` | Session cookie cache; `0` turns it off |

### Session lifetimes

All four lifetimes come from environment variables, so you can match them to the realm’s SSO Session Idle and SSO Session Max. Keep each at or below Keycloak’s value: if Keycloak’s session ends first, the next token refresh fails and the user is signed out anyway.

Better Auth’s `session.expiresIn` is a sliding expiry: each request older than `updateAge` pushes it forward. That makes it the idle timeout. Keep `AUTH_SESSION_UPDATE_AGE_SECONDS` well below the idle timeout: at or above it, activity never extends the session, and the idle timeout becomes a fixed lifetime. Better Auth has no absolute lifetime of its own, so `requireSession()` enforces the maximum from the session’s `createdAt`.

```ts
// lib/session-config.ts
const seconds = (name: string, fallback: number) => Number(process.env[name] ?? fallback);

export const sessionConfig = {
  idle: seconds("AUTH_SESSION_IDLE_SECONDS", 30 * 60),
  max: seconds("AUTH_SESSION_MAX_SECONDS", 10 * 60 * 60),
  updateAge: seconds("AUTH_SESSION_UPDATE_AGE_SECONDS", 5 * 60),
  cookieCache: seconds("AUTH_COOKIE_CACHE_SECONDS", 60),
};

// lib/auth.ts (excerpt)
session: {
  expiresIn: sessionConfig.idle,
  updateAge: sessionConfig.updateAge,
  cookieCache: { enabled: sessionConfig.cookieCache > 0, maxAge: sessionConfig.cookieCache },
},

// lib/session.ts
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
```

Keep the cookie cache short. A cached session stays valid for up to `AUTH_COOKIE_CACHE_SECONDS` after its row is deleted, which delays back-channel logout by the same amount.

### Postgres with Podman Compose

```yaml
# compose.yaml
services:
  auth-db:
    image: docker.io/library/postgres:16
    environment:
      POSTGRES_USER: auth
      POSTGRES_PASSWORD: auth
      POSTGRES_DB: auth
    ports:
      - "127.0.0.1:5433:5432"         # loopback only; the Go stack takes 5432
    volumes:
      - auth-db-data:/var/lib/postgresql/data

volumes:
  auth-db-data:
```

Start it with `podman compose up -d` and stop it with `podman compose down`. The fully qualified image name avoids Podman’s registry prompt. It listens on host port 5433, on loopback only, because the Go API’s own Postgres takes 5432. To use another port, change both the mapping and `AUTH_DATABASE_URL`.

### Running the Go API locally

The Go API runs from its own compose file in `go-api`: Postgres on `127.0.0.1:5432`, the API on `127.0.0.1:8080` and its probes on `127.0.0.1:8081`. Its `compose.yaml` falls back to placeholder Keycloak URLs, so put the real realm in `go-api/.env` (gitignored), which compose reads:

```
GOAPI_AUTH_ISSUER_URL=https://keycloak.example.com/realms/Example
GOAPI_AUTH_JWKS_URL=https://keycloak.example.com/realms/Example/protocol/openid-connect/certs
```

Then run `make db-up` (`podman compose up --build -d`) there. `curl http://127.0.0.1:8081/readyz` answers 200, and `GET /accounts` answers 401 without a token.

## Go API contract

The prototype calls four existing endpoints. Changes to an existing account use optimistic locking: the page keeps the ETag from its last read and sends it back in `If-Match`.

Every account ETag is strong: the decimal `version`, in double quotes, such as `"3"`. Go builds it in one place, so the `ETag` header on `GET /accounts/{id}` and `POST /accounts` always equals the body's `version` quoted, and Go never sends a weak (`W/`) tag.

| Method | Path | Called from | ETag handling |
| --- | --- | --- | --- |
| GET | `/accounts` | Accounts list (Server Component); client demo via `/api/go/accounts` | No `ETag` header; each item’s `version` carries its ETag value |
| GET | `/accounts/{id}` | Account detail (Server Component); client demo refetch | Returns `ETag` (same value as the body’s `version`); supports `If-None-Match`, answering 304 when unchanged |
| POST | `/accounts` | `createAccount()` Server Action | Returns the new account’s `ETag` (same value as its `version`) |
| DELETE | `/accounts/{id}` | `deleteAccount()` Server Action | Requires `If-Match` with the ETag from the last read; 204 on success, 412 on a mismatch, 428 when missing |

Answered from `go-api`:

- `internal/account/accounthttp/handler.go`: `etag()` builds every ETag with `strconv.Quote`; `create` and `fetchByID` set it; `writeError` maps a version mismatch to 412.
- `internal/account/accounthttp/handler_delete.go`: `If-Match` is required; 428 when there is none or it is a lone `*`, 412 when it doesn't match.
- `internal/account/accounthttp/etag.go`: `matchesIfMatch` uses strong comparison, drops malformed (unquoted) tags and refuses `*` in a list.
- `internal/account/accounthttp/handler_delete_test.go`: the 412 cases include `unquoted` (`1`) and `weak tag` (`W/"1"`); the 428 cases include absent, empty and `*`.
- `internal/account/account.go`: `ErrVersionMismatch`, whose message is the 412 detail.
- `internal/problem`: errors are written as `application/problem+json`.

Rules for every call:

1. `goFetch()` returns the raw `Response`, so callers can read `ETag` and the status. It never caches (`cache: "no-store"`), so ETags stay current.
2. Take `If-Match` from the `ETag` header when the call returned one. Where only a body is at hand (a list item), quote its `version`: `If-Match: "3"`, built as `` `"${version}"` ``. Never send the bare number: Go reads `3` as a malformed tag that matches nothing and answers 412, so the mistake looks like a conflict, not a bug.
3. Send header ETags back exactly as received, quotes included. Go compares `If-Match` strongly, so a weak tag (`W/"3"`) is a 412 even when the version is current. Go never sends one; if a weak tag ever reaches the app, something between it and Go (a compressing proxy, say) rewrote the header.
4. To refresh one account, send `If-None-Match` with the ETag you hold. A 304 means your copy is current; keep it.
5. 412 Precondition Failed means `If-Match` named no current ETag: someone changed the account since it was loaded, or (rule 2) the tag was malformed. Show “This account changed since you opened it. Reload and try again.” Go also answers 412 when the version changes between its own read and write.
6. 428 Precondition Required means the call sent no usable `If-Match`: none, an empty or comma-only value, or a lone `*`. Treat it as a bug, not a user error. A `*` inside a list with other tags is a 412, not a 428. Go answers 428 before looking up the account, so it reveals nothing about it; only an id that isn't a UUID is checked first (404).
7. Errors are RFC 9457 problem details (`application/problem+json`), for example `{"type":"about:blank","title":"Precondition Failed","status":412,"detail":"account has changed since it was read"}`; the 428 detail is `If-Match is required`. Branch on the status, not the detail text.
8. After a successful write, call `revalidatePath("/accounts")` so the next read gets a fresh ETag.

```ts
// lib/go.ts (excerpt)
export async function goFetch(path: string, init: RequestInit = {}) {
  const token = await getKeycloakToken();
  if (!token) return new Response(null, { status: 401 });
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${process.env.GO_API_URL}${path}`, { ...init, headers, cache: "no-store" });
}

// If-Match from a body's version (a list item): Go's ETag is the version, quoted.
export const etagFromVersion = (version: number) => `"${version}"`;

// app/(protected)/accounts/[id]/page.tsx (excerpt). With Cache Components on, awaiting params
// and reading the session happen in a component inside <Suspense>, not in the page itself.
async function AccountDetail({ params }: { params: PageProps<"/accounts/[id]">["params"] }) {
  const { id } = await params;
  await requireSession();
  const res = await goFetch(`/accounts/${encodeURIComponent(id)}`);
  if (!res.ok) notFound();
  const account = await res.json();
  const etag = res.headers.get("etag") ?? "";
  return <AccountView account={account} etag={etag} />; // renders <DeleteAccountForm id etag />
}

// app/(protected)/accounts/actions.ts
"use server";
export async function deleteAccount(id: string, etag: string) {
  await requireSession();
  const res = await goFetch(`/accounts/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "If-Match": etag },
  });
  if (res.status === 412) return { ok: false, conflict: true };
  if (res.status === 428) throw new Error("deleteAccount sent no If-Match"); // a bug, not a conflict
  if (!res.ok) return { ok: false, conflict: false, status: res.status };
  revalidatePath("/accounts");
  return { ok: true };
}

// app/api/go/[...path]/route.ts (excerpt)
const ALLOWED = /^\/accounts(\/[^/]+)?$/;
const REQUEST_HEADERS = ["content-type", "if-match", "if-none-match"];
const RESPONSE_HEADERS = ["content-type", "etag"];
const pick = (from: Headers, names: string[]) =>
  Object.fromEntries(names.flatMap((n) => (from.get(n) ? [[n, from.get(n)!]] : [])));
// in the handler, after checking ALLOWED and the Origin header on writes:
const res = await goFetch(path, { method: req.method, headers: pick(req.headers, REQUEST_HEADERS), body });
return new Response(res.status === 304 ? null : res.body, {
  status: res.status,
  headers: pick(res.headers, RESPONSE_HEADERS),
});
```

## Back-channel logout (optional)

Optional: documented for later, not required for the prototype.

When a Keycloak session ends, Keycloak tells the app server-to-server, and the app deletes that user’s Better Auth sessions. This follows [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html#Backchannel). No browser is involved, so the app can’t rely on cookies; the logout token identifies the user and session instead.

### How it works

1. A Keycloak session ends by logout: the user signs out of another app in the `Example` realm, or an admin signs them out.
2. Keycloak sends `POST /api/backchannel-logout` to the app, form-encoded, with one field: `logout_token`, a signed JWT.
3. The app verifies the token and finds the Better Auth user whose Keycloak account matches the token’s `sub`.
4. The app deletes that user’s `session` rows and returns 200. An invalid token gets 400.
5. The user’s next request finds no session and lands on `/login`, after at most `AUTH_COOKIE_CACHE_SECONDS`.

Keycloak sends a logout token when a session is logged out, not when it times out. The idle and maximum lifetimes in Configuration cover expiry.

corp-idp, the upstream provider, does not send back-channel logout to Keycloak. Signing out at corp-idp ends neither the Keycloak session nor the app session; those end through sign-out in the app, an admin action in Keycloak, or their lifetimes.

### Keycloak settings on `admin-ui`

| Setting | Value |
| --- | --- |
| Backchannel logout URL | `https://<app host reachable from Keycloak>/api/backchannel-logout` |
| Backchannel logout session required | On, so tokens carry `sid` as well as `sub` |
| Backchannel logout revoke offline sessions | Off |

### Logout token checks

Reject the request with 400 unless every check passes:

- The signature verifies against the realm’s JWKS at `<KEYCLOAK_ISSUER>/protocol/openid-connect/certs`.
- `iss` equals `https://keycloak.example.com/realms/Example`.
- `aud` contains `admin-ui`.
- `iat` is recent (the handler allows 2 minutes).
- `events` is an object with the member `http://schemas.openid.net/event/backchannel-logout`.
- `sub` is present (the token must carry `sub`, `sid` or both; this prototype logs out by `sub`).
- There is no `nonce` claim.

### Route handler

```ts
// app/api/backchannel-logout/route.ts
import { createRemoteJWKSet, jwtVerify } from "jose";
import { pool } from "@/lib/db";

const issuer = process.env.KEYCLOAK_ISSUER!;
const jwks = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`));
const EVENT = "http://schemas.openid.net/event/backchannel-logout";

const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const form = await req.formData();
  const token = form.get("logout_token");
  if (typeof token !== "string") return reply(400);

  let sub: string;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: process.env.KEYCLOAK_CLIENT_ID,
      maxTokenAge: "2 minutes",
    });
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || !(EVENT in events)) return reply(400);
    if ("nonce" in payload || !payload.sub) return reply(400);
    sub = payload.sub;
  } catch {
    return reply(400);
  }

  // Outside the try: a database failure is a 500, not an invalid token.
  await pool.query(
    `DELETE FROM "session" WHERE "userId" IN (
       SELECT "userId" FROM "account"
       WHERE "providerId" = 'keycloak' AND "accountId" = $1)`,
    [sub],
  );
  return reply(200);
}
```

Notes for this handler:

- Exclude `/api/backchannel-logout` from the proxy (middleware) matcher. Keycloak sends no session cookie, so the cookie check would redirect it to `/login`.
- Skip the `Origin` check used on the Go proxy route; Keycloak’s call has no browser origin, and the signed token is the proof.
- After the first sign-in, confirm in Postgres that `account.accountId` holds Keycloak’s `sub` and that the table and column names match the query.
- Deleting by `sub` signs the user out of every browser. To end only the one Keycloak session, store the ID token’s `sid` on each Better Auth session at sign-in and delete by `sid` instead.

### Testing against the dev Keycloak

`keycloak.example.com` cannot reach your machine at `127.0.0.1`. Run the app on a dev host, or behind an HTTPS tunnel, and put that URL in the Backchannel logout URL setting.

1. Sign in to the app and open `/accounts`.
2. In the Keycloak admin console, open the user in the `Example` realm, go to Sessions, and sign the session out.
3. Confirm the app’s `session` rows for that user are gone.
4. Within `AUTH_COOKIE_CACHE_SECONDS`, reload `/accounts` and confirm it redirects to `/login`.

## Implementation plan

Seven milestones, each ending in something you can click through. M7 is optional.

### M1: Scaffold

- [ ] Add `compose.yaml` from Configuration and run `podman compose up -d`.
- [ ] Create `.env.local` with the variables from Configuration.
- [ ] Install `better-auth`, `pg`, `jose` and `server-only`, and pin the `better-auth` version.

### M2: Verify the Keycloak client

- [x] Confirm the two `127.0.0.1:3000` URIs from Configuration were added to `admin-ui`.
- [ ] Check the rest of `admin-ui` against the settings table in Configuration.
- [x] Open `https://keycloak.example.com/realms/Example/.well-known/openid-configuration` and confirm it loads.
- [x] Turn on Client authentication on `admin-ui` (see Configuration for what it affects).
- [x] Copy the client secret from the client’s Credentials tab into `KEYCLOAK_CLIENT_SECRET` in `.env.local`.
- [x] Confirm the upstream identity provider’s alias under Identity providers in the `Example` realm: it is `corp-idp` (display name “Corporate SSO”), and the realm already sends sign-in there without the hint.

### M3: Sign-in and sessions

- [x] Write `lib/db.ts` (one shared `pg` Pool) and `lib/session-config.ts`.
- [x] Write `lib/auth.ts`: the shared pool, `emailAndPassword` off, the `session` block from Configuration, `genericOAuth` with `{ ...keycloak({ clientId, clientSecret, issuer, scopes: ["openid", "profile", "email", "admin-api"] }), authorizationUrlParams: { kc_idp_hint } }`, and `nextCookies()`. Spread the helper’s result: `keycloak()` does not pass `authorizationUrlParams` through. Leave `pkce` at its default (on).
- [x] Add `app/api/auth/[...all]/route.ts` with `toNextJsHandler(auth)`.
- [x] Create the tables with `pnpm auth:migrate` (`scripts/migrate.mts`). Better Auth 1.7 ships no CLI and `@better-auth/cli` is still at 1.4, so the script calls the installed version’s `getMigrations()`. It creates `user`, `session`, `account` and `verification`; Better Auth keeps sign-in state in `verification`.
- [x] Write `lib/auth-client.ts` and a login page that calls `authClient.signIn.social({ provider: "keycloak" })`.
- [x] Add a sign-out button that calls `authClient.signOut()`.
- [x] Sign in once; confirm a row each in `user`, `account` and `session`, and that `account.accountId` is Keycloak’s `sub`.

### M4: Protected routes

- [x] `proxy.ts`: redirect to `/login` when `getSessionCookie()` finds no cookie. Exclude `/login`, `/api/auth/*`, `/api/backchannel-logout` and static assets from the matcher. `/` redirects to `/accounts` (`next.config.ts`).
- [x] `lib/session.ts`: `requireSession()` as in Configuration, including the maximum-lifetime check.
- [x] Call `requireSession()` in every protected page, inside its `<Suspense>` boundary, and at the top of every Server Action. A check in `app/(protected)/layout.tsx` alone doesn’t protect the pages below it: Next.js doesn’t re-run a layout on client navigation, and a layout doesn’t stop its child segments from rendering. The layout calls it only for the user menu. With Cache Components on, every session read must sit inside `<Suspense>`.

### M5: Calls to Go

- [x] Write `lib/go.ts`: `goFetch()` as in Go API contract. Its token comes from `auth.api.getAccessToken()`, which refreshes an expired token. In Better Auth 1.7 that call takes the Better Auth account’s `id` (`{ accountId }`), not `providerId`, so look the Keycloak account up with `auth.api.listUserAccounts()` first.
- [x] `/accounts` (Server Component) lists `GET /accounts`.
- [x] `/accounts/[id]` (Server Component) shows `GET /accounts/{id}` and keeps its `ETag` for the delete form.
- [x] `/accounts/new` submits `createAccount()`, which calls `POST /accounts`, revalidates the list and opens the new account.
- [x] `deleteAccount()` calls `DELETE /accounts/{id}` with `If-Match`; a 412 shows the conflict message. The Go API has no update endpoint, so to test a stale ETag, bump the account’s `version` in the Go database (`update accounts set version = version + 1 where id = …`) while its page is open.
- [x] Add `app/api/go/[...path]/route.ts`: path allowlist, `Origin` check on writes, ETag headers passed both ways.
- [x] `/client-demo` fetches `/api/go/accounts` from a client component, then refetches one account with `If-None-Match` and shows the 304.

### M6: Refresh, lifetimes and sign-out

- [x] Stay on `/accounts` past the realm’s access token lifespan (5 minutes); confirm calls still work and `account.accessTokenExpiresAt` moved forward (refresh). Keycloak also returns a new refresh token.
- [x] Set `AUTH_SESSION_IDLE_SECONDS=120` (with `AUTH_SESSION_UPDATE_AGE_SECONDS=30`; see Session lifetimes), sign in again so the new session gets it, stay idle past 2 minutes, and confirm the next page load goes to `/login`.
- [x] Set `AUTH_SESSION_MAX_SECONDS=300`, stay active past 5 minutes, and confirm the same; `requireSession()` also deletes the session row. To shorten the wait, move `session.createdAt` back, then wait past `AUTH_COOKIE_CACHE_SECONDS`, because the cookie cache holds the old `createdAt`.
- [x] Confirm sign-out lands on Keycloak’s end-session endpoint and back on `/login`. To check the Keycloak session ended, send the old refresh token to the token endpoint: Keycloak answers `invalid_grant`, “Session not active”. Signing in again can still skip the password, because the upstream identity provider's session survives.
- [x] Make the next refresh fail and confirm the app sends the user to `/login`. Disabling the user in Keycloak does it; so does setting `account.refreshToken` to a bad value and `accessTokenExpiresAt` to the past, which was the test run. The app session row stays until it expires; signing in again replaces the tokens.

### M7 (optional): Back-channel logout

- [x] Add `app/api/backchannel-logout/route.ts` from Back-channel logout. A database failure answers 500, not 400, so Keycloak sees that the logout didn’t happen. Checked locally: `GET` is 405, and a missing, malformed or forged-signature token is 400 and deletes nothing. A fresh Keycloak ID token passes the signature, issuer, audience and age checks, then is 400 for lacking the logout event.
- [ ] Run the app on a dev host or HTTPS tunnel that Keycloak can reach.
- [ ] Set the Backchannel logout URL on `admin-ui` to that host, or ask a realm admin to.
- [ ] Run the four test steps under Back-channel logout.

## Acceptance criteria

The prototype is done when every check below passes on a fresh browser profile.

- [ ] Visiting `/accounts` signed out redirects to `/login`.
- [ ] “Sign in” goes straight to the corp-idp login page, not Keycloak’s.
- [ ] `/accounts` lists the accounts from `GET /accounts`.
- [ ] Creating an account from `/accounts/new` adds it to the list.
- [ ] Deleting from `/accounts/{id}` with the current ETag succeeds and the list updates.
- [ ] Deleting with a stale ETag (the account changed after the page loaded) shows the conflict message and deletes nothing.
- [ ] `/client-demo` lists the same accounts through `/api/go/accounts`, and refetching an unchanged account returns 304.
- [ ] The proxy route rejects paths outside `/accounts` and cross-origin writes.
- [ ] No Keycloak token reaches the browser: none in local storage, script-readable cookies or any network response.
- [ ] Calls to Go keep working past the access token’s lifetime (refresh works).
- [ ] Short idle and maximum lifetimes set through environment variables each end the session.
- [ ] Sign-out ends the Keycloak session; signing in again asks for credentials at corp-idp, or reuses its session by design.
- [ ] Optional (M7): signing the user out in the Keycloak admin console ends their app session within `AUTH_COOKIE_CACHE_SECONDS`.

## Open questions

Answered from the Go code in `go-api` (see Go API contract):

- ~~When `If-Match` is built from a body’s `version`, does Go expect it bare or quoted?~~ Quoted, `"3"`, exactly like the `ETag` header. A bare `3` is a 412.
- ~~Which status does Go return for a version mismatch and for a missing `If-Match`?~~ 412 and 428, as assumed.

Optional, back-channel only:

- Which dev host or tunnel will Keycloak reach, and who can set the Backchannel logout URL?

## Sources

- [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html#Backchannel): logout token format and validation
- [Auth0: OIDC Back-Channel Logout](https://auth0.com/docs/authenticate/login/logout/back-channel-logout.md): reference handler using `jose`, 200 and 400 responses
- [Better Auth 1.4 release notes](https://better-auth.com/blog/1-4): `keycloak()` helper, cookie cache, CLI migrations
- [Better Auth: Generic OAuth plugin](https://www.better-auth.com/docs/plugins/generic-oauth): `authorizationUrlParams`, callback route, RP-initiated logout
