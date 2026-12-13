# 01. Project setup

**Goal:** an app in `FE/APPS` that builds and renders a kit component.

`FE/APPS` is already a git repo (`platform-agentweb`, one commit). The app goes at its root. Tools on this machine are fine: Node 22.20, pnpm 10.19.

## Tasks

1. Scaffold Vite with Vue and TypeScript (strict). Work on a branch, not `main`.
2. Install:
   - Runtime: `vue vue-router pinia @tanstack/vue-query @nuxt/ui tailwindcss @brewflocktechnologies-ui/ui-kit @brewflocktechnologies-ui/ui-tokens @iconify-json/lucide`
   - Dev: `vite @vitejs/plugin-vue typescript vue-tsc eslint eslint-plugin-vue typescript-eslint vue-eslint-parser prettier @brewflocktechnologies-ui/eslint-plugin-ds vitest @vue/test-utils jsdom @playwright/test`
   - Match the library's majors: Vite 7, TypeScript 5.9, Vue Router 5.
3. `.npmrc` in the repo, registry line only (the token stays in your user file):
   ```
   @brewflocktechnologies-ui:registry=https://npm.pkg.github.com
   ```
4. `vite.config.ts`, copied from the library playground:
   ```ts
   export default defineConfig({
     plugins: [
       vue(),
       ui({ scanPackages: ['@brewflocktechnologies-ui/ui-kit'] }),
       platformThemeBootstrap(),
     ],
     resolve: { dedupe: ['vue', 'vue-router', '@nuxt/ui'] },
   })
   ```
5. `src/main.ts`: install router, Pinia, Vue Query, `ui`, `PlatformUI`; wrap the root in `UApp` (needed for toasts and overlays).
6. `src/styles/main.css`:
   ```css
   @import 'tailwindcss';
   @import '@nuxt/ui';
   @import '@brewflocktechnologies-ui/ui-kit/style.css';
   @source '../../node_modules/@brewflocktechnologies-ui/ui-kit/dist';
   ```
7. ESLint with `ds.configs.app`, and copy the text in the library's `docs/AGENTS-for-apps.md` into `AGENTS.md`.
8. Scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `test:e2e`.

## Without a registry token

In the library run `pnpm build`, then `pnpm pack --pack-destination <app>/vendor` in `packages/tokens` and `packages/ui-kit`. Depend on the `.tgz` files with `file:` and add a `pnpm.overrides` entry for `ui-tokens`. Switch to registry versions later. The tarballs in the library's `.artifacts/` are old (0.0.0); do not use them.

## Folder layout

```
src/
  api/          types, client, mock/ (with data/*.json)
  queries/      one file per resource
  stores/       session, ui
  layouts/      AuthLayout, WorkspaceLayout
  pages/        AuthPage, AgentsPage, PeoplePage, InboxPage, NotFoundPage
  features/     agents/ people/ inbox/ notifications/ profile/
  assets/       fonts/ icons/ robot-mascot.png
  styles/       main.css fonts.css theme.css overrides.css
  router.ts  main.ts  App.vue
```

## Check

`build`, `typecheck` and `lint` pass, and the dev server shows a `PButton`.
