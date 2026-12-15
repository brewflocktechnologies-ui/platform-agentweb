---
name: adding-server-data
description: Use when a screen needs new data or a new action in platform-agentweb, when adding or changing an Api method, mock data, a TanStack Query hook, a query key or a Pinia store, when wiring a real backend, sign-in, tokens or the tenant header, or when stale or another person's data shows after sign-out.
---

# Server data, state and the API seam

**There is no backend here yet.** `src/api/index.ts` exports a mock built from JSON files, and sign-in accepts anything. Never describe mocked behaviour as real.

## The path every piece of data takes

```
src/api/types.ts      the Api interface and its types
src/api/mock/         the only implementation, served from src/api/mock/data/*.json
src/queries/keys.ts   every query key
src/queries/<area>.ts TanStack Query hooks: the only callers of api (plus the session store)
src/features, pages   use the hooks; never import api
```

## Adding a read or an action

1. Add the method and its types to `Api` in `src/api/types.ts`. Times are epoch milliseconds, ids are strings.
2. Implement it in `src/api/mock/index.ts`; add data under `src/api/mock/data`. Return copies (`reply()`), never the stored object.
3. Add the key to `src/queries/keys.ts`. A key that depends on an id is a function: `messages: (conversationId: string) => ['messages', conversationId] as const`.
4. Add the hook in `src/queries/<area>.ts`:
   - Reactive input is `MaybeRefOrGetter`, the key is a `computed`, and `enabled` guards a missing id (see `useMessagesQuery`).
   - A mutation invalidates every key it changes in `onSuccess` or `onSettled`.
   - Optimistic updates follow `useSendMessage`: cancel, snapshot, set, roll back in `onError`, invalidate in `onSettled`.
5. The screen handles loading, error and empty (`isPending`, `isError`, then data). Errors use `src/components/LoadError.vue` with a retry.
6. Tests: the mock in `tests/unit/api.test.ts`; rules without Vue in a plain `.ts` file with its own unit test (`features/inbox/inbox.ts`).

## Tenant data

Data that belongs to a tenant lives in an area under `src/api/areas`: add its method to the area's interface, its call to `create<Area>Http` with `{ tenant: true }` (the client adds `X-Tenant-ID`), its answer to `<area>.mock.ts` through `world.scoped` and `world.require`, its key as `scoped(tenantId, 'area', ...)`, and invalidate `scoped(tenantId, 'area')` after a change. Enable queries only while `useActiveTenant().hasTenant` is true.

## State rules

- Server data lives in TanStack Query only. Never copy it into Pinia or a `ref` that outlives the component.
- Pinia holds the session (`stores/session.ts`) and how the screen is arranged (`stores/ui.ts`). Persist through `stores/storage.ts`, which never throws.
- Signing out calls `queryClient.clear()`. Any future tenant or workspace switch must do the same, and the tenant id then goes into **every** query key, so one tenant's cached data can never be shown for another.
- Nothing secret in `localStorage`: no token, no password. In real mode the browser holds no token at all.

## Connecting the real backend (not built; do not improvise)

The seam is ready: a second implementation of `Api`, exported from `src/api/index.ts`. The screens do not change. Before writing it, these are decisions for the user, not for an agent:

- **Contract.** The core API's contract is `docs/openapi.yaml` in the `platform-core` repository. Do not invent endpoints, fields or error shapes: every call must exist there. Read it at the time, it changes. As of 2026-12-15 it has the signed-in user (`/api/v1/me`, `/me/tenants`, `/me/workspaces`) and workspace-scoped chat (`/api/v1/chat/workspaces/{workspaceId}/conversations`, `.../messages`, `.../inboxes`, queue and assignments), with lists shaped `{"items":[...]}`. It has nothing for this app's AI agents or KPIs. The mock's types were drawn from the prototype, not the contract, so `Api` types change to follow the contract, not the other way round.
- **Authentication.** Through the BFF (`src/api/bff.ts`, `VITE_BFF_BASE=/bff`, same origin). `POST /bff/login` with e-mail and password; the BFF keeps the tokens and sets an HttpOnly session cookie the app never reads. `GET /bff/session` restores the session on reload. Every write (and login/logout) sends the `XSRF-TOKEN` cookie value as `X-XSRF-TOKEN`. Data calls go to `/bff/api/**`, a transparent proxy of platform-core's `/api/**`; `src/api/http.ts` sends no `Authorization` header. A 401 (`SESSION_EXPIRED`) clears the session and query cache and shows the sign-in page.
- **Tenant.** The core API selects the tenant with the `X-Tenant-ID` header (a UUID) on tenant-scoped calls and checks membership on every call. The header is a selection, not a permission. It is set in one place (the real `Api` implementation, `src/api/http.ts`; the BFF passes `X-Tenant-ID` through), never per component.
- **Addresses.** Locally the API is behind the gateway at `http://api.platform.localhost`. The base URL comes from the environment (`import.meta.env.VITE_*`, with a committed `.env.example`), never a literal in code. Anything in a `VITE_*` variable ships to every browser, so it is never a secret.
- **Realtime and streaming:** the rules are in `CLAUDE.md`. Not built.

## Verify

```powershell
pnpm test
pnpm check
```
