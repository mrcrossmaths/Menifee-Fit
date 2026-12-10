# Menifee-Fit — Comprehensive User & Feature Guide

**Menifee-Fit** is an offline-first PE & FitnessGram Progressive Web App (PWA) designed for middle school and K–12 PE departments running Periods 1–6 on iPads, phones, and desktop computers.

> **In-App Access & Feedback:** Once signed in, teachers and administrators can open this guide anytime from the **❓ Help & Features** button in the top header (desktop), inside the **☰ Menu** (iPad/iPhone), or via the floating **❓ Help & Features** button in the bottom-left corner on desktop. Use the **💡 Feature / Bug Report** tab inside the Help modal to recommend new features, report bugs, or ask questions directly to the administrator's inbox.

---

## Table of Contents

1. [Quick Start & Sign-In](#1-quick-start--sign-in)
2. [Class Rosters & Aeries Import (Periods 1–6)](#2-class-rosters--aeries-import-periods-16)
3. [Activities & Stopwatch Timer](#3-activities--stopwatch-timer)
4. [Exercises & School Years (Historical Archive)](#4-exercises--school-years-historical-archive)
5. [Reports, Rankings & Student Progress Cards](#5-reports-rankings--student-progress-cards)
6. [Public Student Records Board (`/records`)](#6-public-student-records-board-records)
7. [Branding, Logo, Settings & Co-Teachers](#7-branding-logo-settings--co-teachers)
8. [Offline Field Use & iPad / iPhone Tips](#8-offline-field-use--ipad--iphone-tips)
9. [Super Admin Console (`/admin`)](#9-super-admin-console-admin)
10. [Screenshot Capture Checklist](#10-screenshot-capture-checklist)

---

## 1. Quick Start & Sign-In

### 1.1 Signing In with Google (Invite-Only Access)
1. Go to `https://menifee-fit.crosstechnow.com` and tap **Sign in with Google** using your School Google Account once your administrator has added you to your school.
2. **Need an account?** Tap **Request Teacher Account** on the sign-in screen and enter your **Full Name**, **School Name**, and **School Google Email Address**. Allow **up to 48 hours** for administrator approval—you will receive an email once your account is ready.
3. **Already signed in before school assignment?** On the *Account Pending School Assignment* screen you can:
   - Tap **Check Again** if your administrator just added you.
   - Submit your school name under **Request Access for Your School**.
   - Click **Have a 6-character School Join Code?** and enter the Join Code provided by a PE colleague at your school.

![Menifee-Fit Teacher Sign-In screen](public/guide/01-signin-and-home.png)

### 1.2 Navigating Menifee-Fit (Desktop, iPad & iPhone)
- **Desktop Header (`xl+` screens):** Displays your uploaded school logo, school name, **Cloud Synced / Offline** status badge, **Year** switcher dropdown, **Logo & Settings**, **❓ Help & Features**, and **Sign Out**, with primary tabs directly below.
- **iPad & Phone Compact Bar:** Tap the **☰ Hamburger Menu** in the top-right to switch tabs, change school years, open **Logo & Settings**, open **❓ Help & Features**, or **Sign Out**.
- **Primary Teacher Tabs:**
  - **Activities & Timer** — Create and run Count or Timed FitnessGram assessments.
  - **Rosters (Periods 1–6)** — Import Aeries/CSV class lists, manage groups, share or move students.
  - **Exercises & School Years** — Create/archive school years and manage default + custom exercises.
  - **Reports & Progress** — Class summaries, printable/shareable progress cards, rankings, CSV matrices, and multi-year history.

![Signed-in top header bar and navigation tabs](public/guide/02-navigation-header.png)

### 1.3 Five-Minute First-Day Setup Checklist
1. Confirm the active **Year** in the top header (or create the new school year under **Exercises & School Years**).
2. Open **Logo & Settings** to verify **Your Teacher Display Name**, upload your school/department logo, and choose your **Theme Color**.
3. Open **Rosters (Periods 1–6)** and upload your **Aeries Class List (.txt)** to populate all 6 periods in one step.
4. Open **Activities & Timer**, tap **+ New Activity**, and run your first assessment!

---

## 2. Class Rosters & Aeries Import (Periods 1–6)

### 2.1 Upload All Periods at Once from Aeries (Recommended)
1. In **Aeries**, navigate to **Reports → Class List by Section**.
2. Choose **Text File** (comma-delimited `.txt` or `.csv`) as the export format and run/download the report.
3. In Menifee-Fit, open **Rosters (Periods 1–6)** and click **Upload Class List from Aeries**.
4. Drag and drop your file onto the upload box, click **Choose Aeries File**, or paste the raw text.
   - Menifee-Fit automatically detects each **Period (1–6)**, merges multi-page sections, splits `"Last, First"` names (including hyphenated/compound names and suffixes), and maps **Student ID, Grade, and Gender**.
   - Even if you drop an Aeries file into the standard CSV uploader, Menifee-Fit detects the Aeries format and switches automatically.
5. Check or uncheck the sections you want to import, optionally remap a section to a different target Period (1–6), preview students if desired, and click **Import**.
6. **Updating rosters later:** Re-importing a fresh Aeries export matches existing students by **Student ID**, updating student info without creating duplicates.

![Upload Class List from Aeries multi-period preview](public/guide/03-aeries-upload.png)

### 2.2 Single-Period CSV / Spreadsheet Paste & Manual Add
- Click **Upload CSV / Bulk Paste** to upload a `.csv`/`.tsv` file or paste rows directly from Excel or Google Sheets into the currently selected Period.
- Click **CSV Template** to download a ready-to-use spreadsheet template (`First Name, Last Name, Student ID, Gender, Grade Level, Group`), or **Export CSV** to download your current period's roster.
- Use the **Add Student** form at the bottom to add a single mid-year transfer student immediately, or click **Edit** on any student row to adjust name, ID, gender, grade, group, or period inline.

![Rosters Period 1–6 tabs, groups, and student table](public/guide/04-roster-management.png)

### 2.3 Custom Period Labels, Student Groups & Auto-Split
- Click **Rename Period** to give any period a custom label (e.g., `Period 1 — 7th PE`).
- Create custom **Student Groups** (e.g., `Group A`, `Group B`, `Squad 1`) with the **+ Group** form.
- Click **Auto-split class: 2 Groups / 3 Groups / 4 Groups** to evenly divide active students across groups in one click—great for station rotations or smaller Mile Run heats.

### 2.4 Multi-Select Bulk Actions, Same-School Transfers & Removing Students
- Check individual student rows—or click the header **Select All** checkbox—to select students in the current filtered view.
- Use the bulk action bar to:
  - **Remove Selected (N)** — Delete checked students from the period.
  - **Move Selected** — Transfer ownership and/or period to another active teacher at your school.
- Click **Move** on any individual student row to transfer that student directly to another teacher and/or period.
- Click **Remove All Periods (N)** in the top bar (protected by a typed `REMOVE` confirmation) to clear all periods before a clean re-import.

![Multi-select checkboxes with bulk Remove and Move bar](public/guide/05-bulk-roster-move.png)

### 2.5 Multi-Teacher Schools: My Students vs. All School & Sharing
- **My Students (Default):** Shows students you own plus any students a colleague has explicitly shared with you.
- **All School:** View every PE student at your school, with an optional dropdown to filter by a specific teacher.
- **Share Period with Co-Teacher:** Share or unshare an entire period with a colleague (ideal for combined classes or substitute coverage), or click **Share** on an individual student row.

---

## 3. Activities & Stopwatch Timer

### 3.1 Creating a Count or Timed Activity
1. Open **Activities & Timer**, select **My Classes** (default) or **All School**, and choose **Period 1–6**.
2. Click **+ New Activity**.
3. Pick any built-in FitnessGram exercise or custom exercise (or click **+ Add Custom Exercise** right inside the form).
4. Confirm **Activity Type**: **Count (Input Box)** or **Time (Stopwatch)**—this auto-fills from the exercise default but can be switched anytime.
5. Verify the **Activity Date** and optional **Activity Label**.
6. Choose participating students:
   - **All Students**
   - **By Student Group(s)** (pick one or more group pills)
   - **Pick Specific Students**
   - Optional **All Genders / Female Only / Male Only** filter (ideal for running boys and girls heats separately).
7. Tap **Create & Open Stopwatch Timer →** or **Create & Open Score Entry →**.

![New Activity creator with Count/Time toggle and student filters](public/guide/06-create-activity.png)

### 3.2 Running a Timed Activity (High-Density iPad Stopwatch)
- **Built for Large Classes:** Compact grid fits 50+ students on one iPad screen, color-coded by gender (**blue** for Male, **rose** for Female) with a drag-scroll guard so scrolling never triggers an accidental finish tap.
- **Start:** Tap **Start** in the dark top stopwatch bar when the run begins.
- **Tap to Finish:** As each student crosses the finish line, tap their card once to record their exact time (`MM:SS.t`). Finished cards turn **dark green** and move to the **Finished / Recorded** section when sorted by *Unfinished First*.
- **Undo Accidental Tap:** Tap a finished student's green card again to clear their finish time immediately.
- **Stop & Auto-Stop:** Tap **Stop** to pause manually, or let the clock **auto-stop** automatically when every student has finished or been marked Absent/Exempt. Tap **Reset Clock** to zero the clock (previously recorded student times remain untouched).
- **Manual Time Edits & Absences:** While the clock is stopped, tap **Edit** on any student card to type or correct a time (e.g., `7:42.5` or `465`), or tap **Abs** to mark them absent.

![Timed Mile Run stopwatch runner with gender-coded cards](public/guide/07-timed-stopwatch.png)

### 3.3 Laps & Splits Timer (Mile Run, Sprints & XC)
- **Set Up Splits:** While creating or editing a **Timed** activity, open **Laps & Splits** and either tick **Track laps / splits**, click a preset (**Mile Run — 4 × 400m Laps**, **800m**, **1600m**, **3200m**, **200m/400m sprint splits**, **3 Mile XC mile splits**), or enter the **Number of splits** and label each one (e.g., `Lap 1`, `Lap 2`, `Lap 3`, `Finish`; or `100m`, `200m`, `300m`, `400m`). Label styles can rebuild automatically as Laps, Distances, Miles, or generic Splits.
- **Finish Time Still Drives Reports:** The **last split** is the finish — its time becomes the activity `timeMs`, so FitnessGram scoring, records, rankings, and reports work exactly as before. Selecting the **Mile Run** exercise suggests 4 × 400m laps automatically for a new activity.
- **Locked After Scoring:** Laps and splits can only be changed while the activity has **no recorded scores**. Once scores exist, the setup is shown read-only.
- **One Line Per Student:** During the run the timer shows one row per student — sorted by **last name** by default, with **Unfinished First** and **First Name** options in the Sort dropdown. Tap anywhere on a row (or its **Record** button) each time that student crosses a split mark. Each row shows the next split, its recorded splits, and the running split count.
- **Undo & Manual Edits:** Tap **↶ Undo** on a row to remove that runner's last split tap (works while the clock is running), or **✎ Edit** with the clock stopped to type times in by hand. Entering either the **Cumulative** clock time or the **Split (lap)** time fills in the other automatically; rows may be left blank if a split was missed.
- **Absent / Exempt:** **Abs** and **Ex** flag non-participants; the clock auto-stops once every student has finished all splits or been flagged.

### 3.4 Entering Count Scores, Shoulder Stretch & Auto-Save
- **Rapid Keyboard & Touch Entry:** Type each student's count (reps, laps, inches) in their box, or tap **− / +** steppers. Press **Enter** to jump straight to the next student's input box.
- **Shoulder Stretch Helper:** Tap the **L** and **R** pass buttons to record Left/Right pass results—Menifee-Fit automatically calculates `0`, `1`, or `2` and saves `L:Y/N R:Y/N`.
- **Absent / Exempt:** Tap **Absent** or **Exempt** on any row to mark non-participants (tap again to clear).
- **Automatic Saving:** Every score or finish time auto-saves within **1.5 seconds** (shown by the **Saved ✓** badge) and saves immediately when tapping **Stop**, **Complete**, or **← Back**.
- **Reopening Sessions:** Tap **Complete** when finished. Any saved activity can be reopened from the list later for make-ups or score corrections.

![Count score entry list with steppers and Absent/Exempt toggles](public/guide/08-count-score-entry.png)

---

## 4. Exercises & School Years (Historical Archive)

### 4.1 School Year Classes
- Each school year contains its own Periods 1–6 rosters and activity history.
- At the start of a new school year, go to **Exercises & School Years**, enter a **School Year Label** (e.g., `2026-2027`) and optional description, and click **+ Create School Year**.
- Switch years anytime using **Open Year** or the **Year** dropdown in the top header.
- Click **Archive** on completed years to label them **Historical** (or **Restore** anytime). Archived years stay preserved for **Multi-Year History** reports.

### 4.2 Core FitnessGram Assessments & Custom Exercises
Menifee-Fit comes preloaded with all 6 core FitnessGram assessments:
1. **Curl-Ups** — Count (`reps`)
2. **Push-Ups** — Count (`reps`)
3. **Mile Run** — Timed (`time`)
4. **PACER Run** — Count (`laps`)
5. **Shoulder Stretch** — Count (`sides (0-2)`)
6. **Trunk Lift (Trunk Fit)** — Count (`inches`)

Add unlimited **Custom Exercises** (such as *Sit & Reach*, *Plank Hold*, *400m Dash*, or *Broad Jump*) by entering a Name, Default Type (**Count / Score** or **Timed**), Unit Label, and optional Notes. Deleting a custom exercise removes it from new activity forms while preserving all past recorded scores.

![School Year Classes archive and FitnessGram / Custom Exercises manager](public/guide/09-school-years-exercises.png)

---

## 5. Reports, Rankings & Student Progress Cards

Open **Reports & Progress** to access five reporting tools (all filterable by **My Classes / All School**, **Teacher**, **Period 1–6 / All 6 Periods**, and student search):

### 5.1 Class Summary
- Choose **Single Activity Session** or **By Exercise** to view **Assessed** counts, **Class Average**, and **Class Best** with your school's branded header.
- Click **Print / Save PDF** or **Export CSV**.

![Class Summary report with branded school header and averages](public/guide/10-reports-class-summary.png)

### 5.2 Individual & Batch Student Progress Reports
- Switch between **Full-Year FitnessGram Progress Report** (all exercises) and **Single Exercise Progress Report**.
- Select any student to preview their branded **Student Progress Card** with baseline vs. latest/best progress.
- Check specific students—or tap **Select All**—and click:
  - **Print Batch (1 Per Page)** — Opens a clean 1-student-per-page print/PDF layout.
  - **Create Shareable Batch Link** — Saves a teacher-authenticated report link (`?report=...`) you can email to yourself or colleagues for printing later (also listed under **Saved Batch Links**).

![Individual & Batch Reports with Student Progress Card preview](public/guide/11-batch-progress-cards.png)

### 5.3 School Rankings (Gender & Grade)
- Automatically expands to **All School / All 6 Periods** so you can view school-wide leaders by **Exercise**, **Personal Best vs. Latest**, **Gender**, and **Grade Level**.
- Toggle between **Overall** ranking and **Grouped by Grade & Gender**, review division leader cards, and click **Export CSV**.

![School Rankings leaderboard by Exercise, Gender, and Grade](public/guide/12-school-rankings.png)

### 5.4 FitnessGram Matrix
- Displays every student in a spreadsheet-style grid with columns for all exercises.
- Switch between **Latest** and **Best** scores and click **Export CSV** for easy transfer into Aeries or state FitnessGram submissions.

### 5.5 Multi-Year Student History
- Searches across **every active and archived school year** in your school workspace—type a student's name or Student ID to view their multi-year fitness progression.

---

## 6. Public Student Records Board (`/records`)

Menifee-Fit includes an optional, **100% anonymous** student records board at `/records`:
- **Zero Student PII:** Displays only top scores by **Overall School**, **Teacher**, **Period (1–6)**, and **Gender**. No student names, IDs, or personal details are ever stored or displayed in public records.
- **School Access Code Gate:** Protected by a dedicated **School Access Code** (e.g., `MVMSPE`) that is completely separate from your private Teacher Join Code. Students can only unlock their own school and cannot browse other schools.
- **How to Enable:**
  1. Click **Enable School Records Page** from the banner at the top of **Reports & Progress** (or inside **Logo & Settings**).
  2. Customize your **Student School Access Code** (4–20 letters/numbers) inside **Logo & Settings** if desired.
  3. Click **Copy Code** and **Copy Link** to share with students on your whiteboard or Google Classroom.
- **Per-Teacher Opt-Out:** Any teacher can uncheck **Include my classes on the school records page** inside **Logo & Settings** to exclude their own classes at any time.
- **Automatic Sync:** Records refresh automatically whenever scores change in your active school year (or click **Refresh Records Now** inside **Logo & Settings**).

![Unlocked Public Student Records board (/records)](public/guide/13-public-student-records.png)

---

## 7. Branding, Logo, Settings & Co-Teachers

Open **Logo & Settings** from the top bar (or mobile **☰** menu):
- **School / PE Department Logo:** Upload any PNG, JPG, WebP, or SVG image. It resizes automatically, works offline, and appears in the top-left header, on all Class Summaries and Progress Cards, and on `/records`.
- **Teacher & School Labels:** Edit **Your Teacher Display Name**, **School Account Name**, and **School / District Header Subtitle**.
- **Theme Color:** Choose from **Menifee Blue**, **Emerald Track**, **Navy Athletic**, **Crimson**, or **Slate**.
- **Auto-Save on Close:** Clicking **Close** automatically saves any unsaved text edits.
- **School Account Join Code:** Copy your 6-character **School Account Join Code** to add invited PE colleagues to your school workspace (keep this code private to teachers—never share it with students).

![Branding, Logo & Settings modal](public/guide/14-branding-and-settings.png)

---

## 8. Offline Field Use & iPad / iPhone Tips

### 8.1 Working Offline Outdoors
- Load your current school year once while connected to Wi-Fi so rosters and exercises cache locally on your device.
- Outdoors without Wi-Fi, the header status badge switches from **Cloud Synced** (green) to **Offline (Saving Locally)** (amber).
- Keep timing runs, entering counts, and marking absences normally—all writes queue in local IndexedDB storage and sync automatically to the cloud once your connection returns.
- *Important:* Do not clear browser website data while offline scores are pending—wait until the badge returns to **Cloud Synced**.

### 8.2 Add to iPad / iPhone Home Screen (Recommended)
1. Open `https://menifee-fit.crosstechnow.com` in **Safari**.
2. Tap the **Share** button (square with upward arrow).
3. Tap **Add to Home Screen** → **Add**.
4. Open Menifee-Fit from your Home Screen for full-screen timing without browser toolbars.

### 8.3 Mobile Google Sign-In Troubleshooting
- Menifee-Fit uses a same-origin sign-in flow so iOS Safari, Chrome, Firefox, and Home Screen PWAs work smoothly.
- If a browser blocks Google Sign-In with a Tracking Protection or popup warning, disable Tracking Protection for `menifee-fit.crosstechnow.com` or sign in through Safari.

---

## 9. Super Admin Console (`/admin`)

*For authorized Menifee-Fit administrators only.*

### 9.1 Standalone Super Admin Login
- Sign in directly at `/admin` (or tap **Super Admin Login →** on the main sign-in screen) to open the standalone Super Admin Console without being bound to any individual school workspace.

### 9.2 Approving Teacher Account Requests
- Review incoming submissions under **Teacher Account Requests**.
- Assign each requesting teacher to an existing school or choose **+ Create New School**, then click **Approve & Send Invite** (or **Decline**).
- Sign-in invites send automatically when email delivery is configured, or display a 1-click fallback banner (**Open Pre-Filled Invite in Gmail**, **Open in Mail App**, or **Copy Invite Message**).

### 9.3 School Provisioning, Teacher Transfers & Support Mode
- Create or delete school workspaces, add/invite teacher emails, resend sign-in emails, transfer teachers between schools, suspend/unsuspend teachers within a school, or disable/re-enable user accounts globally.
- Manage each school's Public Student Records toggle and School Access Code directly from the console.
- Review teacher-submitted feature ideas, bug reports, and questions inside the **📥 Feature Requests, Bug Reports & Help Inbox** right in the Super Admin Console (filter by Open/Resolved or category, mark resolved, or delete).
- Click **Open School** on any school workspace to enter **Super Admin Support Mode** (amber top banner) to view or help fix rosters, activities, and reports; click **Admin Console** or **Exit School** in the amber banner to return.

![Super Admin Console with Teacher Account Requests and School Accounts](public/guide/15-super-admin-console.png)

---

## 10. Screenshot Capture Checklist

Place each screen capture into `public/guide/` using the exact filename below. Once saved and deployed, both the in-app **Help & Features Guide** and this document align 1-to-1:

| # | Save As | Target Screen |
| --- | --- | --- |
| 1 | `public/guide/01-signin-and-home.png` | Teacher Sign-In landing page |
| 2 | `public/guide/02-navigation-header.png` | Signed-in top header & primary tabs |
| 3 | `public/guide/03-aeries-upload.png` | Rosters → Upload Class List from Aeries preview |
| 4 | `public/guide/04-roster-management.png` | Rosters → Period 1–6 tabs, groups & student table |
| 5 | `public/guide/05-bulk-roster-move.png` | Rosters → Multi-select bulk Remove / Move bar |
| 6 | `public/guide/06-create-activity.png` | Activities → Expanded `+ New Activity` form |
| 7 | `public/guide/07-timed-stopwatch.png` | Activities → Timed Mile Run stopwatch grid |
| 8 | `public/guide/08-count-score-entry.png` | Activities → Count score entry / Shoulder Stretch |
| 9 | `public/guide/09-school-years-exercises.png` | Exercises & School Years tab |
| 10 | `public/guide/10-reports-class-summary.png` | Reports → Class Summary |
| 11 | `public/guide/11-batch-progress-cards.png` | Reports → Individual & Batch Progress Cards |
| 12 | `public/guide/12-school-rankings.png` | Reports → School Rankings (Gender & Grade) |
| 13 | `public/guide/13-public-student-records.png` | Public Student Records board (`/records`) |
| 14 | `public/guide/14-branding-and-settings.png` | Logo & Settings modal |
| 15 | `public/guide/15-super-admin-console.png` | Super Admin Console (`/admin`) |
