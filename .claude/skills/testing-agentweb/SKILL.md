---
name: testing-agentweb
description: Use when writing or fixing a Vitest or Playwright test in platform-agentweb, when pnpm check, pnpm test or pnpm test:e2e fails, when a test cannot find a dialog or times out waiting for data, when an e2e test fails on a console warning or an axe violation, or before saying a change is tested.
---

# Testing platform-agentweb

| Layer                      | Tool                                    | Where                     | Covers                                                              |
| -------------------------- | --------------------------------------- | ------------------------- | ------------------------------------------------------------------- |
| Unit and component         | Vitest 5, `@vue/test-utils`, jsdom      | `tests/unit/**/*.test.ts` | Plain rules, the mock API, stores, a feature's behaviour            |
| Journeys and accessibility | Playwright 1.66, `@axe-core/playwright` | `tests/e2e/*.spec.ts`     | What a person does, in a real browser, against the production build |

How a kit component itself behaves is tested in the library, not here.

## Commands

```powershell
pnpm test                                  # unit and component
pnpm exec vitest run tests/unit/inbox.test.ts
pnpm exec playwright install chromium      # once per machine
pnpm test:e2e                              # builds, serves on 127.0.0.1:4173, runs desktop and mobile projects
pnpm exec playwright test tests/e2e/agents.spec.ts --project desktop
pnpm check                                 # lint, format check, unit tests, type check and build
```

`pnpm check` does not run the browser tests. Run `pnpm test:e2e` whenever a screen, route or style changes.

## Unit and component tests

- `tests/unit/setup.ts` already installs a memory router and the Nuxt UI plugin and unmounts after each test.
- A component that uses queries or stores needs both, fresh per test: `setActivePinia(createPinia())` in `beforeEach`, and `VueQueryPlugin` with a **new** `QueryClient` in `global.plugins` (see `tests/unit/components.test.ts`). Sharing a client leaks cached data between tests.
- The mock API answers on a timer. Wait for the screen with `vi.waitFor(...)`, not for one tick.
- Dialogs, menus and popovers are teleported to `document.body`: mount with `attachTo: document.body` and query `document`, not `wrapper`.
- Mock API tests pass `createMockApi({ delay: 0, now: () => FIXED })` so times are fixed.
- Stores: `localStorage.clear()` in `beforeEach`.
- jsdom has no layout. Anything that depends on size, scrolling or focus order is a browser test.

## Browser tests

- Import `test` and `expect` from `./fixtures`, never from `@playwright/test`. The fixture fails any test in which the browser logged an error **or a warning**. Fix the cause (a Vue warning is a bug); do not filter the message.
- `signIn(page)` from the fixtures signs in. The password it types is not a real one and none is needed.
- Find things the way a person does: `getByRole`, `getByLabel`, `getByText`. Use `[data-part=...]` only when there is no role or name. No CSS-class selectors, no `waitForTimeout`.
- A new screen, dialog or menu is added to `tests/e2e/a11y.spec.ts`, which scans in light and dark. A skipped axe rule needs a comment naming the known kit issue; do not skip one to get green.
- Phone layout is `tests/e2e/mobile.spec.ts` (the `mobile` project, Pixel 7).
- No live accounts, backends or AI providers.

## Rules

- A bug fix starts with a test that fails without the fix.
- Do not skip a test, disable a lint rule or add `@ts-ignore` to get a gate green.
- `Jenkinsfile` runs `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` and `pnpm audit --prod` in the Playwright container `v1.66.0`. The Playwright version in `package.json` and the container tag change together.
- Say which commands you ran and which you did not.
