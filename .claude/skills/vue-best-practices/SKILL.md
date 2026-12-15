---
name: vue-best-practices
description: Use when writing or reviewing a Vue single-file component or composable in platform-agentweb, when deciding where state lives or how components talk (props, events, v-model, slots, provide/inject), when a value stops being reactive or a watcher misfires, or when splitting a page or feature component that has grown.
license: MIT
---

# Vue 3 practices for this app

Vue `^3.5`, Composition API, `<script setup lang="ts">` only. No Options API, no JSX, no SSR, no Nuxt. This is the vuejs-ai `vue-best-practices` skill, cut down and adapted; **where a reference disagrees with `CLAUDE.md` or the skills here, this repository wins.**

## Principles

- One source of truth; derive the rest with `computed`.
- Props down, events up. `v-model` (`defineModel`) only for a real two-way contract, such as a dialog's `open`.
- Split by responsibility, not by line count. A single-use component or composable is fine when it hides real complexity.
- Side effects in watchers, with cleanup on unmount.

## Rules specific to this app

- **Where state lives is already decided.** Server data: TanStack Query, through hooks in `src/queries`. Session and screen arrangement: Pinia. Everything else: local to the component. The references' general advice on shared state does not override this (skills `adding-server-data`, `vue-pinia-best-practices`).
- Pages compose features and handle loading, error and empty; features connect data to kit components; rules without Vue go in a plain `.ts` file (skill `adding-a-screen`).
- Interface comes from `P*` kit components, imported by name. Do not write a base component here (skill `using-ui-kit`).
- Typed contracts: `defineProps<{...}>()`, `defineEmits<{ retry: [] }>()`, `defineModel<boolean>('open', { required: true })`.
- Query results are refs: `agents.data.value`, `agents.isPending.value` in templates when the hook result is kept as one object, as the pages here do.
- Reactive hook inputs are `MaybeRefOrGetter` and read with `toValue` (see `useMessagesQuery`).
- Clean up listeners, timers and `matchMedia` subscriptions in `onScopeDispose` or `onBeforeUnmount` (see `src/composables/useIsNarrow.ts`).
- No `v-html`. Customer text is rendered as text.
- Route components are loaded on demand in `src/router.ts`; do not add `defineAsyncComponent` for them.
- TypeScript is strict with `noUncheckedIndexedAccess` and `verbatimModuleSyntax`: `import type` for types, handle `undefined` from index access, no `any`, no `as unknown as`, no `@ts-ignore`.

## References

Read the first four before a non-trivial feature or refactor; the rest when the task calls for them.

| Topic                                                      | Read                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| `ref`, `reactive`, `computed`, watchers, losing reactivity | [reactivity](references/reactivity.md)                                   |
| SFC order, template safety, `v-if` and `v-for`             | [sfc](references/sfc.md)                                                 |
| Props, emits, `v-model`, provide/inject                    | [component-data-flow](references/component-data-flow.md)                 |
| Composable design and ownership                            | [composables](references/composables.md)                                 |
| Slots and scoped slots                                     | [component-slots](references/component-slots.md)                         |
| Attributes falling through to the root element             | [component-fallthrough-attrs](references/component-fallthrough-attrs.md) |

Caveats for these files, which are unmodified upstream copies:

- `reactivity.md` says to always use `shallowRef` for primitives: that is the author's preference, not a rule here. Its example that fetches inside a `watch`, and the request-state composable in `composables.md`, are not how server data is loaded (TanStack Query in the app; the kit does not fetch).
- `sfc.md` shows `v-html` with a sanitiser as acceptable: here it is not used at all. Its scoped styles with literal sizes and colours, and its `:style` bindings, are against the styling rules: use utilities and tokens.
- `component-slots.md` types slots with `any`: give them real types.
- Some examples are plain JavaScript or omit `lang="ts"`. Write TypeScript.

## Before finishing

- Behaviour works and is tested (skill `testing-agentweb`).
- State has one owner and a clear lifetime; effects clean up.
- Props, emits and models are typed.
- No optional Vue feature was added that the requirement did not ask for.

## Source

- Origin: `skills/vue-best-practices` in <https://github.com/vuejs-ai/skills>, branch `main`, commit `198f0cd8f7f9c0a3d9b566ccc16de6677519ee78` (skill version 19.1.0), copied 2026-12-15.
- Licence: MIT, Copyright (c) 2025 hyf0, SerKo. Full text in `LICENSE` beside this file.
- Changes: `SKILL.md` rewritten: the "MUST be used" trigger and the forced reading of four references on every task were replaced by a task-based description and table; this app's rules were added. Six of the 22 reference files are kept, unmodified; the Teleport, async-component, animation, KeepAlive, Suspense, directive, render-function, plugin, state-management and performance references were left out.
