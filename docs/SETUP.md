# Going live: your setup checklist

You set things up once. After that, **every merge to `main` deploys everything automatically**: security rules, server functions and the website, after all the tests pass. You never run deploy commands yourself.

```
Claude opens a pull request ─► tests run ─► auto-merge ─► Deploy workflow
                                                            ├─ Firebase: rules, indexes, functions
                                                            ├─ Cloudflare Pages: the website
                                                            └─ Media Worker (optional)
```

- `dev` (the test site) updates on every merge.
- `prod` (the real site) updates when you press **Run workflow** (Part D).

You need: a laptop with a browser, a Google account and a bank card (Firebase needs one on file; the pilot should cost about $0). You do **not** need to install anything.

---

## Part A: let Claude merge for you (5 min)

1. GitHub → **Kid_game** → **Settings** → **General** → scroll to **Pull Requests** → tick **Allow auto-merge** → Save.
2. **Settings** → **Branches** → **Add branch protection rule** (or **Add classic branch protection rule**):
   - Branch name pattern: `main`
   - Tick **Require a pull request before merging**. Untick **Require approvals**.
   - Tick **Require status checks to pass before merging**, then search for and add **`check`**.
   - **Create**.

Result: Claude opens a pull request and turns on auto-merge. GitHub merges it **only if every test passes**, so broken code can't reach your site.

## Part B: the website on Cloudflare (10 min)

1. Sign up at **dash.cloudflare.com** (free).
2. **Account ID**: open **Workers & Pages**. The **Account ID** is on the right side; click to copy it.
3. **API token**: top right **profile icon → My Profile → API Tokens → Create Token → Custom token → Get started**:
   - Name: `github-deploy`
   - Permissions (use **+ Add more** for each line):
     - Account · **Cloudflare Pages** · Edit
     - Account · **Workers Scripts** · Edit
     - Account · **Workers R2 Storage** · Edit
   - **Continue to summary → Create Token**, then copy the token. It is shown **once**.
4. In GitHub: **Kid_game → Settings → Environments → New environment** → name it `dev` → **Configure environment**:
   - **Environment secrets → Add environment secret**:
     - `CLOUDFLARE_API_TOKEN` = the token
     - `CLOUDFLARE_ACCOUNT_ID` = the account ID
5. That's all for Cloudflare. The site goes online the first time the deploy runs **after Firebase is connected** (Part C), so it is always the real app, never a demo.

> If you already created a Pages project by connecting Git, delete it (**Workers & Pages → that project → Settings → Delete project**) so the site isn't built twice.

## Part C: Firebase for real accounts (about 1 hour)

1. **console.firebase.google.com → Create a project** → name `funpath-dev` → Google Analytics **off**.
2. Bottom left: **Upgrade → Blaze** and add a card.
   Then **console.cloud.google.com → Billing → Budgets & alerts → Create budget**: $25/month, alerts at 50%, 90% and 100%.
3. **Build → Authentication → Get started → Email/Password → Enable → Save**.
   Under **Settings → Authorized domains → Add domain**, add `funpath-dev.pages.dev`.
4. **Build → Firestore Database → Create database** → location **eur3 (Europe)** → **Start in production mode**. *You can't change the location later.*
5. **⚙️ Project settings → General → Your apps → `</>` (Web)** → nickname `FuNPath web` → Register app. Copy **apiKey** and **appId** from the code shown.
6. **Anti-bot key (reCAPTCHA Enterprise; free for our size)**:
   - **console.cloud.google.com** (project `funpath-dev`) → search bar: **reCAPTCHA** → open it (it may be called **Fraud Defense**) → **Enable** the API if asked.
   - **+ Create key** (or **Create key**):
     - Display name: `FuNPath dev`
     - Application type: **Web**
     - Domains: `funpath-dev.pages.dev` and `localhost`
     - **Use checkbox challenge: off** (score-based, invisible)
     - **Create key**, then copy the **key ID** (looks like `6Lc...`). This is your **site key**. There is no secret key to copy.
   - Firebase **Build → App Check → Apps → your web app → reCAPTCHA Enterprise** → paste that key ID → **Save**.
   - Don't press **Enforce** yet (that is step 10, after the first deploy).
7. **Deploy key**: **console.cloud.google.com** (pick project `funpath-dev` at the top) → **IAM & Admin → Service Accounts → + Create service account**:
   - Name: `github-deployer` → **Create and continue**
   - Add these roles (use **+ Add another role** for each):
     - **Firebase Admin**
     - **Cloud Functions Admin**
     - **Cloud Run Admin**
     - **Service Account User**
     - **Cloud Scheduler Admin**
     - **Artifact Registry Administrator**
     - **Service Usage Admin**
     - **Secret Manager Admin** (holds the Paystack key)
   - **Done**. Click the new account → **Keys → Add key → Create new key → JSON → Create**. A file downloads.
8. Back in GitHub **Settings → Environments → dev**:
   - **Secret**: `FIREBASE_SERVICE_ACCOUNT` = open the JSON file with Notepad/TextEdit, select all, and paste the whole thing. Then **delete the file** from your Downloads and empty the bin.
   - **Environment variables → Add environment variable**, one per line:

     | Name | Value |
     | --- | --- |
     | `FIREBASE_PROJECT_ID` | `funpath-dev` |
     | `FIREBASE_API_KEY` | apiKey from step 5 |
     | `FIREBASE_APP_ID` | appId from step 5 |
     | `RECAPTCHA_SITE_KEY` | The reCAPTCHA Enterprise key ID from step 6 |
     | `PLATFORM_ADMIN_EMAILS` | your own email (comma-separate several), for the FuNPath staff page |
