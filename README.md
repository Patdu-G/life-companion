<img src="docs/images/logo.svg" width="72" alt="">

# Life companion

[![Checks](https://github.com/Patdu-G/life-companion/actions/workflows/checks.yml/badge.svg)](https://github.com/Patdu-G/life-companion/actions/workflows/checks.yml)

A calm, private place for your day: schedule, tasks, calendar, journal, goals and school in one app. It installs on phones and computers, works without internet, and keeps your devices in sync.

I made it for my family. It had to be simple enough for people who aren't into tech, and still useful enough for me every day.

<p>
  <img src="docs/images/welcome.png" width="24%" alt="Welcome screen with an illustrated sunrise and a Continue with Google button">
  <img src="docs/images/today.png" width="24%" alt="Today screen with the day drawn as a road through hills">
  <img src="docs/images/journal-dark.png" width="24%" alt="Journal in dark mode, with the month drawn as hills colored by mood">
  <img src="docs/images/health.png" width="24%" alt="Health screen, with last night's sleep and a lake between hills that fills with every glass of water">
</p>
<p>
  <img src="docs/images/calendar.png" width="24%" alt="Calendar screen, with the week on top and what is coming listed by day">
  <img src="docs/images/money.png" width="24%" alt="Money screen, with what's left and the bills to pay">
  <img src="docs/images/school-dark.png" width="24%" alt="School in dark mode, with deadlines and subjects">
  <img src="docs/images/home-dark.png" width="24%" alt="Home in dark mode, with shared chores and groceries">
</p>

<img src="docs/images/desktop.png" alt="Today screen on a computer, with a sidebar instead of bottom tabs">

<sub>All names and entries in the screenshots are made up.</sub>

## What it does

- **Today:** the whole day as a winding road, with plans, tasks, chores and bills in order and the sun at the time it is now. What's over folds away, and one Add button is always in reach.
- **Calendar:** a week or month of plans, classes and due dates, one line per thing. What comes later folds away, but always says what's next.
- **School:** subjects with weekly class times, notes and deadlines.
- **Journal:** one entry a day with a mood. The month is drawn as hills, taller on better days, and a graph shows moods over time.
- **Goals:** steps that can be sent to a day as tasks.
- **Health:** water with one tap, sleep, meals and workouts, with goals for those who want them. A lake between the hills fills with every glass. Look back at weekly averages, and at sleep next to moods. Private to you.
- **People:** birthdays and other yearly days, mentioned from a week before, and replies you owe someone. Private to you, and no birth year is asked.
- **Home:** chores, groceries, things to buy and lists the family names, all shared. A chore with your name also shows in your Today. People join with a code, and only Home is shared.
- **Money:** type in what you spend and what comes in, and see what's left. Set monthly limits, save up for things and keep track of bills. Private to you, even from family.
- **Household bills:** shared in Home, with who paid. Paying one comes off only that person's money.
- **Repeats:** tasks and plans can come back every day, week, month or year. Missed ones don't pile up.
- **Search:** one word looks through everything, from tasks to journal entries, right on the device. Going back from a result returns to the same place in the list.
- **Reminders:** a morning summary, an evening one only if something is still open, and a notice before classes and plans. They arrive even when the app is closed, and never show amounts or journal entries.
- **Backup:** one file with everything, which opens as a page to read and can bring entries back. Shared Home lists are in it to read only.
- **Fits the person:** a colorful and a quiet theme in light and dark, a choice of tabs, areas you don't use can be hidden, and one first question ("Are you studying?") that sets up the app.

## How it works

- **Offline first.** Every entry is saved on the device before anything is sent, so the app never waits for the internet. A service worker keeps the app itself on the device too.
- **Sync that doesn't lose writing.** The newest change to an entry wins, but if the same journal day or note was written on two devices, both texts are kept.
- **Private by default.** Row-level security in Postgres lets each account reach only its own rows, and only family members reach what's in Home. Join codes expire after a week, and wrong guesses are limited. Each rule has a test that tries to get around it, and accounts sharing a device get separate local databases.
- **Quiet updates.** A new version is swapped in while the app is in the background, and never while a form is open.
- **Reminders without extra services.** A timer in Postgres wakes a small Supabase function every five minutes. It works out what's due in each person's time zone and sends it with Web Push, encrypted for that one device. The signing keys are made in the database and never leave the server.
- **Made to be easy.** Large touch targets, labels on every tab, support for 200% text size, and automated accessibility checks while building.

## Built with

React, TypeScript, Tailwind CSS and Vite, with Dexie (IndexedDB) on the device and Supabase (Postgres and Google sign-in) for accounts. Designed in Figma first.

The tests run the sync code between simulated devices against a real local Postgres, using the same `supabase/setup.sql` as the live database.

Browser checks then walk through the built app in a hidden Chrome the way a family would: two people sharing lists, ticking things without internet, paying bills, searching, and updating from the version before without losing anything. They also look for accessibility problems, in dark mode and on small screens with large text. All of it runs on GitHub with every push.

## Run it

```sh
npm install
npm run dev
```

It opens at http://localhost:5180 and works without an account, saving on that device only. To turn on sign-in and sync, follow [docs/sign-in-setup.md](docs/sign-in-setup.md), then [docs/reminders-setup.md](docs/reminders-setup.md) for reminders.

```sh
npm test        # logic, sync and privacy rules
npm run check   # walks through the app in Chrome, which has to be installed
```

## Where things are

| Path | What's there |
|---|---|
| `src/pages` | One file per screen |
| `src/lib/db.ts` | Entries saved on the device |
| `src/lib/sync.ts` | Sending and receiving changes |
| `src/lib/repeats.ts` | Working out when something repeats |
| `src/lib/backup.ts` | Making and restoring the backup file |
| `src/lib/home.ts`, `src/lib/chores.ts` | The family's shared lists and chores |
| `src/lib/health.ts` | Water, sleep, meals, workouts and their goals |
| `src/lib/people.ts` | Birthdays, yearly days and replies |
| `src/lib/money.ts` | Amounts, what's left, limits, savings and bills |
| `src/lib/search.ts` | Finding words in every area |
| `src/lib/reminders.ts` | What each reminder says, and when |
| `src/lib/notifications.ts` | Turning reminders on for a device |
| `supabase/functions/remind` | Sending the reminders |
| `supabase/setup.sql` | Tables and privacy rules |
| `checks` | The browser checks and the pretend server they use |
| `DESIGN.md` | Colors, type and layout rules |
