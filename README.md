# platform-agentweb

The Brewflock support dashboard: sign-in, AI agents, human agents and a shared inbox. It is built from the
prototype in `DESIGNS/Dashboard(N)`, with components from the `@brewflocktechnologies-ui/ui-kit` design system.

Vue 3 · TypeScript · Pinia · TanStack Query · Vue Router · Nuxt UI (without Nuxt) · Tailwind 4 · Vite

**Only the tenant registry has a backend.** By default all data comes from JSON files and sign-in accepts anyone: a
stand-in, not a security boundary. To use platform-core, copy `.env.example` to `.env` and set `VITE_BFF_BASE=/bff`.
Sign-in then goes through the backend-for-frontend (BFF, repository `platform-bff`): the app shows its own form,
the browser holds no token, and the BFF sets an HttpOnly session cookie. The BFF must be on the app's origin: the
gateway routes `/bff` there, and `pnpm dev` proxies `/bff` to `BFF_DEV_TARGET` (default `http://localhost:8082`).
Open the app at `http://agentweb.platform.localhost` (run `pnpm dev --host 0.0.0.0`, which the gateway needs). The
platform-admin role shows the Tenants menu.

## Run it

You need Node 22.12 or later and pnpm 10.

```bash
pnpm install
pnpm dev
```

`pnpm install` needs a GitHub token on your machine: see [The design system packages](#the-design-system-packages).

## Check it

```bash
pnpm exec playwright install chromium   # once
pnpm check         # lint, unit and component tests, type check and build
pnpm lint
pnpm typecheck
pnpm test          # unit and component tests
pnpm test:e2e      # builds the app, then browser and accessibility tests (port 4173)
pnpm build
```

`Jenkinsfile` runs these on every branch, plus the browser tests and an audit of the shipped dependencies. It
does not deploy. Jenkins needs the Docker Pipeline plugin and a "Secret text" credential with the id
`github-packages-read`, holding a GitHub token with only `read:packages`.

## Where things are

| Path                       | What                                                       |
| -------------------------- | ---------------------------------------------------------- |
| `src/pages`, `src/layouts` | One file per screen, and the signed-in shell               |
| `src/features`             | Connects the app's data to design system components        |
| `src/api`                  | The `Api` interface and its mock                           |
| `src/api/mock/data`        | The dummy data, as JSON                                    |
| `src/queries`              | TanStack Query hooks: all server data goes through these   |
| `src/stores`               | Pinia: who is signed in, and how the screen is arranged    |
| `src/styles`               | `theme.css` (colours), `controls.css` (the Brewflock skin) |
| `tests/unit`, `tests/e2e`  | Vitest and Playwright                                      |
| `plan`                     | The plan, and design screenshots in `plan/reference`       |

To connect a real backend, write another implementation of `Api` (`src/api/types.ts`) and export it from
`src/api/index.ts`. The screens do not change. Changes made in the running app are lost on reload.

## What comes from the design system

The screens are built from `ui-kit` components: page headings, cards, the sidebar, top bar and menus, the sign-in
screens and the inbox. The app keeps the data, the routes, the page text and the Brewflock look.

The components carry no brand styling. Each one marks its pieces with `data-part`, and `src/styles/controls.css`
styles those. A part can have more than one name, so match it with `[data-part~='name']`, not `=`.

If a screen needs a new piece of interface, add it to the library first and use it from there.

## The design system packages

`ui-kit`, `ui-tokens` and `eslint-plugin-ds` are installed from GitHub Packages, which needs a token even to
read. Once per machine, create a classic GitHub token with only the `read:packages` scope and add this line to
`~/.npmrc` in your home folder:

```
//npm.pkg.github.com/:_authToken=YOUR_TOKEN
```

Never put a token in this repository. The `.npmrc` here only says which registry to use. A build server needs
its own token too.

The screen components are new and marked alpha, so their props may still change. To pick up a new release,
change the version numbers in `package.json`, run `pnpm install`, then all the checks above.

The lint rules from `eslint-plugin-ds` keep app code on the design system: no `ui` prop, no raw palette
classes or hard-coded colours, and no direct `@nuxt/ui` imports outside `main.ts`.

## Where it differs from the prototype

- Small screens work: the sidebar becomes a drawer and the inbox shows one pane at a time. Between 980px and
  1180px the inbox filters move behind a button.
- The "Remember me" checkbox uses the brand colour; the prototype had the browser's blue one.
- Passwords are never prefilled. Name and email are prefilled in development only.
- Buttons with nothing behind them say so (Configure, Forgot password, User Settings, Invite, Teams, Roles).
- "All caught up" has no exclamation mark: the design system's wording rules do not allow one.
- Added: a not-found page, loading and error states, a message for an empty agent name.
- Only Sarah Jenkins' messages came from the prototype. The other two threads are invented.

## Known problems in the kit (0.1.0)

- Installing the `PlatformUI` plugin bundles every component, so this app does not install it.
- `PErrorPage` puts its "Back" button outside its `<main>`. The accessibility test skips that one rule on the
  not-found page.
