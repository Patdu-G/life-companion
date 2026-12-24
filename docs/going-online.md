# Putting the app online

Host: Cloudflare Pages, free plan, by uploading the `dist` folder. Checked on 2026-12-23: folder upload is supported, up to 1,000 files, and unknown addresses open the app by themselves, which it needs. Sign-up didn't ask for a card. Netlify was the other choice, but its free plan pauses the site when monthly credits run out.

1. `npm run build` makes the `dist` folder.
2. In Cloudflare, open https://dash.cloudflare.com/?to=/:account/pages/new/upload (the Create application menu doesn't show Pages). Choose `dist`. The project name becomes the address.
3. In Supabase, Authentication > URL Configuration: make the new `https://` address the Site URL. Keep the localhost ones in Redirect URLs. Google needs no change.
4. Before leaving an old address, open Settings there and check it says "Your devices are up to date." Entries belong to an address, so the new one gets them through sync.

If `supabase/setup.sql` changed, run it in the Supabase SQL Editor **before** uploading. Until then the new version can't send changes, though they stay safe on the device. Running it again never deletes anything.

## Updating

1. Raise the version number: `npm version minor --no-git-tag-version`.
2. `npm run deploy`. It tests, builds, uploads, and checks that the live files are the ones just built. When anything fails before the upload, it stops and the live app stays as it was. `npm run deploy -- --try` does everything except the upload.

Dragging `dist` into a new deployment of the same project still works too.

Installed apps pick it up in the background, never while a form is open. Each device checks every file first, so an upload that is still spreading can't leave it with a blank screen (that happened once, on 2026-12-24).

The command needs a key, once. In Cloudflare, make an API token that can only do one thing, Account > Cloudflare Pages > Edit, and put it in a file called `.env.cloudflare` (Git ignores it):

```
CLOUDFLARE_API_TOKEN=
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_PROJECT=
```

The offline copy needs `https://`, so it doesn't work at the home Wi-Fi address.
