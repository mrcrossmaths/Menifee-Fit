# Menifee-Fit — Project Handoff

**Last Updated:** December 4, 2026 (Evening Session)  
**Branch:** `main` (in sync with `origin/main`)  
**Latest Commit:** `e0fd33f` — *Hide redundant teacher badge on own roster and remove duplicate per-period remove-all button*  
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
7. **Security Rules Hardening & Aeries Multi-Period Class List Uploader (`5b1ccd3`)**
   - Hardened `firestore.rules` (`isInvitedTeacherJoining()` self-only join checks + pending-email / join-code validation + disabled-user check, plus `users/{uid}` `disabled` & `isSuperAdmin` self-write protections) and updated `joinWorkspaceByCode()` in `src/lib/dataStore.js`.
   - Added Aeries `"Class List by Section"` parser (`isAeriesClassListText`, `parseAeriesClassList`) in `src/lib/csvParser.js` supporting 1-column & 2-up rows, multi-page section merging, compound/hyphenated/suffix `"Last, First"` splitting, Gender/Grade normalization, and `Total Students` verification (verified against a real 6-period / 164-student Harvest Hill export).
   - Added dedicated **Upload Class List from Aeries** multi-period import UI in `src/components/PeriodRosterManager.jsx` with built-in export instructions, per-period checkboxes, target period remapping, student preview tables, and auto-detection if dropped/pasted into the regular CSV uploader.
8. **Roster Bulk Management, Same-School Teacher Move & UI Cleanup (`7790923`, `e0fd33f`)**
   - Added `bulkDeleteStudents()` and `bulkMoveStudentsToTeacher()` in `src/lib/dataStore.js`.
   - Added multi-select row checkboxes + header **Select All** checkbox with a bulk action bar (**Remove Selected (N)** and **Move to Teacher / Period**) in `src/components/PeriodRosterManager.jsx`.
   - Added **Remove All Periods (N)** (with `REMOVE` typed confirmation) in the top Class Rosters bar, and a direct per-student **Move** modal to transfer ownership + period to another active teacher in the same school.
   - Cleaned up roster rows: hid the redundant teacher-name badge when a teacher views their own students in **My Students** mode (still shown for Super Admin, **All School**, and **Shared With Me** students) and removed the redundant per-period remove-all button.

### Session Verification Notes (Dec 4, 2026)
- **Automated Invite Emails:** Confirmed working end-to-end (initial missed email was simply a typo in the test address; re-testing with the correct email delivered cleanly).
- **Firebase Dynamic Links Shutdown Banner:** Confirmed **not applicable** to Menifee-Fit (app uses standard web Google Sign-In via `GoogleAuthProvider` and same-origin `/__/auth/*` proxy, with zero email-link auth, Dynamic Links, or Cordova usage).
- **Watch Item — Transient Super Admin First-Login Auth Error:** User saw a brief authorization error once when signing in as Super Admin that resolved immediately on page refresh (likely Firestore rules propagation delay, first-login token-handoff race on `upsertUserRecord`, or stale PWA SW cache). Capture the exact error message if it recurs; if it's `Access Restricted / Missing or insufficient permissions`, add an ID-token refresh + retry on `upsertUserRecord` in `src/App.jsx`.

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

The working tree is currently clean (`git status` has no uncommitted changes). Below are the most recently modified files (from commits `a3544e8` → `e0fd33f`) and core architecture modules:

