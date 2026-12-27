# Design

Designed in Figma first, then built.

- **Mood:** calm, warm, cozy, easy for people who are not into tech. Bold and specific to the app: sun, hills and a road, not plain cards.
- **Themes:** "Sun and hills" (default, id `earthy`) and "Neutral wood" (the quiet choice, one palette everywhere), each light and dark. Tokens live in `src/index.css`; use the Tailwind names (`bg-page`, `bg-surface`, `text-ink`, `text-muted`, `bg-accent`, `border-control`...), never hex values in components.
- **A color for each part:** Today orange, Calendar teal, Journal pink, School blue, Goals violet, Health plum, People spring green, Home gold, Money green. `data-area` on `<html>` sets it per screen, and on a single tag or row it colors just that. Color is never the only sign: tags and rows also have a name or icon.
- **Sky:** every main screen opens with `SkyHeader`: one big fact, sun, clouds and hills. The sun follows the time of day; dark mode has a moon and stars. It is 240px tall on every main screen, with the big words at 50px, so nothing jumps between areas. A check in `checks/calendar.mjs` guards that. Forms and settings have no sky.
- **Today is a road:** `Road` puts plans, tasks, chores and bills in one line, with the sun at the time now and a flag at the end. It winds and widens softly; no straight pieces or kinks. A tick stays where it is until the screen is opened again, and then folds into "behind you" with everything else that's over.
- **Cards that shrink:** the mood and Health cards on Today become one line once they've done their job for the day. The line opens them again, and Health's can still add a glass.
- **Adding on Today and Calendar:** one Add button in the middle, above the tab bar. Never at the edges, where it would cover tick boxes and menus.
- **Adding everywhere else:** every section has the same small Add next to its heading (`SectionHead`). Full-width buttons are only for the one main action of an area (Write today, Add spending) and for an area's very first entry. The grocery form opens there and stays open for the next item.
- **Calendar is a planner:** the date on the left, its things on the right. What comes after this week is one line that names the next thing.
- **Moods are hills:** the month sits in a card with a sky, under the same top as the other areas; taller and sunnier is better. A day without a mood is low mist, never shown as a failure. The graph uses one line, with dots across missing days, and has a table for screen readers.
- **Health has a lake:** the valley between the hills fills with every glass of water, and is full at the goal. A night is a strip from dusk to morning with the sleep on it.
- **Movement:** drifting clouds, waves, rising hills, a small burst for a tick. All of it is off when the device asks for less motion.
- **Big text:** at 200% on a 320px screen nothing is cut off; amounts and dates move under the title.
- **Color on fills:** text and icons on `accent` or `support` use `surface`.
- **Type:** Manrope, bundled with the app so it works offline. Sizes: `display`, `heading`, `row`, `body`, `caption`, `tab`, all in rem.
- **Shape:** cards 20px radius, controls 14px, 20px side padding on phones.
- **Controls:** at least 44px tall, icon always with a visible label, 3px accent focus outline.
- **Layout:** bottom tab bar below 1024px, sidebar from 1024px.
- **Icons:** `src/components/Icon.tsx`, 24px grid, 2px rounded stroke.
- **Logo:** the Today road over violet, teal and orange hills, with a big gold sun. Full drawing: `docs/images/logo.svg`, used for the home screen icons in `public/`. `public/icon.svg` is a simpler version with two hills and a wider road, for browser tabs. Home screen icons for iPhone and the maskable one fill the whole square. A new logo needs new file names, or installed Android apps keep the old one.
