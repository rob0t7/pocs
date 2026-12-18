// Session lifetimes, in seconds, from environment variables (see the spec's Configuration).
const seconds = (name: string, fallback: number) => Number(process.env[name] ?? fallback);

export const sessionConfig = {
  idle: seconds("AUTH_SESSION_IDLE_SECONDS", 30 * 60),
  max: seconds("AUTH_SESSION_MAX_SECONDS", 10 * 60 * 60),
  updateAge: seconds("AUTH_SESSION_UPDATE_AGE_SECONDS", 5 * 60),
  cookieCache: seconds("AUTH_COOKIE_CACHE_SECONDS", 60),
};
