# Menifee-Fit — Project Handoff

**Last Updated:** December 4, 2026  
**Branch:** `main` (in sync with `origin/main`)  
**Latest Commit:** `cb89d1d` — *Add standalone Super Admin login portal and fix plain-code copy/paste UX*  
**Build & Lint Status:** Clean (`npm run lint` → 0 errors / 0 warnings; `npm run build` → succeeds, PWA precache generated)  
**Production Domains:** `https://menifee-fit.crosstechnow.com` & `https://menifee-fit.vercel.app`

---

## 1. Current Progress

Menifee-Fit is a functional, offline-first PE & FitnessGram Progressive Web App (PWA) built with React 19, Vite 8, Tailwind CSS v4, Firebase Auth/Firestore, and Vercel serverless functions. All core teacher, admin, reporting, and student-facing public records workflows are implemented and pushed to `main`.

### Completed Milestones (Git History)

1. **Core Offline-First PWA (`d816eaf`)**
   - Multi-year school classes (`schoolYears`) with historical archive support.
   - Periods 1–6 roster management with CSV/TSV file import and Excel/Google Sheets/Aeries paste (`csvParser.js`), student groups, and manual edits.
   - Preloaded FitnessGram assessments (Curl-Ups, Push-Ups, Mile Run, PACER Run, Shoulder Stretch, Trunk Lift) plus custom exercises.
   - Count and Timed stopwatch activity runners with offline IndexedDB persistence (`persistentLocalCache`) and Workbox service worker (`vite-plugin-pwa`).
2. **Reporting, Progress Cards & iOS Sign-In Fixes (`abd469a`, `e20adba`)**
   - Student progress cards (`StudentProgressCard.jsx`), printable batch reports (`BatchReportViewer.jsx`), multi-year history lookup, and CSV exports (`ReportsView.jsx`, `reportUtils.js`).
   - Added gender color coding to runner buttons and served `/__/firebase/init.json` on Vercel for iOS Safari/Firefox Google sign-in compatibility.
3. **Multi-Teacher School Accounts & Rankings (`c1e8fb3`)**
   - Shared school workspaces where each teacher owns private rosters/activities by default, with explicit student sharing (`sharedWithUids`) across colleagues at the same school (`schoolHelpers.js`).
   - Activity auto-save and school-wide gender/grade rankings in `ReportsView.jsx`.
4. **Invite-Only Governance & Super Admin Tools (`9895cfd`, `a3544e8`)**
   - Locked school workspace creation/deletion strictly to Super Admin (`ddprophoto@gmail.com`).
   - Added Super Admin school transfer (`adminMoveTeacherToSchool`), user suspension/disabling, and settings-close auto-save.
   - Added public-facing **Request Account** flow (`accountRequests` collection) with Super Admin approval queue.
   - Added `/api/send-invite` serverless endpoint supporting Resend or Gmail/SMTP via Nodemailer, with a 1-click pre-filled Gmail compose fallback (`inviteEmail.js`).
   - Replaced static `/__/firebase/init.json` on Vercel with dynamic `/api/firebase-init` so `authDomain` matches the active host.
5. **Access-Code-Gated Anonymous Public PE Records (`ec06b05`, `439eb70`, `8e2ebc9`)**
   - Built `/records` (`PublicRecordsPage.jsx`) displaying 100% anonymous top school, period (1–6), teacher, and gender records (zero student names, IDs, or PII).
   - Replaced open directory listing with a **School Access Code** gate (`publicRecords/{code}`, `allow get: if true; allow list: if isSuperAdmin();`) separate from teacher `joinCode`.
   - Added per-teacher opt-out toggle (`publicRecordsHiddenTeacherUids`) and fixed a persistence race condition so snapshots only sync after both students and activities finish loading for the active school year.
6. **Standalone Super Admin Login Portal & Copy/Paste UX (`cb89d1d`)**
   - Added dedicated `/admin` route (`vercel.json` + `App.jsx`) where Super Admin signs directly into the Admin Console without being tied to any individual school workspace, rejecting non-admin logins cleanly.
   - Fixed plain School Access Code copy/paste UX across Super Admin, Reports, and Public Records screens.
7. **Security Rules Hardening & Aeries Multi-Period Class List Uploader (Latest)**
   - Hardened `firestore.rules` (`isInvitedTeacherJoining()` self-only join checks + pending-email / join-code validation, plus `users/{uid}` `disabled` & `isSuperAdmin` self-write protections) and updated `joinWorkspaceByCode()` in `src/lib/dataStore.js`.
   - Added Aeries `"Class List by Section"` parser (`isAeriesClassListText`, `parseAeriesClassList`) in `src/lib/csvParser.js` and dedicated **Upload Class List from Aeries** multi-period import UI in `src/components/PeriodRosterManager.jsx`.

---

## 2. Architectural Decisions

