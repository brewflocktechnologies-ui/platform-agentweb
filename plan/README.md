# Brewflock dashboard: implementation plan

Build the prototype in `DESIGNS/Dashboard(N)` as a Vue app in `FE/APPS`, using the Brewflock design system.

**Status: all nine steps are built. See the [README](../README.md) for how to run and check the app.**

## Stack

Yours: **Vue 3, TypeScript, Pinia, TanStack Query**, with **`@brewflocktechnologies-ui/ui-kit`** components.

Required by the kit, so included: Vite, Vue Router, Tailwind CSS v4, Nuxt UI v4 (works without Nuxt), Lucide icon data.

Recommended, development only: ESLint with the kit's `eslint-plugin-ds`, Prettier, Vitest, Playwright.

Left out unless you ask: PrimeVue, Axios, VeeValidate, Zod, Husky, lint-staged, Storybook.

## Please decide

Each has a recommendation. The steps below assume it.

| # | Question | Recommendation | If you choose otherwise |
|---|----------|----------------|-------------------------|
| D1 | The kit is meant to look like stock Nuxt UI (green, system font). The design is crimson `#B00020`, Brewflock Sans, pill inputs. The kit's theming rejects red. Which wins? | **The design.** Override CSS variables in the app, plus a small override file. This knowingly breaks the kit's "do not style around it" rule. | Keep the kit's look. Layout and content match, colours, fonts and shapes do not. |
| D2 | The kit has no card, table, tabs, modal, popover, nav menu, breadcrumb, separator, slideover or plain chat bubble. Where do they come from? | **Add 10 thin wrappers to the library** (Step 03) and publish a new version. | Wrap Nuxt UI inside the app. Faster, but not "design system only". |
| D3 | The kit's conversation list, thread and composer look different from the design. | **Compose the inbox from kit atoms and wrappers** so it matches. | Use the kit organisms. More features, different look. |
| D4 | Is there a backend or API? | **Decided: not for now.** Dummy data in JSON files, read through a mock API behind TanStack Query. | Nothing to decide. |
| D5 | On a phone the prototype's workspace is broken (see `reference/13-ai-agents-mobile.png`). | **Fix it**: sidebar becomes a drawer, inbox shows one pane at a time. Desktop is unchanged. | Copy the prototype as is. |

## What I need from you

1. A GitHub token with `read:packages`, added to your own `~/.npmrc` (this machine has none). Do not paste it in chat. Until then the app can use locally packed tarballs (Step 01).
2. For D2: permission to change the library repo, and to push and publish when it is ready.

## Steps

| Step | File | Result | Depends on | Rough size |
|------|------|--------|------------|------------|
| 00 | [Analysis](00-analysis.md) | What the design and library contain, and the gaps | | done |
| 01 | [Project setup](01-setup.md) | App runs and renders one kit button | | 0.5 day |
| 02 | [Theme](02-theme.md) | Design colours, fonts, radii, dark mode | 01, D1 | 1 day |
| 03 | [Library wrappers](03-library-components.md) | 10 new `P*` components | D2 | 1 day |
| 04 | [Data and state](04-data-and-state.md) | Types, JSON dummy data, mock API, queries, stores | 01 | 0.5 day |
| 05 | [App shell](05-app-shell.md) | Sidebar, topbar, notifications, profile menu | 02, 03, 04 | 1.5 days |
| 06 | [Login and sign up](06-auth.md) | Auth screen with the sliding card | 02, 03 | 1 day |
| 07 | [AI Agents and Human Agents](07-agents-and-people.md) | Both pages | 05 | 1 day |
| 08 | [Inbox](08-inbox.md) | Three-pane inbox | 05 | 1.5 days |
| 09 | [Verification](09-verification.md) | Side-by-side match, tests, mobile, accessibility | all | 1 day |

About 9 working days in total. These are estimates, not measurements.

Order: 01, then 02, 03 and 04 (independent of each other), then 05, 06, 07, 08, 09. Each step ends with a check that must pass before the next starts.

## Not yet verified

- That version `0.1.0` of the packages is actually on GitHub Packages. I could not check without a token.
- The theme overrides. I read the Nuxt UI and kit source but have not run them. Step 02 starts with a short trial.
