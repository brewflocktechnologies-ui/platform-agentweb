---
name: nuxt-ui
description: Use when you need the props, slots, events or keyboard behaviour of the Nuxt UI v4 component behind a P* wrapper (PButton, PInput, PSelect, PTable, PModal, PTabs and the like), when picking between similar components, when building a form, table or overlay, when choosing an icon name, or when a Nuxt UI upgrade changes how a screen looks.
license: MIT
---

# Nuxt UI v4 in this app

`@nuxt/ui` `^4.13.2` (Reka UI, Tailwind CSS 4, Tailwind Variants) runs here in **plain Vue with Vite, without Nuxt**. It is set up once, in `vite.config.ts` and `src/main.ts`, and app code never touches it directly: screens use `P*` components from the kit (skill `using-ui-kit`).

So this skill is for understanding what sits under a wrapper. A kit wrapper passes every prop, slot and event straight to its Nuxt UI component, so `PButton` takes what `UButton` takes. It is the official Nuxt UI skill, cut down and adapted.

## What is different here

| Nuxt UI's own advice (docs and examples)                                           | In this app                                                                                                        |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `<UButton>`, `<UModal>` in templates                                               | `PButton`, `PModal` imported from `@brewflocktechnologies-ui/ui-kit`. `@nuxt/ui` is imported only in `src/main.ts` |
| Customise with the `ui` prop, `class` overrides or `app.config`                    | Never (lint error). Skin through `data-part` in `src/styles/controls.css`                                          |
| Brand through Nuxt UI theme config                                                 | CSS variables in `src/styles/theme.css`                                                                            |
| `useToast()`                                                                       | `usePlatformToast().notify()` from the kit                                                                         |
| `useFetch`, `useAsyncData`, `definePageMeta`, `NuxtLink`, `navigateTo`, `useState` | Not available. Data goes through TanStack Query (skill `adding-server-data`), navigation through `vue-router`      |
| A component the kit does not wrap                                                  | Not used here until the library adds it                                                                            |

Still true here:

1. `UApp` wraps the app (in `src/main.ts`); toasts, tooltips and overlays depend on it.
2. Semantic colours only: `text-default`, `text-muted`, `bg-elevated`, `border-default`.
3. Icons are `i-lucide-{name}`: `@iconify-json/lucide` is installed, so they are bundled and need no network. Another collection needs its `@iconify-json/*` package first.

## Looking up a component's API

1. The kit's `node_modules/@brewflocktechnologies-ui/ui-kit/dist/components.json`: the `wraps` field names the Nuxt UI component, and wrappers list its props.
2. The installed source: `node_modules/@nuxt/ui/dist/runtime/components/<Name>.vue`. It is the exact version in use.
3. The docs as markdown: `https://ui.nuxt.com/raw/docs/components/<name>.md`, index `https://ui.nuxt.com/llms.txt`.
4. The Nuxt UI MCP server (`https://ui.nuxt.com/mcp`), if the developer has added it. Do not add it yourself.

The docs follow the latest release: check against the installed version.

## Choosing between similar components

| Need                                     | Use                                                |
| ---------------------------------------- | -------------------------------------------------- |
| A blocking decision or short form        | `PModal` / `PFormDialog`                           |
| A side panel that keeps the page in view | `PSlideover`                                       |
| A small anchored panel                   | `PPopover`; a hint on hover or focus is `PTooltip` |
| Feedback after an action                 | A toast (`usePlatformToast`)                       |
| A message that stays with the content    | `PAlert`                                           |
| Nothing to show, or loading failed       | `PEmptyState`                                      |
| A few exclusive views                    | `PTabs`                                            |

Check each name in `components.json` first: the kit decides what exists.

## Source

- Origin: `skills/nuxt-ui` in <https://github.com/nuxt/ui>, branch `v4`, commit `5ae19904d6bc81ff0eb1edbc516cdd8e161c1074`, copied 2026-12-15.
- Licence: MIT, Copyright (c) 2023 Nuxt. Full text in `LICENSE.md` beside this file.
- Changes: `SKILL.md` rewritten for this app (plain Vue, kit components instead of `U*`, the app's styling rules, API lookup order, no instruction to rely on the MCP server). Installation section and all reference files removed: they are written for `U*` components used directly, with the `ui` prop and Nuxt-only APIs, none of which app code here may use. The selection table above is this app's own.
