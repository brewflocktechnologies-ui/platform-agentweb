---
name: adding-a-screen
description: Use when adding or changing a page, route, feature folder, dialog or navigation entry in platform-agentweb, when a page title is not announced or focus is lost after navigation, or when deciding whether code belongs in pages, features, components or the library.
---

# Adding a screen

## Where each part goes

| Part                                                            | Place                                                                             |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| The route                                                       | `src/router.ts`, loaded on demand: `component: () => import('./pages/XPage.vue')` |
| The page: which features it shows, and loading, error and empty | `src/pages/XPage.vue`                                                             |
| Connecting data to kit components                               | `src/features/<feature>/`                                                         |
| Rules that need no Vue (filtering, sorting, labels)             | A plain `.ts` file in the feature, with unit tests                                |
| Something two features share                                    | `src/components`, `src/composables`, `src/utils`                                  |
| A reusable piece of interface                                   | The library, not here (skill `using-ui-kit`)                                      |

A feature does not import another feature's files. The shell is the one exception: it composes the profile and notification menus. Create a feature folder when there is something to put in it.

## Steps

1. **Route.** Add it under the workspace route in `src/router.ts` with `meta: { title: '...' }`. Signed-in pages inherit `requiresAuth` from the parent. `meta.title` drives the document title, the screen-reader announcement and the focus move to the main area (`src/App.vue`): a route without it is silent to a screen reader.
2. **Navigation.** Add the entry where the sidebar is built (`src/features/shell/AppSidebar.vue`).
3. **Data.** Skill `adding-server-data`. The page takes data only from hooks in `src/queries`.
4. **Page.** Follow `src/pages/AgentsPage.vue`:
   - `<section class="screen-page">` with a `PPageHeader`.
   - Error first (`LoadError` with retry), then pending (`role="status"`, an `sr-only` label, `PSkeleton`s shaped like the content), then data, with an empty state (`PEmptyState`) when the list is empty.
   - Lists are real lists (`<ul>`, `<li>`) or a `PTable`.
5. **Vue.** `<script setup lang="ts">`; typed `defineProps`, `defineEmits`, `defineModel` (a dialog's open state is `defineModel<boolean>('open', { required: true })`). `strict` and `noUncheckedIndexedAccess` are on: no `any`, no `as unknown as`, no `@ts-ignore`. Remove listeners, timers and subscriptions on unmount.
6. **Small screens.** The sidebar becomes a drawer and multi-pane pages show one pane at a time; `src/composables/useIsNarrow.ts` gives the breakpoint.
7. **Unfinished controls** say so with a toast; they never fake a result.
8. **Tests.** Skill `testing-agentweb`: add the screen to `tests/e2e/a11y.spec.ts` in light and dark, and a journey spec.

## Verify

```powershell
pnpm check
pnpm test:e2e
```

Report a gate as passing only if it ran.