| Area | Decision | Rationale |
| --- | --- | --- |
| **Frontend Stack** | React 19 + Vite 8 + Tailwind CSS v4 (SPA with History API routing for `/`, `/records`, `/admin`) | Fast builds, minimal dependencies, lightweight client-side routing via `vercel.json` rewrites without adding a router package. |
| **Offline-First Data Layer** | Firestore `persistentLocalCache` + `persistentMultipleTabManager` + `vite-plugin-pwa` (Workbox `autoUpdate`) | Teachers run timed miles and record scores on fields/tracks without Wi-Fi; writes queue locally and sync automatically when online. |
| **Dual Backend Adapter** | All reads/writes routed through `src/lib/dataStore.js` with a `demoMode` flag backed by `localStorage` (`menifee_fit_demo_data_v3`) | Enables full local offline demo testing of every role and workflow without touching production Firebase data. |
| **Same-Origin Google Auth Proxy** | `src/lib/firebase.js` sets `authDomain` to `window.location.hostname` on `menifee-fit.crosstechnow.com` and `menifee-fit.vercel.app`; `vercel.json` proxies `/__/auth/*` to `menifee-fit.firebaseapp.com` and `/__/firebase/init.json` to `/api/firebase-init` | Prevents iOS Safari, iOS Firefox, and standalone Home Screen PWAs from blocking Google redirect auth due to third-party cookie / ITP restrictions. Service worker denylists `/__/auth`, `/__/firebase`, and `/api/`. |
| **Multi-Tenant School Model** | `workspaces/{workspaceId}` contains `teacherUids`, `teacherEmails`, `teacherNames`, `pendingTeacherEmails`, `suspendedUids`; subcollections hold `schoolYears/{yearId}/students`, `activities`, and `reportBatches` | Supports multiple PE teachers under one school with private-by-default ownership (`student.teacherUid`) and opt-in cross-teacher sharing (`sharedWithUids`). |
| **Invite-Only & Standalone Admin** | Super Admin email (`ddprophoto@gmail.com`) is enforced in both `firestore.rules`, `api/send-invite.js`, and `src/lib/defaults.js`. Signing in at `/admin` bypasses workspace binding until Super Admin explicitly opens a school in support mode. | Prevents accidental creation of stray school workspaces under the administrator account and keeps school provisioning centralized. |
| **Zero-PII Public Records** | Pre-computed anonymous snapshots stored in `publicRecords/{accessCode}` (`computeAnonymousPublicRecords` + `buildPublicRecordsHash` debounced 1s sync in `App.jsx`). Firestore allows `get` by exact code, blocks public `list`. | Students cannot enumerate other schools or read any student PII; access code is completely decoupled from teacher workspace `joinCode`. |
| **Invite Email Delivery** | `/api/send-invite` verifies Super Admin Firebase ID token via Google Identity Toolkit REST API, then sends via Resend (`RESEND_API_KEY`) or Nodemailer SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`), returning `{ sent: false, needsConfig: true }` if unconfigured. | Works immediately out-of-the-box via 1-click pre-filled Gmail compose links while seamlessly upgrading to automated email delivery once Vercel env vars are set. |

---

## 3. Modified & Key Project Files

The working tree is currently clean (`git status` has no uncommitted changes). Below are the most recently modified files (from commits `a3544e8` → `cb89d1d`) and core architecture modules:

### Recently Modified (Latest Feature Cycle)
- **`src/App.jsx`** — Main application shell, route parsing (`/`, `/records`, `/admin`), Google redirect auth lifecycle, standalone Super Admin login portal, workspace/year/student/activity subscriptions, debounced `publicRecords` auto-sync, and settings modal.
- **`src/components/SuperAdminPanel.jsx`** — Super Admin Console: school workspace CRUD, teacher invite/transfer/suspend/disable, `accountRequests` approval queue, school support mode switcher, and School Access Code management.
- **`src/components/PublicRecordsPage.jsx`** — Student-facing `/records` view with `sessionStorage` code unlock, school branding header, and filters by exercise, teacher, period (1–6), and gender.
- **`src/components/ReportsView.jsx`** — Period/school-wide reports, gender & grade rankings, public records toggle/copy-code controls, per-teacher hide toggle, batch report generation, and CSV exports.
- **`src/lib/dataStore.js`** — Complete Firestore + Demo Mode data layer (workspaces, users, account requests, school years, students, activities, report batches, public records sync/lookup).
- **`src/lib/recordsUtils.js`** — Access code normalization/generation (`normalizeRecordsAccessCode`, `generateRecordsAccessCode`), anonymous record aggregation (`computeAnonymousPublicRecords`), and snapshot hashing (`buildPublicRecordsHash`).
- **`firestore.rules`** — Security rules for `publicRecords/{code}`, `accountRequests`, `users`, and `workspaces` (with subcollections).
- **`vercel.json`** — Rewrites for `/__/firebase/init.json`, `/__/auth/:path*`, `/records`, and `/admin`.
- **`api/firebase-init.js`** — Dynamic Firebase web config JSON matching request host.
- **`api/send-invite.js`** & **`src/lib/inviteEmail.js`** — Verified Super Admin teacher invite email API (Resend / Gmail SMTP) and client Gmail-draft fallback.

### Other Core Modules
- **`src/lib/firebase.js`** — Firebase initialization, same-origin `authDomain` selection, and persistent multi-tab Firestore cache.
- **`src/lib/defaults.js`** — `SUPER_ADMIN_EMAILS`, `DEFAULT_EXERCISES`, periods, logo resizing, theme presets.
- **`src/lib/schoolHelpers.js`**, **`src/lib/csvParser.js`**, **`src/lib/formatters.js`**, **`src/lib/reportUtils.js`** — Ownership/sharing helpers, roster parsing, time/CSV formatters, and progress report calculations.
- **`src/components/ActivitiesHub.jsx`**, **`ActivityRunner.jsx`**, **`PeriodRosterManager.jsx`**, **`ExercisesAndYearsManager.jsx`**, **`StudentProgressCard.jsx`**, **`BatchReportViewer.jsx`**, **`OfflineSyncBadge.jsx`**, **`ErrorBoundary.jsx`** — Core teacher PE workflow UI.
- **`vite.config.js`** — Vite + React + Tailwind v4 + `vite-plugin-pwa` + non-Vercel static `__/firebase/init.json` fallback plugin.

---

## 4. Exact Next Steps

### Step 1: Production Deployment & Config Verification (Immediate)
1. **Publish Latest `firestore.rules` in Firebase Console**
   - Copy the current `firestore.rules` (updated in `8e2ebc9`) to **Firebase Console → Firestore Database → Rules** and click **Publish**.
   - Confirm `publicRecords/{code}` has `allow get: if true; allow list: if isSuperAdmin();` and `accountRequests` allows pending creates.
2. **Configure Automated Invite Emails in Vercel (Optional if using Gmail button)**
   - In **Vercel → Project Settings → Environment Variables**, configure either:
     - `GMAIL_USER` + `GMAIL_APP_PASSWORD` (Google 16-char App Password), **or**
     - `RESEND_API_KEY` + `RESEND_FROM`
   - Redeploy Vercel after adding variables and test sending an invite from `/admin`.
3. **Run Production Smoke Tests on `menifee-fit.crosstechnow.com`**
   - **Super Admin (`/admin`):** Sign in with `ddprophoto@gmail.com` → verify direct landing in Admin Console → verify non-admin email is rejected on `/admin` → enter a school in Support Mode and exit back to Admin Console.
   - **Teacher Sign-In (Desktop + iOS Safari/Firefox + Installed PWA):** Verify Google Sign-In works via same-origin `/__/auth/handler` and Request Account form creates a pending item visible in Super Admin.
   - **Public Student Records (`/records`):** Enable public records for a school → copy plain School Access Code → open `/records` in an incognito window → paste code → verify anonymous records display by activity, teacher, period, and gender → record a new high score as a teacher and confirm `/records` reflects the update after refresh.

### Step 2: Security Rules Hardening (Done in Code — Publish in Step 1)
- [x] Tightened `isInvitedTeacherJoining()` in `firestore.rules` to enforce:
  - Caller is not suspended in the workspace and not disabled in `users/{uid}`.
  - Caller can only append their own `uid` to `teacherUids` (preserving all existing members) and can only set their own key in `teacherEmails` (matching their auth email) and `teacherNames`.
  - Requires either a verified pending email invite (`pendingTeacherEmails` removing only the caller's email, plus optional removal of at most one `pendingTeacherNames` key) **or** a matching 6-character School Join Code (`lastJoinedWithCode == resource.data.joinCode`, paired with `joinWorkspaceByCode` in `src/lib/dataStore.js`).
- [x] Tightened `users/{uid}` `create` and `update` rules in `firestore.rules` so non-admins cannot set `isSuperAdmin: true`, spoof `uid`, or alter their `disabled` flag (even when `disabled` is absent on legacy user docs).

### Step 3: Documentation & Code Quality Improvements
1. **Update `SETUP_GUIDE.md` and `README.md`**
   - Document the standalone Super Admin portal (`/admin`), the Access-Code-Gated Student Public Records board (`/records`), per-teacher opt-out controls, and multi-teacher School Accounts / student sharing.
2. **Code-Split the Production Bundle**
   - `npm run build` currently emits a single `~1.13 MB` JS chunk (`dist/assets/index-*.js`, triggering Vite's >500 kB warning).
   - Lazy-load `SuperAdminPanel`, `PublicRecordsPage`, and `ReportsView` via `React.lazy` + `Suspense` so teachers opening the app on the field load a much smaller initial bundle.
3. **Add Automated Unit Tests (Vitest)**
   - Add Vitest to cover pure business logic in `src/lib/recordsUtils.js` (zero-PII guarantees, best-score tie/min/max logic, hidden teachers), `src/lib/csvParser.js`, `src/lib/formatters.js`, and `src/lib/reportUtils.js`.
4. **Verify Multi-Year Behavior for Public Records**
   - Currently, `App.jsx` syncs `publicRecords/{code}` only for the currently selected non-archived `activeYear`. Decide whether schools want all-time school records across archived years or strictly current-year records, and document/implement accordingly.

---

## 5. Quick Start Commands

```bash
# Install dependencies
npm install

# Run local dev server (supports Demo Mode or .env.local Firebase config)
npm run dev

# Run linter (oxlint)
npm run lint

# Build production bundle + PWA service worker
npm run build
```
