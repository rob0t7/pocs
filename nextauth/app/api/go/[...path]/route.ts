import { auth } from "@/lib/auth";
import { goFetch } from "@/lib/go";

// Lets client components call Go through this server, which adds the user's Keycloak token.
// The browser never sees the token. Only the /accounts endpoints are reachable.
const ALLOWED = /^\/accounts(\/[^/]+)?$/;
const REQUEST_HEADERS = ["content-type", "if-match", "if-none-match"];
const RESPONSE_HEADERS = ["content-type", "etag"];

const pick = (from: Headers, names: string[]) =>
  Object.fromEntries(names.flatMap((n) => (from.get(n) ? [[n, from.get(n)!]] : [])));

const problem = (status: number, detail: string) =>
  Response.json(
    { type: "about:blank", status, detail },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );

async function handle(req: Request, ctx: RouteContext<"/api/go/[...path]">) {
  const { path: segments } = await ctx.params;
  const path = "/" + segments.map(encodeURIComponent).join("/");
  if (!ALLOWED.test(path)) return problem(404, "not a proxied path");

  // Writes must come from this app's own pages: a cross-site form or script can't use the
  // session cookie to change data.
  if (req.method !== "GET" && req.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin) {
    return problem(403, "cross-origin write refused");
  }

  // The real session check: the proxy's cookie check is only optimistic.
  if (!(await auth.api.getSession({ headers: req.headers }))) {
    return problem(401, "not signed in");
  }

  const body = req.method === "GET" ? undefined : await req.text();
  const res = await goFetch(path, {
    method: req.method,
    headers: pick(req.headers, REQUEST_HEADERS),
    body,
  });
  return new Response(res.status === 304 || res.status === 204 ? null : res.body, {
    status: res.status,
    headers: pick(res.headers, RESPONSE_HEADERS),
  });
}

export { handle as GET, handle as POST, handle as DELETE };
