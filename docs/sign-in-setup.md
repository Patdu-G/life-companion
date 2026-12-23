# Turning on Google sign-in

You need to do this once. The people you share the app with don't have to do any of it.
Menu names were checked on December 23, 2026 and may move a little.

**Keep two things to yourself:** the database password and the Google client secret. Don't put them in any file of this project.

## 1. Make the Supabase project

1. Go to [supabase.com](https://supabase.com) and sign up. The Free plan is enough.
2. Make an organization on the **Free** plan. It is just a folder for projects.
3. Make a new project called `life-companion`. Pick the region closest to you, such as Singapore.
4. Keep **Enable Data API** ticked, leave **Grant API access to new tables automatically** unticked, and tick **Enable RLS on new tables automatically**.
5. Save the database password it gives you in your password manager.

## 2. Make the tables

1. In the project, open **SQL Editor**.
2. Paste everything from `supabase/setup.sql` and press **Run**. If it warns you, choose **Run and enable RLS**. It should say it succeeded.

If the script changes later, paste and run the whole thing again. It never deletes anything.

This also adds the rule that each person can reach only their own rows.

## 3. Get a Google sign-in key

1. In Supabase, open **Authentication > Providers > Google**. Copy the callback URL shown there. Keep this page open.
2. In another tab, open [Google Auth Platform](https://console.cloud.google.com/auth/overview) and make a project called `Life companion`. Skip the **Start free** trial banner: it asks for a card, and sign-in doesn't need it.
3. Fill in the app name and your email. For **Audience**, choose **External**.
4. Under **Data Access**, use only `openid`, `userinfo.email` and `userinfo.profile`. With only these, you don't have to list test users.
5. Under **Clients**, create a client of type **Web application**. Paste the callback URL from step 1 into **Authorized redirect URIs**. Leave **Authorized JavaScript origins** empty.
6. Copy the client ID and client secret into the Supabase page from step 1, turn Google on, and save.

## 4. Tell Supabase where the app lives

In Supabase, open **Authentication > URL Configuration**.

- **Site URL:** the `https://` address of your live app (see `going-online.md`).
- **Redirect URLs**, add both:
  - `http://localhost:5180/**`
  - `http://127.0.0.1:5180/**`

## 5. Connect the app

Press **Connect** at the top of the Supabase project. Copy these two:

- the project URL, like `https://something.supabase.co`
- the publishable key, which starts with `sb_publishable_`

Copy `.env.example` to a file called `.env.local` and put them there. Both are safe to be seen.
Never use a key that starts with `sb_secret_`, or the one called `service_role`.

## Good to know about the Free plan

- A project pauses after a week without use. You can start it again from the Supabase dashboard.
- It has no automatic backups.
- To turn sign-in off again, delete `.env.local`. The app goes back to working without accounts.
