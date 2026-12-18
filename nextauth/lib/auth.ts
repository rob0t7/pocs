import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth, keycloak } from "better-auth/plugins/generic-oauth";
import { pool } from "@/lib/db";
import { sessionConfig } from "@/lib/session-config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; see .env.local`);
  return value;
}

export const auth = betterAuth({
  // BETTER_AUTH_URL and BETTER_AUTH_SECRET are read from the environment.
  database: pool,
  emailAndPassword: { enabled: false },
  session: {
    expiresIn: sessionConfig.idle,
    updateAge: sessionConfig.updateAge,
    cookieCache: { enabled: sessionConfig.cookieCache > 0, maxAge: sessionConfig.cookieCache },
  },
  plugins: [
    genericOAuth({
      config: [
        {
          // keycloak() does not pass authorizationUrlParams through, so spread its result.
          // PKCE stays at its default (on); the client secret goes on the token request.
          ...keycloak({
            clientId: required("KEYCLOAK_CLIENT_ID"),
            clientSecret: required("KEYCLOAK_CLIENT_SECRET"),
            issuer: required("KEYCLOAK_ISSUER"),
            // admin-api is an Optional scope: without it the access token lacks the
            // audience Go requires.
            scopes: ["openid", "profile", "email", "admin-api"],
            postLogoutRedirectURI: "/login",
          }),
          authorizationUrlParams: { kc_idp_hint: required("KEYCLOAK_IDP_HINT") },
        },
      ],
    }),
    nextCookies(), // must be the last plugin
  ],
});
