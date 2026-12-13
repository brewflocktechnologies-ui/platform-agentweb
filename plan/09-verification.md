# 09. Verification

## Matching the design

1. Playwright captures the app in the same states and size (1440 x 900) as [reference/](reference/).
2. Compare each pair side by side and as a pixel overlay.
3. Target: same layout, colours, type and spacing, with positions within about 2 px. A zero-pixel diff is not realistic, because focus rings, checkbox and overlay animations come from Nuxt UI.
4. List every remaining difference for you to accept or reject.

Once accepted, the app's own screenshots become the regression baseline.

## Tests

- Vitest and Vue Test Utils: stores, mock API, create agent, people search, reply box keys.
- Playwright: login, sign up, theme, collapse, create agent, notifications, inbox reply, logout.

## Mobile (D5)

At 390, 768 and 980 px: the sidebar is a `PSlideover`, grids are one column, the inbox shows list or thread with a back button, nothing is cut off.

## Accessibility

Keyboard through every screen, names on all icon buttons, contrast checked in both themes, reduced motion honoured. An automated axe scan of each page.

## Done when

- [ ] `lint`, `typecheck`, `test`, `test:e2e`, `build` pass
- [ ] Every screenshot reviewed against the design
- [ ] No console errors
- [ ] `README.md` explains setup, including the registry token
