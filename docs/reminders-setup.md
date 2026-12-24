# Turning on reminders

You need to do this once, after [sign-in](sign-in-setup.md) works. It fits in Supabase's free plan: the timer runs the function about 8,900 times a month, and the plan includes 500,000 (checked on December 23, 2026).

1. Run `npm run build:remind`. It makes two files in `dist-remind`, filled in from your `.env.local`.
2. In Supabase, open **SQL Editor**, paste everything from `dist-remind/database.sql` and press **Run**. This also has all of `setup.sql`, so there's no need to run that one too.
3. Open **Edge Functions**, choose **Deploy a new function**, then **Via Editor**. Name it `remind`, replace the sample code with everything from `dist-remind/index.ts`, and press **Deploy function**.
4. Put the app online again (see [going-online.md](going-online.md)).
5. In the app, open **Settings > Reminders**, turn them on and tap **Send me a test**. On an iPhone this only works from the home screen app.

If `src/lib/reminders.ts`, `src/lib/repeats.ts` or `supabase/functions/remind` changes later, repeat steps 1 and 3. If `supabase/setup.sql` changes, repeat steps 1 and 2, before the app goes online.
