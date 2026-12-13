# 02. Theme

**Goal:** kit components take on the design's look in light and dark. Assumes D1.

## Start with a trial (about an hour)

Put a primary button, outline button, leading-icon input, card and tabs on one page and apply the CSS below. Confirm the variables take effect and that `class="h-10.5"` wins over the component's own sizing. If not, fix the approach before building screens.

## Fonts

Copy the 4 `.woff2` files to `src/assets/fonts`, declare `@font-face` (400, 500, 600, 700, `font-display: swap`) and set `--font-sans`.

## Token mapping

| Nuxt UI variable | Design token | Light | Dark |
|------------------|--------------|-------|------|
| `--ui-primary` | primary | `#B00020` | `#FFB3B5` |
| `--ui-text-inverted` | on-primary | `#FFFFFF` | `#680014` |
| `--ui-bg` | surface-lowest | `#FFFFFF` | `#0F0D0D` |
| `--ui-bg-muted` | surface-low (page) | `#FAF0F0` | `#1C1919` |
| `--ui-bg-elevated` | surface-container | `#F4EAEA` | `#201C1C` |
| `--ui-bg-accented` | surface-high | `#EEE3E3` | `#2B2626` |
| `--ui-border`, `--ui-border-muted` | outline-variant | `#D8C2C2` | `#524344` |
| `--ui-border-accented` | outline | `#857374` | `#A08C8C` |
| `--ui-text`, `--ui-text-highlighted` | on-surface | `#201A1A` | `#EDE0DF` |
| `--ui-text-muted`, `--ui-text-toned` | on-surface-variant | `#524344` | `#D8C2C2` |
| `--ui-error` | error | `#BA1A1A` | `#FFB4AB` |

The thread background uses `bg` (`#FFFBFF` / `#141212`), added as its own token.

Extra design tokens become Tailwind colours, so markup can say `bg-primary-container`:

```css
:root { --bf-primary-container: #FFDAD9; --bf-on-primary-container: #410006; }
.dark { --bf-primary-container: #930019; --bf-on-primary-container: #FFDAD9; }
@theme inline {
  --color-primary-container: var(--bf-primary-container);
  --color-on-primary-container: var(--bf-on-primary-container);
}
```

Same for tertiary-container (the "Away" and "Waiting" pills), secondary-container (auth blob), success dot `#16A34A`, and the shadows.

## Radii

Nuxt UI buttons and inputs use `rounded-md`. Redefine the scale:

```css
@theme inline {
  --radius-md: var(--bf-radius-control, 8px);  /* buttons, inputs */
  --radius-lg: 12px;                           /* popovers */
  --radius-xl: 16px;                           /* cards, table, modal */
  --radius-2xl: 24px;                          /* auth card */
}
.bf-pill { --bf-radius-control: 9999px; }      /* auth inputs and submit */
```

## overrides.css

Only for what variables and classes cannot reach, one commented rule each:

- Auth input height 42 px and fill colour (a `class` on `PInput` styles the wrapper, not the input).
- Segmented tabs: white active segment with a soft shadow, not an inverted one.
- 3 px crimson-container focus ring on inputs.

## Dark mode

Use the kit's `useThemeMode()` (`.dark` on `<html>`), not `data-theme`. Default to **light** like the prototype, then remember the user's choice.

## Check

The trial page matches the buttons, inputs, cards and tabs in screenshots 01, 04, 06 and 11. `lint` passes.
