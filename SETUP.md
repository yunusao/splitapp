# Split setup: Supabase, Google, Microsoft, Vercel

About 30 minutes, start to finish. You need a GitHub account, a Google account, and a Microsoft account.

Throughout, `<ref>` means your Supabase project ref, the random ID in your project URL (`https://<ref>.supabase.co`).

## 1. Create the Supabase project
1. Sign up at [supabase.com](https://supabase.com) and click **New project**. Pick the region closest to you (Canada Central if offered) and save the database password somewhere safe.
2. Open **SQL Editor → New query**, paste all of `supabase/migrations/0001_init.sql`, and click **Run**.
3. Run the other files in `supabase/migrations/` the same way, in order: `0002`, `0003`, then `0004` (the 740-exercise library, about 770 KB; open it in VS Code, select all, copy, paste).
   - The dashboard may warn that a script is "destructive" or "creates a table without RLS". For these files that's a false alarm: choose **Run** / **Run without RLS**.
4. Open **Project Settings → API** (or the **Connect** button) and copy:
   - the **Project URL**
   - the **publishable key** (`sb_publishable_…`), or the legacy **anon** key if that's what you see

   Never put the secret / `service_role` key in the app.

## 2. Run it locally
```bash
cp .env.example .env.local     # then paste the URL and key into .env.local
npm install
npm run dev                    # http://localhost:5173
```
Sign-in won't work until steps 3–5 are done.

## 3. Google sign-in
1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project called "Split".
2. Open **Google Auth Platform**.
   - **Branding:** set the app name to Split and add your support email.
   - **Audience:** choose **External**.
   - **Data Access:** add the `openid` scope. Email and profile are included by default.
3. Go to **Clients → Create client**, choose **Web application**, and set:
   - **Authorized JavaScript origins:** `http://localhost:5173` and, later, your Vercel URL
   - **Authorized redirect URIs:** `https://<ref>.supabase.co/auth/v1/callback`
4. Copy the **Client ID** and **Client secret**.
5. In Supabase, go to **Authentication → Sign In / Providers → Google**. Turn it on, paste both values, and save.
6. To let anyone sign in, go back to **Audience** in Google and click **Publish app**. While it's in Testing, only the test users you list can sign in. The basic scopes Split uses don't need Google's verification review.

## 4. Microsoft sign-in
1. Go to [portal.azure.com](https://portal.azure.com), then **Microsoft Entra ID → App registrations → New registration**.
   - **Name:** Split
   - **Supported account types:** *Accounts in any organizational directory and personal Microsoft accounts*
   - **Redirect URI:** platform **Web**, `https://<ref>.supabase.co/auth/v1/callback`
2. On the app's **Overview** page, copy the **Application (client) ID**.
3. Go to **Certificates & secrets → New client secret**. Copy the **Value**, not the Secret ID, and note the expiry date so you can renew it.
4. In Supabase, go to **Authentication → Sign In / Providers → Azure**. Turn it on, paste the client ID and the secret value, and leave **Azure Tenant URL** blank or set it to `https://login.microsoftonline.com/common`. Save.
5. Optional, recommended by Supabase: in the app's **Manifest**, add the `xms_edov` optional claim so Supabase can confirm the email is verified.

## 5. Tell Supabase where the app lives
Go to **Authentication → URL Configuration** and set:
- **Site URL:** your production URL (use `http://localhost:5173` until you deploy)
- **Redirect URLs:** `http://localhost:5173`, your production URL, and `https://*-<your-vercel-team>.vercel.app` for preview deploys

Now `npm run dev`, then click **Continue with Google** or **Continue with Microsoft**. Your first sign-in creates your account and the Five-Day Split program.

## 6. Bring over your old workouts
Open the new app in the same browser you used the old one in. A banner offers to import your history.

From a different browser or phone, go to **Account → Import old Split backup** and pick the `.json` file the old app exported (old app: **Backup → Export backup**). Importing twice won't create duplicates.

Note: the old app's hand-typed "Previous" values aren't imported. The new app shows your actual last session instead.

## 7. Deploy on Vercel
1. Push this folder to a GitHub repo.
2. In Vercel, click **Add New → Project** and import the repo. It detects Vite automatically.
3. Under **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`, then deploy.
4. Add the Vercel URL in two places:
   - Supabase **URL Configuration** (step 5): set it as the Site URL and add it to Redirect URLs
   - Google's **Authorized JavaScript origins** (step 3)

   Microsoft doesn't need it, because it only redirects to Supabase.

## Checking your work
- **Database tests:** `npm run test:db` runs the migrations in a local Postgres and checks the access rules, including that one user can't read or write another user's data. Run it after any SQL change.
- **Changing the exercise library:** edit `src/lib/catalog.ts` / `scripts/howto.ts` (Split's own exercises) or the mapping in `scripts/build-library.ts`, run `npm run gen:library`, then run the new `0004_seed_library_full.sql` in the SQL Editor. It updates existing rows in place, so programs and history stay linked.
- **Sign-in buttons:** `VITE_AUTH_PROVIDERS` in `.env.local` controls which show (`google`, or `google,azure` once Microsoft is set up).
