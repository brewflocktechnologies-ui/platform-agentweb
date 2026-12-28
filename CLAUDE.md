# platform-agentweb

The agent-facing web app of a multi-tenant customer support platform: a standalone Vue 3 single-page app.
`README.md` covers running it.

**Only the tenant registry has a backend.** With `VITE_BFF_BASE` set (`.env.example`), sign-in goes through the
backend-for-frontend (BFF) and the signed-in user and the tenant registry come from platform-core through it;
everything else is still JSON files. Without it, all data is mock and sign-in accepts anything. Nothing mocked is a security boundary. Say so wherever it matters; never present
mocked behaviour as real.

## Boundaries

- This repository stands alone: no monorepo, Nx, micro-frontends or Nuxt, and no imports from another app's
  source.
- The design system is a separate repository (`platform-vuenuxt-atomic-library`), installed from GitHub
  Packages. Changes to a component are made and released there.
- Do not change backend repositories or external services from work in this one.
- Use pnpm and keep `pnpm-lock.yaml` in step with `package.json`. Add a dependency only when nothing already
  installed does the job.

## Gates

Run `pnpm check` before committing, and `pnpm test:e2e` when a screen, route or style changes. `Jenkinsfile`
runs both, plus `pnpm audit --prod`. Report a gate as passing only if you ran it. Fix the cause of a failure;
do not disable a rule, skip a test or add `@ts-ignore` to get it green.

## Where code goes

| Folder           | Holds                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------- |
| `src/pages`      | One component per route: loading, error and empty states, and which features it shows |
| `src/features/*` | One folder per feature: connects its data to design system components                 |
| `src/queries`    | TanStack Query hooks and query keys                                                   |
| `src/api`        | The `Api` interface, its types, and the mock                                          |
| `src/stores`     | Pinia stores                                                                          |
| `src/styles`     | Theme tokens and the Brewflock skin                                                   |

Add a feature folder when there is something to put in it, not ahead of time. A feature does not import
another feature's files, except the shell, which composes the profile and notification menus. Rules that can
be written without Vue go in a plain `.ts` file with unit tests (see `features/inbox/inbox.ts`).

## Vue and TypeScript

- `<script setup lang="ts">` and the Composition API, with typed props, emits and models.
- `strict` and `noUncheckedIndexedAccess` stay on. No `any`, and no `as unknown as`.
- Load page components on demand in `src/router.ts`.
- Remove listeners, timers and subscriptions when the component or scope is disposed.

## Design system

- Build screens from `P*` components. The list, with props and accessibility notes, is
  `@brewflocktechnologies-ui/ui-kit/components.json`. **Read it before making a component**: the kit already
  has inbox, chat, composer, contact panel and layout components.
- Some screens use newer kit components that overlap older ones (`PConversationQueue` beside
  `PConversationList`, for example). That keeps the prototype's look, which the product owner chose. Keep
  using them, and do not add further overlapping components.
- A missing piece of interface is added to the library first, composed from its own parts (atoms, molecules,
  organisms, templates, each using only the layers below), then used here. Business rules, data fetching and
  page wording stay in the app.
- Import Nuxt UI only in `src/main.ts`. No `ui` prop, palette classes or hard-coded colours in components.
  `eslint-plugin-ds` enforces these.
- The Brewflock look lives in `src/styles`: colours and tokens in `theme.css`, component styling in
  `controls.css` through `[data-part~='name']` (use `~=`: a part can have several names). `controls.css`
  also reaches some Nuxt UI `data-slot`s, which the library's own rules advise against and an upgrade can
  break. Do not add more; ask for a `data-part` or variant in the library instead.

## Data and state

- Server data lives in TanStack Query and is never copied into Pinia. Pinia holds the session and how the
  screen is arranged.
- Components get data through hooks in `src/queries`. Only those hooks and the session store call `api`.
- Every query key is defined in `src/queries/keys.ts` or built with its `scoped(tenantId, ...)` helper. Data that
  belongs to a tenant uses `scoped`, so its id is in every key and the keys start with `tenant`.
- Signing out clears the query cache (`src/queries/client.ts`). Switching tenant removes the `tenant`-prefixed part of
  it (`src/stores/tenant.ts`); never `clear()` on a switch, it strands screens that are mounted.
- **Tenant context.** The tenant store holds only the chosen tenant id (its one stored value, `bf-tenant`). The HTTP
  client (`src/api/httpCore.ts`, option `tenant: true`) is the only place that sets `X-Tenant-ID`. `useActiveTenant()`
  gives the tenant, the person's role in it and `can(permission)` (`src/api/permissions.ts`, mirroring the platform-core
  role seeds); it only decides what to show, the server checks every call and a 403 is explained. Tenant screens wrap
  their content in `<TenantGate>` and are `enabled` only while a tenant is active.
