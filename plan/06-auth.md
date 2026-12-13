# 06. Login and sign up

**Goal:** screenshots 01, 02, 03, 14.

## Layout

- Full-screen `bg-muted` with two decorative circles; brand pill top left, theme button top right.
- Stage `min(1040px, 100%)` by `min(640px, 100vh - 56px)`.
- Story (`min(460px, 48%)`) and card (`min(420px, 46%)`) are absolutely positioned and swap sides over 0.68 s when the route changes. Texts swap 150 ms in.
- Mascot in a 210 px circle, floating.
- Under 980 px: hide the story, centre the card.

## Components

`PCard`, `PInput` with leading icon (class `bf-pill`), `PFormField` (labels visible to screen readers only), `PCheckbox`, `PLink`, `PButton` (submit and SSO), `PSeparator`, `PIconButton`.

## Behaviour

- Native `required` and `type="email"` checks, as in the prototype.
- Submit or SSO signs in (mock) and goes to `/agents`.
- Prefill `alex@brewflock.ai` in development builds only. The prototype shows fake password dots; the app leaves the password empty.

## Small expected differences

The checkbox is crimson (the prototype shows the browser's default blue).

## Check

Both modes match in light and dark, the slide is smooth, and reduced motion turns it off.
