# 03. New wrappers in the library

**Goal:** the app needs no direct Nuxt UI imports. Assumes D2. Work happens in the library repo.

A wrapper is a small pass-through, and the library has a generator for it:

```
pnpm generate <layer> <Name> --wraps <NuxtUiFile>
```

It creates the component, stories, usage page, test and parity story, and registers it.

| Component | Layer | Wraps | Used for |
|-----------|-------|-------|----------|
| `PSeparator` | atoms | Separator | "Or log in with" |
| `PPopover` | atoms | Popover | Notifications, profile menu |
| `PCard` | molecules | Card | KPI, agent, auth cards |
| `PTabs` | molecules | Tabs | People/Teams/Roles, All/Unread |
| `PBreadcrumb` | molecules | Breadcrumb | Topbar |
| `PChatMessage` | molecules | ChatMessage | Thread bubbles |
| `PModal` | organisms | Modal | Create agent |
| `PNavigationMenu` | organisms | NavigationMenu | Sidebar |
| `PTable` | organisms | Table | People table |
| `PSlideover` | organisms | Slideover | Mobile drawer (D5) |

`PTable` is the one to watch: the library's plan explicitly left DataTable out of release 1, and it is generic over row data, so its types need care.

## Tasks

1. Branch in the library.
2. Generate the 10 components; fill in usage pages and stories as `docs/component-checklist.md` asks. Mark them `alpha`.
3. `pnpm changeset` (minor), `pnpm api:report`.
4. Run `pnpm lint && pnpm typecheck && pnpm test && pnpm docs:gate`, then the Storybook parity tests.
5. Pack locally and try it in the app.
6. **Ask you** before pushing or publishing. Releases normally go through the Changesets "Version packages" pull request.

## Check

All library gates pass and the app imports all 10 from the packed or published kit.
