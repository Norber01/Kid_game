# Going live: your setup checklist

Everything in the code is done and tested. These are the steps only you can do, because they need your accounts, your card or your legal name. Work top to bottom; each step says where to click and what to copy where.

Time needed: about 2 to 3 hours for steps 1 to 6. Steps 7 to 9 run alongside the pilot.

---

## 1. Firebase (the backend): about 45 min

You need two projects: one for testing and one for real learners.

1. Go to <https://console.firebase.google.com> → **Add project** → name it `funpath-dev`. Google Analytics: **off** (we don't track children).
2. Repeat for `funpath-prod`.
3. In **each** project:
   - **Upgrade to Blaze** (pay as you go). Cloud Functions need it. At pilot size you will stay inside the free tier (cost ≈ $0).
   - **Set a budget alert**: Google Cloud console → Billing → Budgets & alerts → $25/month, with alerts at 50%, 90% and 100% sent to your email.
   - **Authentication** → Get started → Sign-in method → enable **Email/Password**.
   - **Authentication** → Settings → **Authorized domains** → add your live domain (for example `funpath.org`) and `funpath-dev.pages.dev`.
   - **Firestore Database** → Create database → **Production mode** → location **`eur3` (Europe multi-region)** or `europe-west1`. *You cannot change this later.*
   - **Project settings** → Your apps → **Add app → Web** (`</>`), nickname "FuNPath web". Copy the `apiKey`, `authDomain`, `projectId` and `appId` values. They are public config, not secrets.
4. **App Check** (this blocks bots; the functions **refuse calls without it**):
   - Go to <https://www.google.com/recaptcha/admin> → create a **reCAPTCHA v3** key for your domains (add `localhost` for the dev key). Copy the **site key**.
   - Firebase console → App Check → your web app → reCAPTCHA v3 → paste the **secret key** → Save.
   - App Check → APIs → **Cloud Functions → Enforce** (after the first deploy, step 3).

## 2. Put the Firebase config in the app: 5 min

Copy `apps/web/.env.example` to `apps/web/.env.local` and fill it in:

```
NEXT_PUBLIC_FUNPATH_MODE=firebase
NEXT_PUBLIC_FIREBASE_API_KEY=…            (from step 1)
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=funpath-dev.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=funpath-dev
NEXT_PUBLIC_FIREBASE_APP_ID=…
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=…          (reCAPTCHA site key)
NEXT_PUBLIC_SANDBOX_ORIGIN=               (fill in after step 5; empty = same site)
```

Leave `NEXT_PUBLIC_FUNPATH_MODE=demo` if you only want the demo.

## 3. Deploy the rules and functions: 10 min

On your computer (Node 22 and pnpm installed):

```bash
pnpm install
pnpm exec firebase login
pnpm --filter functions build
pnpm exec firebase deploy --only firestore:rules,firestore:indexes,functions --project dev
```

Later, for production: the same command with `--project prod`.

The first functions deploy can take 5 to 10 minutes and may ask you to enable some Google APIs. Say yes. The nightly summary job (`nightlyRollups`, 02:10 Accra time) is created automatically.

## 4. Cloudflare Pages (the website): 20 min

1. Create a free account at <https://dash.cloudflare.com>.
2. **Workers & Pages → Create → Pages → Connect to Git** → choose `norber01/kid_game`.
3. Build settings:
   - Framework preset: **None**
   - Build command: `corepack enable && pnpm install && pnpm --filter web build`
   - Build output directory: `apps/web/out`
   - Environment variables: everything from step 2, plus `NODE_VERSION=22`.
4. Make one Pages project for the `main` branch (production values) and use **Preview** settings with the dev values.
5. **Custom domains** → add `funpath.org` (or whichever domain you buy in step 6).

## 5. (Optional, later) A separate game sandbox domain: 10 min

**You can skip this.** With one domain, student games already run isolated: blank origin, no network, no access to logins (see `apps/web/public/_headers`). A separate domain is an extra layer, worth adding if learners are ever allowed to write real JavaScript.

