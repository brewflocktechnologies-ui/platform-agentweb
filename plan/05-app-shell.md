# 05. App shell

**Goal:** screenshots 04, 08, 09, 10 (ignoring page content).

## Routes

| Path | Page |
|------|------|
| `/login`, `/signup` | AuthPage (one component, so the card can slide) |
| `/agents`, `/people`, `/inbox/:id?` | inside WorkspaceLayout |
| `/` | redirect to `/agents` |
| anything else | `PErrorPage` 404 |

A guard sends signed-out visitors to `/login`.

## WorkspaceLayout

- Grid `248px 1fr`, collapsed `74px 1fr`, 0.34 s transition.
- **Sidebar:** "B" mark and name, collapse button, "WORKSPACE" label, `PNavigationMenu` (collapsed shows icons with tooltips), profile button with `PAvatar` and status dot.
- **Topbar (60 px):** `PBreadcrumb`, Online pill (`PButton` + `PStatusDot`), theme `PIconButton`, bell with unread dot.
- **Pages:** fade and rise on route change; call `usePageAnnouncer().announcePage()`; call `mountAnnouncer()` once.

## Notifications (`PPopover`)

380 px, under the bell: `PTabs` All/Unread, "Mark all read", "Clear all", list, "All caught up!" when empty.

## Profile menu (`PPopover`)

224 px, above the profile button: online toggle, User Settings, Log out.

Popover gives outside-click and Esc closing and focus handling.

## Icons

Use the design's SVGs as small Vue components in `src/assets/icons`, placed through component slots, so shapes match exactly. Lucide is used only inside kit components.

## Check

Collapse, navigation, both popovers, online toggle and theme work by mouse and keyboard, and match the screenshots.