### Recently Modified (Latest Feature Cycle)
- **`src/components/PeriodRosterManager.jsx`** — Aeries multi-period Class List uploader (with instructions, checkboxes, period mapping, preview), multi-select checkboxes + bulk remove/move bar, Remove All Periods (`REMOVE` prompt), per-student Move-to-Teacher modal, and cleaner student row badges.
- **`src/lib/csvParser.js`** — Aeries `"Class List by Section"` detector & parser (`isAeriesClassListText`, `parseAeriesClassList`) plus `Stu Id` / `Gndr` / `Student Name` support in `parseRosterText`.
- **`src/lib/dataStore.js`** — Complete Firestore + Demo Mode data layer, including `bulkDeleteStudents()`, `bulkMoveStudentsToTeacher()`, `lastJoinedWithCode` in `joinWorkspaceByCode()`, and public records sync/lookup.
- **`firestore.rules`** — Hardened rules for `publicRecords/{code}`, `accountRequests`, `users/{uid}` (strict `disabled` & `isSuperAdmin` protection), and `workspaces` (`isInvitedTeacherJoining()` self-only join + pending-email / join-code validation).
- **`src/App.jsx`** — Main application shell, route parsing (`/`, `/records`, `/admin`), Google redirect auth lifecycle, standalone Super Admin login portal, workspace/year/student/activity subscriptions, debounced `publicRecords` auto-sync, `isSuperAdmin` prop passed to `PeriodRosterManager`, and settings modal.
- **`src/components/SuperAdminPanel.jsx`** — Super Admin Console: school workspace CRUD, teacher invite/transfer/suspend/disable, `accountRequests` approval queue, school support mode switcher, and School Access Code management.
- **`src/components/PublicRecordsPage.jsx`** — Student-facing `/records` view with `sessionStorage` code unlock, school branding header, and filters by exercise, teacher, period (1–6), and gender.
- **`src/components/ReportsView.jsx`** — Period/school-wide reports, gender & grade rankings, public records toggle/copy-code controls, per-teacher hide toggle, batch report generation, and CSV exports.
- **`src/lib/recordsUtils.js`** — Access code normalization/generation (`normalizeRecordsAccessCode`, `generateRecordsAccessCode`), anonymous record aggregation (`computeAnonymousPublicRecords`), and snapshot hashing (`buildPublicRecordsHash`).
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

### Step 1: Production Deployment & Smoke Test Verification (Immediate)
1. **Confirm Latest Hardened `firestore.rules` Are Published in Firebase Console**
   - Ensure the rules from commit `5b1ccd3` are pasted and published in **Firebase Console → Firestore Database → Rules**.
2. **Smoke Test New Roster Features on `menifee-fit.crosstechnow.com`**
   - Upload an Aeries `Class List by Section` `.txt` file under **Rosters → Upload Class List from Aeries** and confirm all periods populate cleanly.
   - Test **Select All → Remove Selected**, **Move** (single & bulk) to another teacher in the same school, and **Remove All Periods**.
   - Verify teacher-name badge is hidden on a teacher's own roster and visible for Super Admin / **All School** / **Shared With Me**.
3. **Smoke Test Core Flows & Capture Any Transient Auth Error**
   - Verify `/admin`, teacher sign-in on iOS Safari/Firefox/PWA, and `/records` with a School Access Code.
   - If the transient Super Admin first-login authorization error appears again, note its exact text so we can add an ID-token refresh + retry on `upsertUserRecord` in `src/App.jsx`.

### Step 2: Optional UX & Polish Follow-Ups
1. **Scroll-to-Banner on `SuperAdminPanel.jsx` Invite Actions**
   - When clicking **Send Sign-In Email** down in a school card, scroll the top status/fallback banner into view (or show inline feedback next to the button) so admins always see confirmation/errors immediately.
2. **Update `SETUP_GUIDE.md` and `README.md`**
   - Document `/admin`, `/records`, **Upload Class List from Aeries** (with teacher export instructions), bulk roster management, and same-school teacher transfers.
3. **Code-Split the Production Bundle**
   - `npm run build` currently emits a single `~1.16 MB` JS chunk (`dist/assets/index-*.js`, triggering Vite's >500 kB warning).
   - Lazy-load `SuperAdminPanel`, `PublicRecordsPage`, and `ReportsView` via `React.lazy` + `Suspense` so teachers on the field load a smaller initial bundle.
4. **Add Automated Unit Tests (Vitest)**
   - Cover pure business logic in `src/lib/csvParser.js` (Aeries + CSV), `src/lib/recordsUtils.js` (zero-PII guarantees, min/max records, hidden teachers), `src/lib/formatters.js`, and `src/lib/reportUtils.js`.
5. **Decide Multi-Year Scope for Public Records**
   - Currently `App.jsx` syncs `publicRecords/{code}` only for the active non-archived `activeYear`. Decide whether schools want current-year records only or all-time records across archived years.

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