1. Buy a cheap second domain, for example `funpath-usercontent.org`.
2. Cloudflare → Pages → Create → connect the same repo → name `funpath-sandbox`:
   - Build command: *(leave empty)*
   - Build output directory: `apps/sandbox`
3. Add the custom domain `play.funpath-usercontent.org`.
4. In `apps/sandbox/_headers`, check that `frame-ancestors` lists your real app domain (it says `https://app.funpath.org` now; change it to your domain and push).
5. Set `NEXT_PUBLIC_SANDBOX_ORIGIN=https://play.funpath-usercontent.org` in the web app's Pages settings and redeploy.

## 6. Domains: 15 min

- Main: `funpath.org` (and `funpath.africa` if you want it to redirect). Buy at Cloudflare Registrar (at cost) or any registrar, then point the nameservers at Cloudflare.
- Sandbox: only if you do the optional step 5.
- After buying, update the allowed origins in `workers/media/wrangler.toml` and the authorised domains in Firebase.

## 7. Media storage (R2, for lesson pictures and uploads): 15 min

Lessons work today without it, using emoji pictures. Do this before teachers upload images.

1. Cloudflare → **R2** → create buckets `funpath-media-dev` and `funpath-media-prod`. Free up to 10 GB.
2. On your computer:
   ```bash
   cd workers/media
   npx wrangler@4 login
   npx wrangler@4 secret put SIGNING_KEY          # paste any long random string
   npx wrangler@4 deploy                           # dev
   npx wrangler@4 secret put SIGNING_KEY --env prod
   npx wrangler@4 deploy --env prod
   ```
3. Put the Worker URL it prints into `NEXT_PUBLIC_MEDIA_WORKER_URL`.

## 8. GitHub: 5 min

- CI already runs on every push (`.github/workflows/ci.yml`). It needs **no secrets**.
- Optional: in the repository, go to Settings → Branches → protect `main` and require the **CI / check** job to pass.

## 9. Backups: 10 min

Google Cloud console (project `funpath-prod`) → Firestore → **Disaster recovery** → turn on **daily backups** with 7-day retention. Or schedule exports to a bucket (`gs://funpath-prod-backups`) in Cloud Storage.

## 10. Legal and safety: start now, it takes weeks

These are not code. They need you and, ideally, a Ghanaian lawyer.

- [ ] **Data Protection Commission (Ghana)**: register FuNPath as a data controller under the Data Protection Act, 2012 (Act 843) before collecting real learners' data. <https://www.dataprotection.org.gh>
- [ ] **Legal review** of the privacy notice and the guardian-consent wording for under-13s. The app records *that* consent was given, *by whom* and *when*; you decide what the paper or WhatsApp form says.
- [ ] **Trademark search** for "FuNPath" with the Registrar-General's Department, then register the name and logo.
- [ ] **Terms for centres**: a short agreement that each centre is responsible for collecting consent and keeping learner contact details accurate.
- [ ] **Safeguarding contact**: decide who receives gallery reports and how fast they act. Staff can hide any gallery item in one click.

## 11. Pilot decisions (from the plan)

- [ ] Pick 1 to 3 pilot centres and a start date.
- [ ] Choose who is the org admin at each centre.
- [ ] Decide the term's Business World dates (6 to 10 weekly rounds).
- [ ] Agree how you collect feedback. Suggestion: a short weekly form for teachers and a 5-question learner survey at the end of Business World.

---

## First live run (smoke test)

1. Open the site → **Set it up in two minutes** → create your organisation with two centres.
2. **People** → add a teacher. Copy the one-time link and open it in a private window to set the password.
3. As the teacher: create a class, then **Add learner** (tick consent for under-13s). Write down the school code, username and starter password.
4. As the learner: sign in, do a lesson, a quiz and a game; check that XP moves.
5. As the teacher: **Business World → Start challenge**. The learner submits week 1; the teacher closes the week. Check the leaderboard and **Check every ledger**.
6. As the org admin: **Overview → Refresh now**.

If anything misbehaves, note the page, the time and what you clicked. We fix as we test.
