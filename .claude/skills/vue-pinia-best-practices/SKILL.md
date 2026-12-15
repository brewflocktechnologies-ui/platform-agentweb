---
name: vue-pinia-best-practices
description: Use when adding or changing a Pinia store in platform-agentweb, when a value taken from a store stops updating the screen, when "getActivePinia was called" or a missing-Pinia error appears, when deciding whether something belongs in a store at all, or when persisting store state.
license: MIT
---

# Pinia in this app

`pinia` `^4.1`, setup stores only (`defineStore('name', () => { ... })`), in `src/stores`. From the vuejs-ai `vue-pinia-best-practices` skill, cut down and adapted; **where a reference disagrees with the rules below, the rules below win.**

## What a store may hold here

| Yes                                                                                    | No                                                                                                       |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Who is signed in (`session.ts`)                                                        | Anything fetched from the server: that is TanStack Query (skill `adding-server-data`)                    |
| How the person arranged the screen: collapsed sidebar, inbox filter and sort (`ui.ts`) | Tokens, passwords or any secret. The reference examples keep an `authToken` in a store: do not copy that |
|                                                                                        | State only one component needs: keep it local                                                            |

A new store needs a reason. Most new state here is server data or local state.

## Rules

- Take refs from a store with `storeToRefs(store)`; destructuring the store directly loses reactivity. Actions can be destructured. See [pinia-store-destructuring-breaks-reactivity](reference/pinia-store-destructuring-breaks-reactivity.md).
- Call `useXStore()` inside `setup`, a hook, or a function that runs after the app has installed Pinia (the router guard in `src/router.ts` calls it inside `beforeEach`, not at module top level). Otherwise Pinia throws "getActivePinia was called" at start-up.
- Return every piece of state from a setup store, or devtools and plugins cannot see it. See [pinia-setup-store-return-all-state](reference/pinia-setup-store-return-all-state.md) (its server-rendering points and its option-store alternative do not apply here, and its example keeps an auth token in the store, which is forbidden).
- Persist through `readStored` and `writeStored` in `src/stores/storage.ts`, which never throw, with a `watch`. No persistence plugin.
- A store that calls `api` is the session store only. Signing out clears the query cache there.
- Stores are typed by inference; export the unions they use (`InboxFilter`, `InboxSort`).
- Tests: `setActivePinia(createPinia())` and `localStorage.clear()` in `beforeEach` (`tests/unit/stores.test.ts`).

## Source

- Origin: `skills/vue-pinia-best-practices` in <https://github.com/vuejs-ai/skills>, branch `main`, commit `198f0cd8f7f9c0a3d9b566ccc16de6677519ee78` (skill version 1.0.0), copied 2026-12-15.
- Licence: MIT, Copyright (c) 2025 hyf0, SerKo. Full text in `LICENSE` beside this file.
- Changes: `SKILL.md` rewritten for this app (what a store may hold, persistence, tests). Two of the six reference files are kept, unmodified; the no-active-Pinia (broken snippets and a bearer-token example), URL-state, "use Pinia for large apps" and method-binding references were left out.