- The API is split into areas under `src/api/areas` (`team`, `orgs`, `plan`): each has its types, its HTTP calls and a
  mock (`*.mock.ts`) that answers for the selected tenant through `src/api/mock/world.ts`.
- Every screen that loads data handles loading, error and empty.
- A new server call starts as a method on `Api` with types, implemented in the mock. Do not invent production
  endpoints: the real client follows the backend's OpenAPI contract when there is one.

## Realtime and streaming

- **Chat live updates are built** (`src/realtime`): `connection.ts` is the one adapter (Centrifugo SDK, the channels are in the
  token from `POST /agents/me/realtime/token`), `events.ts` validates and de-duplicates, `useRealtime.ts` shares one
  connection between the Inbox and the supervisor page (supervisors get `queue.changed` only). An event only says that something changed: it invalidates the
  tenant's `chatwork`/`chatsupervise` queries and REST gives the data. While live, polling slows to a 30 s safety net
  (`pollEvery`); when the connection is down or the person has no channels, polling is as before. The mock answers with
  an in-page bus (`api/mock/localBus.ts`). Not built: AI streaming.

- Realtime goes through Centrifugo's official SDK behind one adapter. Components never open a socket.
- Validate each event, drop duplicates and out-of-order ones, update the query cache, and unsubscribe on
  leaving.
- Stream AI text with `fetch` or SSE and cancel stale streams with `AbortController`. Streamed text is not a
  sent message until the server has stored it.

## Security

- No secrets, tokens or signing keys in the source, the build or `localStorage`. The registry token belongs in
  `~/.npmrc`, never in this repository. Both GitHub repositories are public.
- Never store a password, and never prefill one.
- Show customer text as text. No `v-html` without sanitising.
- Sign-in goes through the BFF (`/bff`, same origin as the app; contract in `src/api/bff.ts`). The person only
  ever sees this app's own form, never Keycloak. The browser holds **no token at all**: the BFF keeps them and
  sets an HttpOnly session cookie that the app never reads. Nothing about the person goes to `localStorage`,
  `sessionStorage` or Pinia in real mode; a reload asks `GET /bff/session`. Writes (login and logout too) send the
  `XSRF-TOKEN` cookie's value in `X-XSRF-TOKEN` (double-submit CSRF). Data calls go to `/bff/api/**`, which the BFF
  proxies to platform-core. A 401 from it means the session ended: the app clears its state and query cache and
  shows the sign-in page. Do not add token handling anywhere.

## Tests

- Logic and stores: Vitest in `tests/unit`. A bug fix starts with a test that fails.
- User journeys: Playwright in `tests/e2e`, against the production build, with no live accounts or AI
  providers. A new screen is added to `a11y.spec.ts` in light and dark.
- Component behaviour is tested in the library, with the component.

## Skills

Skills live in the central `platform-skills` plugin ([brewflocktechnologies-ui/platform-skills](https://github.com/brewflocktechnologies-ui/platform-skills)), not in this repository. Load it with `claude --plugin-dir <your clone>`, or set `CLAUDE_CODE_PLUGIN_DIRS` to the clone. Invoke a skill as `platform-skills:<name>`. The rules above stay the source of truth; a skill adds the steps.

| Skill                        | Use it when                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| `using-ui-kit`               | Building or styling any interface; a `ds/*` rule fails; the kit lacks something       |
| `adding-a-screen`            | A new page, route, feature folder, dialog or navigation entry                         |
| `adding-server-data`         | New data or actions: `Api`, mock, query hooks, keys, stores; wiring a real backend    |
| `testing-agentweb`           | Vitest and Playwright tests; a failing gate                                           |
| `writing-typescript`         | Strict-mode errors, casts, types for API data                                         |
| `chat-realtime`              | Live connection, heartbeat, offer cards, thread history                               |
| `tanstack-vue-query`         | Query and mutation behaviour in Vue (derived from a community skill)                  |
| `vue-pinia-best-practices`   | Stores: what belongs in one, reactivity, persistence (adapted from vuejs-ai)          |
| `nuxt-ui`                    | What sits under a `P*` wrapper, and its API (adapted from the official Nuxt UI skill) |
| `vue-best-practices`         | Component and composable design, reactivity (adapted from vuejs-ai)                   |
| `vue-testing-best-practices` | Flaky, brittle or teleport-related Vue tests (adapted from vuejs-ai)                  |

The last five are adapted from published MIT-licensed skills; their source and licence are kept with them in the central repository.
