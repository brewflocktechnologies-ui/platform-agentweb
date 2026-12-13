# 00. Analysis

## The design

Static HTML, CSS and JavaScript: `index.html`, `app.js`, `styles.css`, 4 fonts, 13 SVG icons, a mascot PNG. The zip next to it holds the same files. Screenshots of every state at 1440 x 900 are in [reference/](reference/).

| Screen | Contents | Screenshot |
|--------|----------|------------|
| Login | Brand pill, theme button, headline, 2 stat cards, floating mascot, card with email, password, remember me, SSO buttons | 01, 03, 14 |
| Sign up | Same stage; card slides left, story slides right, texts change | 02 |
| Shell | Sidebar (248 px, collapses to 74), 3 nav items, profile button; topbar 60 px with breadcrumb, Online pill, theme, bell | 04, 10 |
| AI Agents | Header with "Create Agent", 3 KPI cards, 2-column agent cards | 04, 11 |
| Create agent | 440 px modal: name, description | 05 |
| Human Agents | Search, "Invite agent", People/Teams/Roles tabs, 6-column table | 06 |
| Inbox | Filters (220 px), conversation list (300 px), thread, handoff bar, composer | 07, 12 |
| Notifications | 380 px floating panel under the bell: All/Unread, mark all read, clear all | 08 |
| Profile menu | Online toggle, User Settings, Log out | 09 |

Motion: card slide 0.68 s; page change fade and 10 px rise; panel and modal fade and scale; mascot float 5 s; all off with reduced motion. Easing `cubic-bezier(0.22, 1, 0.36, 1)`.

Breakpoint: only one, 980 px.

### Behaviour that exists in the prototype

- Any login or sign-up submit, and any SSO button, enters the workspace.
- Theme toggle, sidebar collapse, page switching.
- Online/offline, kept in step across topbar, profile button and menu.
- Notifications: All/Unread filter, mark all read, clear all. Closes on outside click or Esc.
- Create agent adds a card and updates the count.
- Human Agents search filters rows by text.
- Inbox: select a conversation (only the header and placeholder change), take over, send a reply (Enter; Shift+Enter for a new line).

### Gaps in the prototype

These do nothing, or are wrong. The plan's default is shown.

| Item | Default in the app |
|------|--------------------|
| Forgot password, Configure, User Settings | Present, show a "Coming soon" toast |
| Teams and Roles tabs show the People table | Empty state |
| Inbox filter rows, "Newest", customer search | Make them work on mock data |
| Selecting a conversation keeps Sarah's messages | Messages per conversation |
| Invite agent uses `alert()` | Toast |
| New agent name is inserted as raw HTML (script injection) | Fixed by Vue's escaping |
| Filter rows are `div`s, unreachable by keyboard | Real buttons |
| Workspace unusable on a phone; below 980 px the inbox hides the list and filters | D5 |
| "All open (3)" includes a resolved chat; sign up says 3 AI agents, dashboard shows 4 | Copy as designed. Tell me if wrong |

## The library

Local copy: `FE/COMPONENTLIBRARY/platform-vuenuxt-atomic-library`.

- `ui-tokens` 0.1.0 and `ui-kit` 0.1.0 on GitHub Packages (restricted).
- 47 components: 17 atoms, 15 molecules, 10 organisms, 5 templates.
- Peers: `vue ^3.5`, `vue-router ^4.5 || ^5`, `@nuxt/ui ^4.13`, `tailwindcss ^4`.
- Wrappers such as `PButton` pass every Nuxt UI prop and slot through.
- `eslint-plugin-ds` forbids: the `ui` prop, raw palette classes, hard-coded colours in `.vue`/`.ts`, arbitrary shadow/radius/font values, `@nuxt/ui` imports outside `main.ts` and `vite.config.ts`. It does not lint `.css` files.

### Fit with the design

| Design element | Kit today | Plan |
|----------------|-----------|------|
| Buttons, icon buttons, inputs, textarea, checkbox, links, badges, avatars | `PButton`, `PIconButton`, `PInput`, `PTextarea`, `PCheckbox`, `PLink`, `PBadge`, `PAvatar` | Use |
| Status dots, toasts, empty text, error page, field labels | `PStatusDot`, `usePlatformToast`, `PEmptyState`, `PErrorPage`, `PFormField` | Use |
| Cards, table, tabs, modal, popovers, side nav, breadcrumb, divider, drawer | none | Add wrappers (Step 03) |
| Login layout | `PSignInLayout` is one centred card | App layout |
| Shell | `PAppShell` has a fixed status menu in the footer and no topbar | App layout |
| Conversation list | `PConversationList` shows avatar and owner badge | App composition (D3) |
| Messages | `PMessageBubble` puts AI on the left in the info colour; the design puts it on the right in crimson | `PChatMessage` wrapper |
| Composer | `PComposer` has reply/note tabs and attachments | App composition (D3) |
| Search boxes | `PSearchField` adds an icon and a `/` hint | Plain `PInput` |

### Conflicts

1. **Look.** The library's stated requirement is to look exactly like Nuxt UI. The design does not. See D1.
2. **Red.** `useTenantTheme` accepts only Tailwind palette names and refuses red and rose as too close to the error colour. The app must set `--ui-primary` itself. Keep error states labelled with an icon and text so they are not confused with primary actions.
