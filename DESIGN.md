# Design

Designed in Figma first, then built.

- **Mood:** calm, warm, cozy, easy for people who are not into tech. Opening screens are illustrated (sun, hills, sample cards), not icon-and-text.
- **Themes:** Earthy (default) and Neutral wood, each light and dark. Tokens live in `src/index.css`; use the Tailwind names (`bg-page`, `bg-surface`, `text-ink`, `text-muted`, `bg-accent`, `border-control`...), never hex values in components.
- **Color on fills:** text and icons on `accent` or `support` use `surface`.
- **Type:** Manrope, bundled with the app so it works offline. Sizes: `display`, `heading`, `row`, `body`, `caption`, `tab`, all in rem.
- **Shape:** cards 20px radius, controls 14px, 20px side padding on phones.
- **Controls:** at least 44px tall, icon always with a visible label, 3px accent focus outline.
- **Layout:** bottom tab bar below 1024px, sidebar from 1024px.
- **Icons:** `src/components/Icon.tsx`, 24px grid, 2px rounded stroke.
