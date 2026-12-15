---
name: tanstack-vue-query
description: Use when writing or changing code that imports @tanstack/vue-query in platform-agentweb (useQuery, useMutation, useQueryClient, query keys, invalidation, optimistic updates), when a query does not refetch after its input changes, when data is undefined in script but shows in the template, or when cached data looks stale or leaks between tests.
license: MIT
---

# TanStack Query for Vue in this app

`@tanstack/vue-query` `^5.108.7`. The plugin is installed once in `src/main.ts` with the one `queryClient` from `src/queries/client.ts` (`staleTime` 30 s). Where hooks live and how a new one is added is skill `adding-server-data`; this skill is about the library's Vue-specific behaviour.

## Rules that catch Vue developers

- **Results are refs.** `data`, `isPending`, `isError`, `error` and the rest are `Ref`s: `.value` in script. Templates unwrap only top-level refs, so a result kept as one object (`const agents = useAgentsQuery()`, the pattern here) needs `agents.data.value` in the template too. The functions (`refetch`, `mutate`, `mutateAsync`, `reset`) are plain functions.
- **Keep reactive values reactive in the key.** Put the ref, a `computed`, or a getter in `queryKey`, and read the current value inside `queryFn`. A key built from `id.value` once never changes. Here keys come from `src/queries/keys.ts`, so wrap the call: `queryKey: computed(() => queryKeys.messages(toValue(id) ?? ''))`.
- **`enabled` takes a ref or a getter**: `enabled: () => !!toValue(id)`. A query whose key is not ready must be disabled, or it fetches with an empty id.
- **A function in any other option is the callback itself**, not a reactive getter (`queryFn`, `select`). To make other options reactive, pass the whole options as a getter: `useQuery(() => ({ ... }))`.
- **`initialData` is read once**; it is not reactive.
- **Call the composables in `setup` or inside a hook function called from `setup`**, never in an event handler or after an `await`. In a handler, use the `queryClient` you got from `useQueryClient()` during setup.
- **`mutate` does not throw.** Handle failure in `onError` (hook-level, or per call as `CreateAgentDialog.vue` does). Per-call callbacks run only for the latest call and not at all if the component unmounted; anything that must always happen (invalidation) goes on the hook. Use `mutateAsync` only when you need the promise, and then catch it.
- **Guard double submits** with `isPending.value`.

## Patterns used here

- Query hook: `useQuery({ queryKey: queryKeys.x, queryFn: () => api.listX() })`, exported from `src/queries/<area>.ts`.
- Reactive input: `MaybeRefOrGetter<string | undefined>` plus `toValue` (`useMessagesQuery`).
- After a mutation: `client.invalidateQueries({ queryKey })` for every key it changes, returned from `onSuccess` or `onSettled` so the mutation stays pending until the refetch is done.
- Optimistic update: `onMutate` cancels the key's queries, snapshots, sets the new data and returns the snapshot; `onError` restores it; `onSettled` invalidates (`useSendMessage`).
- Sign-out: `queryClient.clear()`.

## Do not

- Copy query data into Pinia, a store or a long-lived `ref`.
- Create a second `QueryClient` in app code. (Tests create a fresh one per mount: skill `testing-agentweb`.)
- Write a key inline in a component.
- Set `staleTime: Infinity` or turn off refetching to hide a bug.
- Add persistence, devtools or another query package without asking: nothing else is installed.

## Looking things up

Docs as markdown, version 5: `https://tanstack.com/query/latest/docs/framework/vue/overview.md` (replace the path for other pages, for example `.../vue/guides/mutations.md`, `.../vue/reactivity.md`); index at `https://tanstack.com/query/latest/llms.txt`. Check anything about deprecations against the installed version's types in `node_modules/@tanstack/vue-query`.

## Source

- Origin: derived from `skills/tanstack-vue-query-skilld` in <https://github.com/skilld-dev/vue-ecosystem-skills>, branch `main`, commit `2fc33967c92f9e12ce347b5af8e3b6e82816d823` (generated for `@tanstack/vue-query` 5.103.2), read 2026-12-15. There is no official TanStack Query skill.
- Licence: MIT, Copyright (c) 2025-present Harlan Wilton. Full text in `LICENSE` beside this file.
- Changes: substantially rewritten. Kept: the Vue-specific rules (refs, reactive keys, `enabled`, whole-options getter, `initialData`, scope, `mutate` semantics), checked against this app's code. Removed: set-up and SSR material, source-line citations that pointed at files not shipped with the skill, the statement that `fetchQuery`, `prefetchQuery` and `ensureQueryData` are deprecated (not verified), and all five reference files (machine-generated; at least one statement, the default mutation `networkMode`, was wrong). Added: this app's patterns and prohibitions.
