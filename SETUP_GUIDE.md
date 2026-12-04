# Menifee-Fit — Complete Setup Guide (GitHub, Firebase, Vercel & PWA)

This guide walks you through everything you need to deploy **Menifee-Fit** for your PE teachers with offline support, cloud sync, and authentication.

---

## 1. Local Development (Already Created on Your Desktop)

Your project folder is at:
```bash
~/Desktop/Menifee-Fit
```

To run it locally:
```bash
cd ~/Desktop/Menifee-Fit
npm run dev
```
> **Tip:** Before you configure Firebase, clicking **"Launch Local Offline Demo Mode"** lets you test every screen (6 periods, CSV roster upload, Count & Timed FitnessGram activities, and CSV export) immediately in your browser.

---

## 2. Firebase Setup (Authentication + Offline-Capable Firestore Database)

1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Create a project** (e.g., `menifee-fit`).
   - Google Analytics is optional (you can disable it to keep setup simple).
2. **Enable Authentication:**
   - In the left menu, go to **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable:
     - **Google** (recommended so teachers can sign in with their `@menifeeusd.org` Google accounts!)
     - **Email/Password** (optional backup sign-in method)
3. **Create the Firestore Database:**
   - Go to **Build → Firestore Database → Create database**.
   - Choose a nearby location (e.g., `us-west1` or `us-west2` for Southern California).
   - Start in **Production mode** (we will apply the exact security rules next).
4. **Apply Firestore Security Rules (Includes Super Admin Access):**
   - Open the **Rules** tab in Firestore Database.
   - Copy and paste the contents of `firestore.rules` from this project folder and click **Publish**.
   - **Super Admin Account:** Sign in with **`ddprophoto@gmail.com`** (via Google or Email/Password). Both the app UI and `firestore.rules` automatically grant `ddprophoto@gmail.com` the **Super Admin** tab with full read/write support access to every teacher's workspace, rosters, activities, logos, and user accounts (add, pre-assign, suspend, remove, or disable users).
5. **Register the Web App & Copy Your Keys:**
   - Click the **Gear icon → Project settings → General**.
   - Under **Your apps**, click the **Web (`</>`)** icon, name it `Menifee-Fit Web`, and click **Register app**.
   - Copy the `firebaseConfig` values into a new file named `.env.local` in `~/Desktop/Menifee-Fit`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id

# Optional: uncomment to require an invite code when teachers create an Email/Password account
# VITE_TEACHER_INVITE_CODE=MENIFEE-PE-2026
```

> **Important:** `.env.local` is already listed in `.gitignore` so your keys will **never** be committed to GitHub.

---

## 3. GitHub Setup

1. Go to [GitHub](https://github.com/new) and create a new repository named **`Menifee-Fit`** (Private or Public — Private is recommended for school projects; do **not** initialize with a README or `.gitignore` since they already exist locally).
2. In your Mac Terminal, initialize and push your local folder:

```bash
cd ~/Desktop/Menifee-Fit
git init
git add .
git commit -m "Initial commit: Menifee-Fit PE & FitnessGram PWA"
git branch -M main
git remote add origin https://github.com/<YOUR-GITHUB-USERNAME>/Menifee-Fit.git
git push -u origin main
```

---

## 4. Vercel Setup (Hosting & Automatic Deployments)

1. Go to [Vercel](https://vercel.com/) and click **Add New… → Project**.
2. Import your **`Menifee-Fit`** GitHub repository.
3. Verify Build Settings (Vercel detects Vite automatically):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Open **Environment Variables** and add each key from your `.env.local`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - **Automatic Teacher Sign-In Emails (Recommended — pick one):**
     - **Gmail SMTP (free with a Google App Password):**
       - `GMAIL_USER` = `ddprophoto@gmail.com`
       - `GMAIL_APP_PASSWORD` = *(16-character App Password from Google Account → Security → 2-Step Verification → App passwords)*
     - **OR Resend:**
       - `RESEND_API_KEY` = `re_...`
       - `RESEND_FROM` = `Menifee-Fit <invites@yourdomain.com>` *(optional)*
     - *(If neither is set, Super Admin still provides a 1-click "Open Pre-Filled Invite in Gmail" button whenever you add or approve a teacher.)*
5. Click **Deploy**.
6. **CRITICAL FINAL STEP — Authorize Your Domains & OAuth Redirect URIs:**
   - **Firebase Console → Authentication → Settings → Authorized domains:**
     Add both `menifee-fit.crosstechnow.com` and `menifee-fit.vercel.app`.
   - **Google Cloud Console → APIs & Services → Credentials → Web client (auto created by Google Service) → Authorized redirect URIs:**
     Make sure these redirect URIs are listed so same-origin Google Sign-In works on iPhone, iPad, Safari, Firefox, and Chrome:
     - `https://menifee-fit.crosstechnow.com/__/auth/handler`
     - `https://menifee-fit.vercel.app/__/auth/handler`
     - `https://menifee-fit.firebaseapp.com/__/auth/handler`
   - **Firestore Rules:** Paste the latest `firestore.rules` into **Firebase Console → Firestore Database → Rules** and click **Publish** (required for the new `accountRequests` approval queue).

---

## 5. Installing on PE Teacher Devices for Offline Field Use (PWA)

Because **Menifee-Fit** uses `vite-plugin-pwa` (Workbox service worker) and Firestore's `persistentLocalCache`:
- **iPad / iPhone (Safari):** Open your Vercel URL → Sign in once while on school Wi-Fi → Tap **Share → Add to Home Screen**.
- **Android / Chromebook (Chrome):** Open your Vercel URL → Sign in once → Click the **Install App** icon in the address bar.
- **On the Field / Track (No Wi-Fi):** Open the installed app icon. The status badge switches to **Offline (Saving Locally)**. Teachers can create activities, enter counts, and time mile runs offline. When they walk back into Wi-Fi, everything automatically syncs and the badge turns green (**Cloud Synced**).

---

## 6. CSV Roster Upload Format

Each period (Periods 1–6) accepts `.csv`, `.tsv`, or direct copy-paste from Excel / Google Sheets / Aeries with these columns (headers are auto-detected in any order):

```csv
First Name,Last Name,Student ID,Gender,Grade Level
Maya,Lin,104821,Female,7
Liam,Vance,104822,Male,7
```
