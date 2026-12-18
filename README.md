# Proof of Concepts

This repository houses multiple POCs that are used to explore different software patterns and ideas.

## Projects

| Project | Description |
| --- | --- |
| [nextauth](./nextauth) | A Next.js (App Router) app that signs users in through Keycloak with Better Auth, keeps sessions in Postgres, and calls a Go API with the user's access token, including ETag/`If-Match` optimistic locking, token refresh, session lifetimes and back-channel logout. See its [prototype spec](./nextauth/Prototype%20spec%20Next.js%20+%20Better%20Auth%20+%20Keycloak%20+%20Go.md). |