9. **Actions → Deploy → Run workflow → dev**. The first run takes about 10 minutes (Google turns on its services). The summary at the bottom of the run shows ✅ for each part, and your live site is at **https://funpath-dev.pages.dev**.
10. Firebase **App Check → APIs → Cloud Functions → Enforce**.
11. **Let teachers and students sign in with a code** (2 min, once, after the first deploy):
    - **console.cloud.google.com** (project `funpath-dev`) → search bar: **IAM Service Account Credentials API** → **Enable**.
    - **IAM & Admin → IAM** → find the row called **Default compute service account** (`…-compute@developer.gserviceaccount.com`) → ✏️ pencil → **+ Add another role** → **Service Account Token Creator** → **Save**.
    - Without this, school and parent sign-in works but the 🎒 Student and 👩🏾‍🏫 Teacher doors say "Something went wrong".

### Test it

1. Open **funpath-dev.pages.dev** → **Sign in → School / Parent → Open an account** → create a school. You land on **Plan & billing**: the school is locked until it pays.
   - Without Paystack (Part C2), open it yourself: sign in with your `PLATFORM_ADMIN_EMAILS` email (sign up first if needed, using **FuNPath staff** at the bottom of the sign-up page), go to **/platform/** → **Confirm my email** → click the link in the email → **Claim staff access** → **Open by hand** next to the school.
2. **People**: the top shows your two codes. **Student code** is for students (teachers can see it too); **Teacher code** is for staff only. **🔄 Make a new code** if one gets out.
3. **People → Add teacher** → type a name (phone and email are optional) → **Add**.
4. In a private window: **Sign in → 👩🏾‍🏫 Teacher** → the teacher code + the teacher's name. Create a class → **Add learner** → type the learner's name → **Add**.
5. In another private window: **Sign in → 🎒 Student** → the student code + the learner's first name. Do a lesson, a quiz and a game. XP should go up.
6. As the teacher: **Business World → Start challenge**. Have the learner decide week 1, then **Close week**.

## Part C2: take payments with Paystack (30 min + Paystack's checks)

Paystack takes Mobile Money (MTN, Telecel, AirtelTigo), cards and bank transfers in Ghana.

1. **paystack.com → Create account** (choose Ghana). Fill in the business details; Paystack checks them before you can take real money (a few days).
2. While you wait, use **test mode**: **Settings → API Keys & Webhooks** → copy the **Test Secret Key** (`sk_test_...`).
3. GitHub **Settings → Environments → dev → Add secret**: `PAYSTACK_SECRET_KEY` = that key. **Never paste it into a chat or a file.**
4. On the same Paystack page, set **Test Webhook URL** to
   `https://europe-west1-funpath-dev.cloudfunctions.net/paystackWebhook`
   (this opens a school even if the payer closes the tab before coming back).
5. **Actions → Deploy → Run workflow → dev**. Now **Pay** on the billing page opens Paystack. In test mode, use Paystack's test card or test Mobile Money number shown on the checkout.
6. When Paystack approves you, do the same in the `prod` environment with the **Live Secret Key** (`sk_live_...`) and the **Live Webhook URL** (`funpath-prod` in the address).

Prices are in one file: `packages/shared/src/plans.ts`. Tell Claude your prices and they will be changed for you.

## Part D: the real site (`prod`), when the pilot starts

Repeat **Part C** (including step 11) with a project called `funpath-prod` (and the domain `funpath-prod.pages.dev`). In GitHub, create an environment called **`prod`** with the same secrets and variables (using the prod values), plus the two Cloudflare secrets from Part B.

To publish: **Actions → Deploy → Run workflow → `prod`**. The site goes to **https://funpath-prod.pages.dev**.

Optional: on the `prod` environment, tick **Required reviewers** and add yourself, so nothing reaches real learners until you click Approve.

## Part E: your own domain (15 min, when ready)

1. Cloudflare → **Domain Registration → Register domains** → buy `funpath.org` (or similar).
2. **Workers & Pages → funpath-prod → Custom domains → Set up a custom domain** → `funpath.org`.
3. Add `funpath.org` to Firebase **Authorized domains** and to the reCAPTCHA key's domains.

One domain is enough. Student games are already sealed off from logins and the internet.

## Part F: extras (later)

- **Backups**: console.cloud.google.com → project `funpath-prod` → **Firestore → Disaster recovery** → daily backups, kept 7 days.
- **Picture uploads (R2)**: Cloudflare **R2 → Create bucket** → `funpath-media-dev` (and `funpath-media-prod`). Add the environment secret `MEDIA_SIGNING_KEY` = any long random password. The Deploy workflow then deploys the media Worker too.

## Part G: legal and safety (start now; it takes weeks)

- [ ] Register with Ghana's **Data Protection Commission** (dataprotection.org.gh) under Act 843 before real learners' data goes in.
- [ ] Have a lawyer check the privacy notice and the parent consent form for under-13s.
- [ ] Trademark search for "FuNPath" with the Registrar-General's Department.
- [ ] Decide who receives gallery reports and how fast they act.
- [ ] Pilot: pick the centres, their org admins, Business World dates, and how you collect feedback.

---

### If a deploy fails

Open **Actions → the red run → the failed step**, copy the last 20 lines (or take a screenshot), and send them to Claude. Never paste keys or the JSON file into the chat; they only go into GitHub **Secrets**.
