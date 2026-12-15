---
name: using-ui-kit
description: Use when building or changing any interface in platform-agentweb, choosing a component, styling one, when a ds/* ESLint rule fails, when a screen needs something the kit does not have, when upgrading @brewflocktechnologies-ui packages, or when pnpm install fails with 401 or 404 for the @brewflocktechnologies-ui scope.
---

# Building screens from the design system

Screens are built from `P*` components of `@brewflocktechnologies-ui/ui-kit` (0.2.0), which wrap Nuxt UI v4. This app owns data, routes, page wording and the Brewflock skin. It does not own components.

## Before writing markup

1. Read `node_modules/@brewflocktechnologies-ui/ui-kit/dist/components.json`. It lists every component with its props, events, tokens, when to use it and its keyboard map. The kit already has the inbox, chat, composer, contact panel, dialogs, tables and layouts.
2. A wrapper (`PButton`, `PInput`, `PBadge`, `PTable`, ...) takes exactly the props and slots of the Nuxt UI component it wraps (the `wraps` field). For those, skill `nuxt-ui` and the Nuxt UI docs apply.
3. Import by name from the package. Components are not registered globally: the kit's `PlatformUI` plugin is left out on purpose because it bundles every component.

   ```vue
   <script setup lang="ts">
   import {
     PButton,
     PFormField,
     announce,
     usePlatformToast,
   } from '@brewflocktechnologies-ui/ui-kit'
   </script>
   ```

## Rules the linter enforces (`eslint-plugin-ds`, `configs.app`)

| Not this                                                               | Instead                                                                                   |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `import ... from '@nuxt/ui'` or `<UButton>` anywhere but `src/main.ts` | The `P*` component                                                                        |
| The `ui` prop, `app.config` overrides                                  | A variant or `data-part` added in the library                                             |
| `bg-red-500`, hex or `rgb()` colours, `rounded-[7px]` in a component   | Semantic utilities (`bg-elevated`, `text-muted`) or a token (`var(--p-color-text-muted)`) |
| A hand-made `<button>`, `<input>` or dialog                            | The kit component                                                                         |
| A deprecated kit component                                             | The replacement the rule names                                                            |

Do not disable a rule to get green. A real exception needs `// eslint-disable-next-line ds/<rule> -- ds-exception: #<issue> <reason>` and the design system owner's approval.

## The Brewflock skin

The kit looks like stock Nuxt UI; the brand look is applied here, in `src/styles`:

- `theme.css`: colours and tokens. `controls.css`: component styling.
- Kit components mark their pieces with `data-part`. Style those, and match with `~=` because a part can carry several names: `[data-part~='primary-action']`.
- `bf-*` classes go on a single `P*` control (`class="bf-btn bf-btn-primary"`).
- `controls.css` already reaches a few Nuxt UI `data-slot`s. A Nuxt UI upgrade can break those. **Do not add more**: ask for a `data-part` or a variant in the library.
- Page layout (grids, spacing) is scoped CSS in the page or feature.

## Wording and announcements

- Announce a change with `announce(text)`; never add `aria-live`. Page changes are already announced in `src/App.vue`.
- Toasts: `usePlatformToast().notify({ title, description })`.
- Sentence case, no exclamation marks. A control with nothing behind it says so ("Coming soon"), it does not pretend to work.

## When the kit lacks something

Do not build a look-alike here. The piece is added to the library repository (`platform-vuenuxt-atomic-library`) on its own branch and pull request, released, then used here. Say so and stop at the boundary if the task only covers this repository. Known overlaps (`PConversationQueue` beside `PConversationList`) are deliberate: keep using what a screen already uses.

## Upgrading the kit

1. Change the pinned versions of `ui-kit`, `ui-tokens` and `eslint-plugin-ds` in `package.json` together, then `pnpm install`.
2. Run `pnpm check` and `pnpm test:e2e`. Alpha components may have changed props: read the kit's `CHANGELOG.md` in `node_modules`.
3. Re-check every `data-slot` selector in `controls.css` when `@nuxt/ui` changes.

## Install fails with 401 or 404

The packages come from GitHub Packages, which needs a token even to read. The developer adds `//npm.pkg.github.com/:_authToken=<token>` (scope `read:packages`) to their own `~/.npmrc`. Never write a token into this repository, a command line or a reply: `.npmrc` here holds only the registry line.
