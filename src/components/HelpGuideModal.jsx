import { useEffect, useMemo, useState } from "react";
import { submitFeedback } from "../lib/dataStore";

const FEEDBACK_CATEGORIES = [
  { value: "feature", label: "💡 Feature Recommendation" },
  { value: "bug", label: "🐞 Bug / Issue Report" },
  { value: "question", label: "❓ Question" },
  { value: "help", label: "🆘 Need Help" },
  { value: "suggestion", label: "💬 Comment / Suggestion" },
];

const FEEDBACK_TAB_ID = "__feedback__";

const GUIDE_SECTIONS = [
  {
    id: "getting-started",
    label: "Quick Start",
    icon: "🚀",
    intro:
      "How teachers sign in, navigate Menifee-Fit on desktop, iPad, or iPhone, and complete first-day setup in under 5 minutes.",
    cards: [
      {
        title: "1. Signing In with Google (Invite-Only Access)",
        steps: [
          "Open Menifee-Fit (menifee-fit.crosstechnow.com) and tap Sign in with Google using your School Google Account once your administrator has added you.",
          "Need an account? Tap Request Teacher Account on the sign-in screen, enter your Full Name, School Name, and School Google Email, and submit. Allow up to 48 hours for approval—you will receive an email once your account is active.",
          "If you sign in before your school is linked, the pending-assignment screen lets you tap Check Again, submit a school request, or click Have a 6-character School Join Code? to join your school immediately with a code from a colleague.",
        ],
        screenshot: {
          src: "/guide/01-signin-and-home.png",
          filename: "01-signin-and-home.png",
          caption: "Menifee-Fit Teacher Sign-In screen with Google Sign-In and Request Teacher Account",
          captureTip:
            "Capture the logged-out landing page showing the Sign in with Google button, Request Teacher Account, and Student PE Records button.",
        },
      },
      {
        title: "2. Navigating the App (Desktop, iPad & iPhone)",
        steps: [
          "On desktop screens, the top header shows your school logo, school name, Cloud Synced / Offline badge, School Year selector, Logo & Settings, Help & Guide, and Sign Out, with primary tabs right below.",
          "On iPads and phones, tap the ☰ menu button in the top-right corner to switch tabs, change School Years, open Logo & Settings, open Help & Guide, or Sign Out.",
          "Use the four main teacher tabs for daily workflows: Activities & Timer, Rosters (Periods 1–6), Exercises & School Years, and Reports & Progress.",
        ],
        screenshot: {
          src: "/guide/02-navigation-header.png",
          filename: "02-navigation-header.png",
          caption: "Signed-in top header bar, School Year switcher, and primary navigation tabs",
          captureTip:
            "Capture the top header and navigation bar while signed into a school workspace (desktop view, or show the expanded mobile menu).",
        },
      },
      {
        title: "3. Five-Minute First-Day Setup Checklist",
        steps: [
          "Check the Year dropdown in the header to confirm you are in the current school year (or create one under Exercises & School Years).",
          "Open Logo & Settings to confirm your Teacher Display Name, upload your School / PE Department Logo, and pick your school Theme Color.",
          "Open Rosters (Periods 1–6) and upload your Aeries Class List (.txt) to populate all 6 periods in one step—or upload/paste a CSV per period.",
          "Switch to Activities & Timer, click + New Activity, and run your first Count or Timed FitnessGram assessment!",
        ],
      },
    ],
  },
  {
    id: "rosters",
    label: "Rosters & Aeries",
    icon: "📋",
    intro:
      "Import all 6 periods at once from Aeries, paste from spreadsheets, organize student groups, share classes with co-teachers, and move or remove students in bulk.",
    cards: [
      {
        title: "1. Upload All Periods at Once from Aeries (Recommended)",
        steps: [
          "In Aeries, go to Reports → Class List by Section, choose Text File (comma-delimited .txt or .csv), and run/download the report.",
          "In Menifee-Fit, open Rosters (Periods 1–6) and click Upload Class List from Aeries.",
          "Drag and drop your downloaded Aeries file (or click Choose Aeries File, or paste the raw text). Menifee-Fit automatically detects Periods 1–6, splits 'Last, First' names (including compound/hyphenated names), and maps Grade and Gender—while automatically discarding Student ID numbers for student privacy.",
          "Review the detected sections, uncheck any non-PE sections (or remap a section to a different target period), optionally expand a section to preview students, and click Import.",
          "Tip: Re-importing an updated Aeries file later matches existing students by name so updates apply cleanly without duplicating students. Dropping an Aeries file into the regular CSV box also auto-switches to the Aeries importer.",
        ],
        screenshot: {
          src: "/guide/03-aeries-upload.png",
          filename: "03-aeries-upload.png",
          caption: "Upload Class List from Aeries multi-period preview and import panel",
          captureTip:
            "Open Rosters → Upload Class List from Aeries with a sample/demo Aeries file loaded so the detected periods, checkboxes, and target period dropdowns are visible (blur or use sample names).",
        },
      },
      {
        title: "2. Single-Period CSV / Spreadsheet Paste & Manual Add",
        steps: [
          "Select Period 1–6, then click Upload CSV / Bulk Paste to drop a .csv/.tsv file or copy-paste rows directly from Excel or Google Sheets.",
          "Click CSV Template at the top right to download a sample file with the standard columns (First Name, Last Name, Gender, Grade Level, Group), or click Export CSV to download the active period's roster.",
          "To add a single new student (such as a mid-year transfer), fill in the Add Student form and tap Add.",
          "Click Edit on any student row to update their name, gender, grade, group, or period inline.",
        ],
        screenshot: {
          src: "/guide/04-roster-management.png",
          filename: "04-roster-management.png",
          caption: "Period 1–6 tabs, group badges, and student roster table",
          captureTip:
            "Capture the Rosters tab showing the Period 1–6 selector cards, Student Groups pills, and the roster table with search/filter controls.",
        },
      },
      {
        title: "3. Custom Period Names, Student Groups & Auto-Split",
        steps: [
          "Click Rename Period next to the active period title to give it a custom label (for example, 'Period 1 — 7th PE').",
          "Add custom Student Groups (such as Group A, Group B, or Squad 1–4) using the New group name box and + Group button.",
          "Need quick testing heats or station squads? Click Auto-split class: 2 Groups, 3 Groups, or 4 Groups to evenly distribute all active students in that period in one click.",
        ],
      },
      {
        title: "4. Bulk Select, Move to Another Teacher, and Removing Students",
        steps: [
          "Use the checkbox on each student row—or the Select All checkbox in the table header—to select multiple students in the current view.",
          "In the bulk action bar that appears, choose Remove Selected (N) to delete checked students, or pick a colleague and target period and click Move Selected to transfer ownership cleanly within your school.",
          "To move one student directly, click Move on that student's row, choose the destination Teacher and Period (1–6), and confirm.",
          "To clear all rosters across Periods 1–6 (for example, before a fresh re-import), click Remove All Periods (N) in the top bar and type REMOVE to confirm.",
        ],
        screenshot: {
          src: "/guide/05-bulk-roster-move.png",
          filename: "05-bulk-roster-move.png",
          caption: "Multi-select checkboxes with Bulk Move / Remove bar",
          captureTip:
            "Select 2–3 sample students in Rosters so the blue/red bulk action bar (Remove Selected & Move to Teacher/Period) is visible.",
        },
      },
      {
        title: "5. Multi-Teacher Schools: My Students vs. All School & Sharing",
        steps: [
          "By default, My Students displays only the students you own plus students a colleague has explicitly shared with you.",
          "Switch to All School to view every PE student at your school, and use the teacher dropdown to filter by a specific colleague.",
          "When co-teachers are active at your school, use the Share Period with Co-Teacher bar to share or unshare an entire period—or click Share on an individual student row for temporary coverage.",
        ],
      },
    ],
  },
  {
    id: "activities",
    label: "Activities & Timer",
    icon: "⏱️",
    intro:
      "Create FitnessGram or custom PE sessions, run high-density tap-to-stop timed races on an iPad, or rapidly enter count scores with automatic cloud and offline saving.",
    cards: [
      {
        title: "1. Creating a New Count or Timed Activity",
        steps: [
          "Open Activities & Timer, choose My Classes (default) or All School, and pick the target Period (1–6).",
          "Tap + New Activity, then select a FitnessGram or custom exercise. The Activity Type automatically defaults to Count (Input Box) or Time (Stopwatch), and you can override it anytime.",
          "Need a new assessment on the spot? Tap + Add Custom Exercise right inside the activity creator.",
          "Choose which students to include: All Students, By Student Group(s), or Pick Specific Students. You can also filter by Female Only or Male Only to run separate boys and girls heats.",
          "Tap Create & Open Stopwatch Timer → (or Create & Open Score Entry →) to begin immediately.",
        ],
        screenshot: {
          src: "/guide/06-create-activity.png",
          filename: "06-create-activity.png",
          caption: "New Activity creator with exercise picker, Count/Time toggle, and student/group filters",
          captureTip:
            "Open Activities & Timer and expand + New Activity so the Exercise dropdown, Count vs. Time toggle, and student selection options are visible.",
        },
      },
      {
        title: "2. Running a Timed Activity (50+ Student iPad Stopwatch)",
        steps: [
          "Cards are color-coded by gender (blue for Male, rose for Female) in a compact grid built to keep 50+ students visible on an iPad without excessive scrolling. A built-in drag guard prevents accidental finish taps while scrolling.",
          "Tap Start in the dark top stopwatch bar when the run begins.",
          "As each student crosses the finish line, tap their card once to lock in their exact time. Finished cards turn dark green and move into the Finished / Recorded section when sorted by Unfinished First.",
          "Made an accidental tap? Tap a finished student's green card again to undo their finish time immediately.",
          "Tap Stop to pause the clock manually—or let the stopwatch auto-stop automatically once every student has a recorded time or is marked Absent/Exempt. Tap Reset Clock to zero the clock (already recorded student times stay safe).",
          "When the clock is stopped, tap Edit on any card to enter or adjust a time manually (e.g., 7:42.5 or 465 seconds), or tap Abs to mark a student absent.",
        ],
        screenshot: {
          src: "/guide/07-timed-stopwatch.png",
          filename: "07-timed-stopwatch.png",
          caption: "Timed Stopwatch Runner with live clock, gender-coded cards, and Finished section",
          captureTip:
            "Open a Timed Mile Run activity with a few finished (green) and active (blue/rose) sample student cards visible beneath the dark stopwatch bar.",
        },
      },
      {
        title: "3. Laps & Splits Timer (Mile Run, Sprints & XC)",
        steps: [
          "While creating or editing a Timed activity, open Laps & Splits and either tick Track laps / splits, pick a preset (Mile Run — 4 × 400m Laps, 800m, 1600m, 3200m, 200m/400m sprint splits, or 3 Mile XC mile splits), or set the number of splits and label them yourself (Lap 1, Lap 2… or 100m, 200m, 300m…).",
          "The last split is always the finish — its time becomes the official activity time used in reports, records, and rankings, so FitnessGram scoring still works exactly as before. Picking the Mile Run exercise suggests 4 × 400m laps automatically for new activities.",
          "Laps and splits can only be changed while the activity has no recorded scores. Once scores exist the setup is locked and shown read-only.",
          "During the run the timer switches to one line per student, sorted by last name by default (the Sort dropdown also offers First Name and Unfinished First). Tap anywhere on a student's line — or their Record button — each time they cross a split mark.",
          "Tap ↶ Undo on a student's line to remove that runner's most recent split tap, or ✎ Edit (with the clock stopped) to type splits in by hand. Cumulative and lap times update each other automatically, and Abs / Ex flag non-participants.",
        ],
      },
      {
        title: "4. Entering Count Scores, Shoulder Stretch & Auto-Save",
        steps: [
          "In Count mode, type each student's score (reps, laps, inches) into the box next to their name, or tap − and + to step by one. Press Enter to jump straight to the next student's box.",
          "For Shoulder Stretch, tap the L and R pass buttons to toggle Left and Right passes (automatically scores 0, 1, or 2 and records L/R details).",
          "Tap Absent or Exempt to flag non-participants (tap again to clear). Use the search box or Sort dropdown (Last Name, First Name, Unrecorded First) to find students quickly.",
          "Every score and finish time auto-saves within 1.5 seconds (watch the Saved ✓ badge in the top-right) and flushes immediately when you tap Stop, Complete, or ← Back.",
          "Tap Complete when a session is finished. You can reopen any saved activity from the list later to add make-up scores or edit results.",
        ],
        screenshot: {
          src: "/guide/08-count-score-entry.png",
          filename: "08-count-score-entry.png",
          caption: "Count Score Entry list with numeric input boxes, −/+ steppers, and Absent/Exempt toggles",
          captureTip:
            "Open a Count activity (such as Curl-Ups or Shoulder Stretch) showing recorded rows, input boxes, and the Saved ✓ / Complete header.",
        },
      },
    ],
  },
  {
    id: "setup",
    label: "Exercises & Years",
    icon: "🗓️",
    intro:
      "Create new school year classes every fall, archive past years as read-only historical records, and customize your school's exercise library.",
    cards: [
      {
        title: "1. Managing School Year Classes & Historical Archive",
        steps: [
          "Open Exercises & School Years to view every school year in your workspace. Each school year has its own Periods 1–6 rosters and activity history.",
          "At the start of a new school year, enter the School Year Label (for example, 2026-2027) and an optional description, then click + Create School Year.",
          "Switch between school years anytime using Open Year or the Year selector in the top header.",
          "Click Archive on finished years to mark them Historical (you can click Restore anytime). Archived years stay preserved for Multi-Year Student History reports.",
        ],
        screenshot: {
          src: "/guide/09-school-years-exercises.png",
          filename: "09-school-years-exercises.png",
          caption: "School Year Classes archive cards and FitnessGram / Custom Exercises manager",
          captureTip:
            "Capture the Exercises & School Years tab showing both the School Year cards and the FitnessGram & Custom Exercises grid.",
        },
      },
      {
        title: "2. Bulk Import Historical Scores (CSV / Spreadsheet)",
        steps: [
          "Under Exercises & School Years, click Import Scores CSV (or Download CSV Template) to upload past FitnessGram spreadsheets into any active or archived school year.",
          "Menifee-Fit auto-detects multi-exercise spreadsheet columns (Curl-Ups, Push-Ups, Mile Run, PACER, etc.) or a single Score column, matches existing students by name (creating missing roster rows cleanly), and automatically discards any Student ID column for privacy.",
        ],
      },
      {
        title: "3. All-Time / Legacy School Records (Zero-PII)",
        steps: [
          "Have past school records from old PE binders or spreadsheets? Add them under All-Time / Legacy School Records (Exercise, Division, Score/Time, School Year, and optional non-PII note—never student names or IDs).",
          "These anonymous records automatically appear on your school's /records board alongside current-year marks, and display a NEW RECORD! badge whenever a current student beats a legacy mark.",
        ],
      },
      {
        title: "4. Core FitnessGram Assessments & Custom Exercises",
        steps: [
          "All 6 core FitnessGram assessments come preloaded: Curl-Ups (reps), Push-Ups (reps), Mile Run (time), PACER Run (laps), Shoulder Stretch (sides 0–2), and Trunk Lift / Trunk Fit (inches).",
          "Add any custom PE exercise (such as Sit & Reach, Plank Hold, 400m Dash, or Broad Jump) by entering its Name, Default Type (Count or Timed), Unit Label, and optional Notes, then clicking + Add Exercise.",
          "Default FitnessGram exercises are protected; custom exercises can be deleted anytime without erasing previously saved activity results.",
        ],
      },
    ],
  },
  {
    id: "reports",
    label: "Reports & Progress",
    icon: "📊",
    intro:
      "Generate branded Class Summaries, 1-per-page printable Student Progress Cards, shareable batch report links, school-wide Gender & Grade Rankings, FitnessGram CSV exports, and Multi-Year Student History.",
    cards: [
      {
        title: "1. Class Summary (By Activity or By Exercise)",
        steps: [
          "Open Reports & Progress → Class Summary and choose My Classes or All School along with a specific Period or All 6 Periods.",
          "Toggle between Single Activity Session (results from one testing day) or By Exercise (combined best/latest performance across all sessions for that exercise).",
          "Review Assessed count, Class Average, and Class Best, then click Print / Save PDF or Export CSV.",
        ],
        screenshot: {
          src: "/guide/10-reports-class-summary.png",
          filename: "10-reports-class-summary.png",
          caption: "Class Summary report with branded school header, averages, and CSV/Print buttons",
          captureTip:
            "Capture Reports & Progress → Class Summary with an activity selected showing the branded banner, summary cards, and ranked class table.",
        },
      },
      {
        title: "2. Individual & Batch Student Progress Reports (Print or Link)",
        steps: [
          "Switch to Individual & Batch Reports and select Full-Year FitnessGram Progress Report (all exercises) or a Single Exercise Progress Report.",
          "Click any student to preview their branded Student Progress Card showing improvement from baseline to latest/best score.",
          "Check specific students—or tap Select All—and click Print Batch (1 Per Page) to open a clean print/PDF view with one student per page.",
          "Want to print from a desktop later? Click Create Shareable Batch Link to generate a teacher-only link (?report=...) you can email to yourself or colleagues and reopen anytime from Saved Batch Links.",
        ],
        screenshot: {
          src: "/guide/11-batch-progress-cards.png",
          filename: "11-batch-progress-cards.png",
          caption: "Individual & Batch Reports with student selector and branded Student Progress Card preview",
          captureTip:
            "Capture Reports & Progress → Individual & Batch Reports showing the student checklist on one side and a live Student Progress Card preview.",
        },
      },
      {
        title: "3. School Rankings (By Gender & Grade Level)",
        steps: [
          "Open School Rankings (Gender & Grade)—this automatically expands to All School / All 6 Periods so you can compare across the full department.",
          "Filter by Exercise, Personal Best vs. Latest Score, Gender, and Grade Level, or sort Overall vs. Grouped by Grade & Gender.",
          "Review top leader summary cards for each Grade & Gender division and click Export CSV to save the leaderboard.",
        ],
        screenshot: {
          src: "/guide/12-school-rankings.png",
          filename: "12-school-rankings.png",
          caption: "School Rankings leaderboard filtered by Exercise, Gender, and Grade Level",
          captureTip:
            "Capture Reports & Progress → School Rankings showing the Grade/Gender leader cards and ranked table.",
        },
      },
      {
        title: "4. FitnessGram Matrix & Multi-Year Student History",
        steps: [
          "FitnessGram Matrix displays every student in a spreadsheet grid with columns for every exercise. Toggle between Latest Score and Personal Best, then click Export CSV for easy entry into Aeries or state FitnessGram reports.",
          "Multi-Year History searches across all active and archived school years in your workspace—type any student's name to view their complete longitudinal PE history.",
        ],
      },
    ],
  },
  {
    id: "public-records",
    label: "Student Records",
    icon: "🏆",
    intro:
      "View full School Records WITH student names in your signed-in School Records tab, and optionally publish a strictly anonymous, zero-PII records board publicly at /records.",
    cards: [
      {
        title: "1. Viewing School Records With Student Names (Teacher Backend)",
        steps: [
          "Click the 🏆 School Records tab in the top navigation bar anytime you are signed in to see your school's All-Time and current-year records WITH the record-holding student's name across Overall School, Gender, Period (1–6), and PE Teacher.",
          "Click + Add / Manage All-Time Records to enter legacy records from past years (you can optionally enter the student's name for your private teacher view—it is automatically stripped from the public /records page).",
        ],
      },
      {
        title: "2. Publishing Your School's Open Public /records Board (Zero Student PII)",
        steps: [
          "Your school's public records board starts Private by default. To publish it, click Publish to Public /records from the School Records tab, Reports & Progress, or Logo & Settings.",
          "Because the public /records page shows only exercise names, reps/times, school, teacher, period (1–6), and gender—with ZERO student names or IDs—anyone can browse it openly at /records with no sign-in or access code required.",
          "Click Copy Public Link to share a direct link to your school's public records board on your class website or Google Classroom.",
        ],
        screenshot: {
          src: "/guide/13-public-student-records.png",
          filename: "13-public-student-records.png",
          caption: "Student-facing /records board showing anonymous school, period, teacher, and gender records",
          captureTip:
            "Capture the unlocked /records page showing your school branding header, filter pills (Exercise, Teacher, Period, Gender), and anonymous record cards.",
        },
      },
      {
        title: "2. Per-Teacher Opt-Out & Automatic Sync",
        steps: [
          "Any teacher who prefers not to show their classes on the school's public board can open Logo & Settings and uncheck Include my classes on the school records page.",
          "While enabled, records automatically sync whenever scores change in your active school year. You can also click Refresh Records Now inside Logo & Settings to push an immediate update.",
          "Click Public (Turn Off) anytime to take the board offline immediately.",
        ],
      },
    ],
  },
  {
    id: "settings",
    label: "Branding & Settings",
    icon: "🎨",
    intro:
      "Customize your teacher display name, school branding, department logo, color theme, and co-teacher access codes.",
    cards: [
      {
        title: "1. School Logo, Display Name & Theme Color",
        steps: [
          "Click Logo & Settings in the top header (or inside the mobile ☰ menu).",
          "Click Upload Logo (PNG, JPG, WebP, or SVG) to add your school or PE department logo. It resizes automatically, works offline, and displays in the top-left header, on every Class Summary and Progress Card, and on the Student Records page.",
          "Update Your Teacher Display Name, School Account Name, and School / District Header Subtitle, and choose a Theme Color preset (Menifee Blue, Emerald Track, Navy Athletic, Crimson, or Slate).",
          "Click Save Settings—or simply click Close, which automatically saves any unsaved text edits before closing.",
        ],
        screenshot: {
          src: "/guide/14-branding-and-settings.png",
          filename: "14-branding-and-settings.png",
          caption: "Branding, Logo & Settings modal with logo uploader, theme presets, and access codes",
          captureTip:
            "Open Logo & Settings from the top bar and capture the modal showing the logo preview, display name fields, Theme Color buttons, and Public Records / Join Code sections.",
        },
      },
      {
        title: "2. Adding Co-Teachers with Your School Account Join Code",
        steps: [
          "At the bottom of Logo & Settings, find your 6-character School Account Join Code and click Copy Code.",
          "Share this Join Code only with PE teachers at your school so they can link their Google account to the same school workspace (each teacher still owns private rosters by default).",
          "Do not share your Teacher Join Code with students—students use the separate Student School Access Code for /records.",
        ],
      },
    ],
  },
  {
    id: "offline-mobile",
    label: "Offline & iPad Tips",
    icon: "📱",
    intro:
      "Get the best experience running PE classes outdoors on fields and tracks—even with zero Wi-Fi or cell service.",
    cards: [
      {
        title: "1. Working Offline on the Field or Track",
        steps: [
          "Menifee-Fit is an offline-first Progressive Web App (PWA). Load your current school year once while connected to school Wi-Fi so your rosters and activities cache locally.",
          "When you walk outside Wi-Fi range, the header status badge switches from Cloud Synced (green) to Offline (Saving Locally) (amber).",
          "Continue timing Mile runs, entering Curl-Up/Push-Up counts, and marking absences normally—every score is stored safely on your device and syncs automatically as soon as you reconnect.",
          "Avoid clearing Safari/Chrome website data while you have unsynced offline scores; wait until the badge returns to Cloud Synced first.",
        ],
      },
      {
        title: "2. Install on iPad / iPhone Home Screen (Best Experience)",
        steps: [
          "Open Menifee-Fit in Safari on your iPad or iPhone.",
          "Tap the Share button (square with an upward arrow) and choose Add to Home Screen → Add.",
          "Launch Menifee-Fit from the Home Screen icon for a full-screen stopwatch view with no browser address bar and smoother scrolling on large classes.",
        ],
      },
      {
        title: "3. Troubleshooting iOS / Mobile Google Sign-In",
        steps: [
          "Menifee-Fit routes Google Sign-In through its own domain so iOS Safari, Chrome, Firefox, and Home Screen PWAs work smoothly.",
          "If a browser displays a Tracking Protection or popup-blocked warning during sign-in, disable Tracking Protection for menifee-fit.crosstechnow.com, allow popups, or sign in via Safari.",
        ],
      },
    ],
  },
  {
    id: "super-admin",
    label: "Super Admin",
    icon: "🛡️",
    adminOnly: true,
    intro:
      "Administrator tools for approving teacher account requests, provisioning school workspaces, transferring or suspending teachers, and entering School Support Mode.",
    cards: [
      {
        title: "1. Standalone Super Admin Login (/admin)",
        steps: [
          "Visit /admin directly (or tap Super Admin Login → on the main sign-in screen) to sign straight into the standalone Super Admin Console without being tied to any school workspace.",
          "Non-admin Google accounts attempting to sign in at /admin are automatically rejected with a prompt to use the Teacher Sign-In page.",
        ],
        screenshot: {
          src: "/guide/15-super-admin-console.png",
          filename: "15-super-admin-console.png",
          caption: "Standalone Super Admin Console with Teacher Account Requests queue and School Workspaces",
          captureTip:
            "Capture the Super Admin Console showing the Teacher Account Requests queue, Create School form, and school workspace cards.",
        },
      },
      {
        title: "2. Approving Account Requests & Sending Invites",
        steps: [
          "In the Teacher Account Requests panel, choose whether to assign each requesting teacher to an existing school or select + Create New School.",
          "Click Approve & Send Invite to link the teacher's email and automatically send their Google sign-in instructions (or click Decline).",
          "If automated email delivery isn't active or fails, use the 1-click blue fallback banner to Open Pre-Filled Invite in Gmail, Open in Mail App, or Copy Invite Message.",
        ],
      },
      {
        title: "3. Managing Schools, Teachers & Support Mode",
        steps: [
          "Create or delete school workspaces, pre-add teacher emails, resend sign-in emails, transfer teachers between schools, suspend/unsuspend teachers within a school, or globally disable/enable user accounts.",
          "Toggle any school's Public Records page or edit its School Access Code right from the school card.",
          "Click Open School on any school card to enter Super Admin Support Mode (indicated by the amber banner at the top) to inspect or assist with rosters, activities, and reports. Tap Admin Console or Exit School in the amber banner to return.",
        ],
      },
    ],
  },
];

function mapTabToSectionId(activeTab, isStandaloneAdminMode) {
  if (isStandaloneAdminMode || activeTab === "admin") return "super-admin";
  if (activeTab === "rosters") return "rosters";
  if (activeTab === "activities") return "activities";
  if (activeTab === "setup") return "setup";
  if (activeTab === "reports") return "reports";
  return "getting-started";
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function GuideScreenshot({ screenshot }) {
  const [missing, setMissing] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setMissing(false);
    setZoomed(false);
  }, [screenshot?.src]);

  if (!screenshot?.src) return null;

  if (missing) {
    return (
      <div className="mt-2.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/90 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-sky-100 text-[#0f4c81] flex items-center justify-center text-sm shrink-0"
            >
              📷
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
              Screenshot Placeholder
            </span>
          </div>
          <code className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
            public/guide/{screenshot.filename}
          </code>
        </div>

        <div className="text-xs font-semibold text-slate-800">
          {screenshot.caption}
        </div>
        {screenshot.captureTip && (
          <p className="text-[11px] text-slate-600 leading-relaxed">
            <strong className="text-slate-700">What to capture:</strong>{" "}
            {screenshot.captureTip}
          </p>
        )}
        <p className="text-[10px] text-slate-500">
          Save the screen capture as{" "}
          <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">
            public/guide/{screenshot.filename}
          </code>{" "}
          and redeploy—this placeholder will automatically display your image with click-to-zoom.
        </p>
      </div>
    );
  }

  return (
    <div className="pt-2">
      <button
        type="button"
        onClick={() => setZoomed((z) => !z)}
        className="block w-full text-left group"
        title="Click to toggle full-size view"
      >
        <img
          src={screenshot.src}
          alt={screenshot.caption || "Menifee-Fit screenshot"}
          onError={() => setMissing(true)}
          className={`w-full rounded-xl border border-slate-200 bg-slate-50 object-contain transition ${
            zoomed ? "max-h-none shadow-md" : "max-h-72"
          }`}
        />
        {screenshot.caption && (
          <span className="mt-1.5 block text-[11px] text-slate-500">
            {screenshot.caption} (click image to {zoomed ? "shrink" : "enlarge"})
          </span>
        )}
      </button>
    </div>
  );
}

export default function HelpGuideModal({
  isOpen,
  onClose,
  activeTab = "activities",
  isSuperAdmin = false,
  isStandaloneAdminMode = false,
  brandColor = "#0f4c81",
  schoolName = "",
  workspaceId = "",
  userId = "",
  userName = "",
  userEmail = "",
  demoMode = false,
}) {
  const availableSections = useMemo(
    () => GUIDE_SECTIONS.filter((sec) => !sec.adminOnly || isSuperAdmin),
    [isSuperAdmin]
  );

  const defaultSectionId = useMemo(
    () => mapTabToSectionId(activeTab, isStandaloneAdminMode),
    [activeTab, isStandaloneAdminMode]
  );

  const [activeSectionId, setActiveSectionId] = useState(defaultSectionId);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewAll, setViewAll] = useState(false);

  // Recommend a Feature / Report a Bug form state
  const [fbCategory, setFbCategory] = useState("feature");
  const [fbSubject, setFbSubject] = useState("");
  const [fbMessage, setFbMessage] = useState("");
  const [fbContactEmail, setFbContactEmail] = useState(userEmail || "");
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbSubmitted, setFbSubmitted] = useState(false);
  const [fbError, setFbError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setActiveSectionId(defaultSectionId);
      setSearchQuery("");
      setViewAll(false);
      setFbSubmitted(false);
      setFbError("");
      setFbContactEmail(userEmail || "");
    }
  }, [isOpen, defaultSectionId, userEmail]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return availableSections;

    return availableSections
      .map((sec) => {
        const sectionMatches =
          sec.label.toLowerCase().includes(q) ||
          sec.intro.toLowerCase().includes(q);
        const matchingCards = sectionMatches
          ? sec.cards
          : sec.cards.filter(
              (c) =>
                c.title.toLowerCase().includes(q) ||
                c.steps.some((st) => st.toLowerCase().includes(q)) ||
                (c.screenshot?.caption || "").toLowerCase().includes(q)
            );
        return { ...sec, cards: matchingCards };
      })
      .filter((sec) => sec.cards.length > 0);
  }, [availableSections, searchQuery]);

  const displayedSections = useMemo(() => {
    if (filteredSections.length === 0) return [];
    if (viewAll || searchQuery.trim()) return filteredSections;
    const found =
      filteredSections.find((s) => s.id === activeSectionId) ||
      filteredSections[0];
    return found ? [found] : [];
  }, [filteredSections, activeSectionId, viewAll, searchQuery]);

  const handlePrintFullGuide = () => {
    const printWin = window.open("", "_blank", "width=960,height=800");
    if (!printWin) {
      alert("Popups are blocked. Allow popups to open the printable Help Guide.");
      return;
    }
    const sectionsHtml = availableSections
      .map((sec) => {
        const cardsHtml = sec.cards
          .map((card) => {
            const stepsHtml = card.steps
              .map((st) => `<li>${escapeHtml(st)}</li>`)
              .join("");
            const shotHtml = card.screenshot
              ? `<div class="shot-box"><strong>Screenshot:</strong> ${escapeHtml(
                  card.screenshot.caption
                )} <span class="mono">(public/guide/${escapeHtml(
                  card.screenshot.filename
                )})</span></div>`
              : "";
            return `<div class="card"><h3>${escapeHtml(
              card.title
            )}</h3><ol>${stepsHtml}</ol>${shotHtml}</div>`;
          })
          .join("");
        return `<section><h2>${escapeHtml(sec.icon)} ${escapeHtml(
          sec.label
        )}</h2><p class="intro">${escapeHtml(sec.intro)}</p>${cardsHtml}</section>`;
      })
      .join("");

    printWin.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Menifee-Fit — Comprehensive User & Feature Guide</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 820px; margin: 0 auto; padding: 24px; line-height: 1.5; }
    header { border-bottom: 3px solid ${escapeHtml(brandColor)}; padding-bottom: 12px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 24px; color: ${escapeHtml(brandColor)}; }
    .sub { font-size: 12px; color: #475569; margin-top: 4px; }
    section { margin-bottom: 24px; page-break-inside: avoid; }
    h2 { font-size: 17px; color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin: 18px 0 8px; }
    .intro { font-size: 12px; color: #475569; margin: 0 0 10px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; page-break-inside: avoid; }
    h3 { margin: 0 0 6px; font-size: 14px; color: #0f172a; }
    ol { margin: 0; padding-left: 20px; font-size: 12.5px; color: #1e293b; }
    li { margin-bottom: 4px; }
    .shot-box { margin-top: 8px; padding: 8px 10px; border: 1px dashed #94a3b8; border-radius: 8px; background: #f8fafc; font-size: 11px; color: #475569; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <header>
    <h1>Menifee-Fit — Comprehensive User &amp; Feature Guide</h1>
    <div class="sub">${escapeHtml(
      schoolName || "PE & FitnessGram Tracker"
    )} • Printed ${escapeHtml(new Date().toLocaleDateString())}</div>
  </header>
  ${sectionsHtml}
</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  const featureRequestMailto = useMemo(() => {
    const subject = encodeURIComponent(
      fbSubject.trim() || "Menifee-Fit Feature Request / Bug Report"
    );
    const body = encodeURIComponent(
      `Hi,\n\nType: ${fbCategory}\nSchool: ${schoolName || "N/A"}\nAccount: ${
        userEmail || "Signed-in User"
      }\nScreen: ${activeTab || "general"}\n\n${
        fbMessage.trim() || "Question, bug report, or feature idea:"
      }\n`
    );
    return `mailto:ddprophoto@gmail.com?subject=${subject}&body=${body}`;
  }, [schoolName, userEmail, activeTab, fbCategory, fbSubject, fbMessage]);

  const isFeedbackView =
    activeSectionId === FEEDBACK_TAB_ID && !searchQuery.trim() && !viewAll;

  const openFeedbackTab = (presetCategory = null) => {
    if (presetCategory) setFbCategory(presetCategory);
    setSearchQuery("");
    setViewAll(false);
    setFbError("");
    setActiveSectionId(FEEDBACK_TAB_ID);
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    setFbError("");
    const cleanMessage = fbMessage.trim();
    if (!cleanMessage) {
      setFbError(
        "Please enter details about your feature idea, bug, or question before sending."
      );
      return;
    }

    setFbSubmitting(true);
    try {
      await submitFeedback(
        {
          category: fbCategory,
          subject: fbSubject.trim(),
          message: cleanMessage,
          contactEmail: fbContactEmail.trim(),
          userId: userId || (demoMode ? "demo-admin" : ""),
          userName: userName || userEmail || "Signed-In User",
          userRole: isSuperAdmin ? "super_admin" : "teacher",
          workspaceId,
          schoolName,
          currentTab: activeTab || "",
        },
        demoMode
      );
      setFbSubmitted(true);
      setFbSubject("");
      setFbMessage("");
    } catch (err) {
      setFbError(
        `Could not send feedback: ${(
          err?.message || "Permission denied"
        ).replace("Firebase: ", "")}`
      );
    } finally {
      setFbSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Menifee-Fit Help and Feature Guide"
      className="no-print fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div
          style={{ backgroundColor: brandColor }}
          className="px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3 shrink-0"
        >
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold leading-tight tracking-tight">
              Menifee-Fit — Help &amp; Feature Guide
            </h2>
            <p className="text-xs text-white/85 mt-0.5">
              Comprehensive step-by-step instructions for PE rosters, stopwatch timing, FitnessGram reports, and offline field use
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintFullGuide}
              className="text-xs font-bold bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1.5 rounded-lg transition"
            >
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-bold bg-black/25 hover:bg-black/40 px-3 py-1.5 rounded-lg transition"
            >
              Close ✕
            </button>
          </div>
        </div>

        {/* Search & Section Tabs */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guide (e.g., Aeries, stopwatch, shoulder stretch, CSV, rankings, access code, offline)..."
              className="flex-1 min-w-[220px] border border-slate-300 rounded-xl px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
            />
            {!searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setViewAll((v) => !v)}
                className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition shrink-0 ${
                  viewAll
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {viewAll ? "Showing All Topics" : "View Full Guide"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filteredSections.map((sec) => {
              const isSelected =
                !isFeedbackView &&
                !viewAll &&
                !searchQuery.trim() &&
                displayedSections[0]?.id === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setViewAll(false);
                    setActiveSectionId(sec.id);
                  }}
                  style={
                    isSelected
                      ? { backgroundColor: brandColor, borderColor: brandColor }
                      : undefined
                  }
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition flex items-center gap-1 ${
                    isSelected
                      ? "text-white shadow-xs"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  <span aria-hidden="true">{sec.icon}</span>
                  <span>{sec.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => openFeedbackTab()}
              style={
                isFeedbackView
                  ? { backgroundColor: brandColor, borderColor: brandColor }
                  : undefined
              }
              className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition flex items-center gap-1 ${
                isFeedbackView
                  ? "text-white shadow-xs"
                  : "bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100"
              }`}
            >
              <span aria-hidden="true">💡</span>
              <span>Feature / Bug Report</span>
            </button>
          </div>
        </div>

        {/* Guide Content OR Feature / Bug Submission Form */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-6">
          {isFeedbackView ? (
            <div className="max-w-xl mx-auto space-y-4">
              <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900">
                  💬 Recommend a Feature, Report a Bug, or Ask for Help
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Share a feature idea, report an issue, or ask a question for Menifee-Fit. Your submission goes straight to the administrator&apos;s Feedback Inbox.
                </p>
              </div>

              {fbSubmitted ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-3">
                  <div className="text-base font-extrabold text-emerald-900">
                    ✓ Message Received!
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Thanks for reaching out. Your note has been saved to the Menifee-Fit Feedback Inbox for review.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setFbSubmitted(false)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50"
                    >
                      Send Another
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSectionId(defaultSectionId)}
                      style={{ backgroundColor: brandColor }}
                      className="px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs"
                    >
                      Back to Help Guide
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitFeedback}
                  className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-white space-y-3.5 shadow-2xs"
                >
                  {fbError && (
                    <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 space-y-1.5">
                      <div>{fbError}</div>
                      <a
                        href={featureRequestMailto}
                        className="inline-block underline font-bold text-red-800"
                      >
                        Send via Email Instead →
                      </a>
                    </div>
                  )}

                  {/* Quick Category Pills */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="mf-feedback-category"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Type of Note
                    </label>
                    <select
                      id="mf-feedback-category"
                      value={fbCategory}
                      onChange={(e) => setFbCategory(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                    >
                      {FEEDBACK_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="mf-feedback-subject"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Topic / Summary (Optional)
                    </label>
                    <input
                      id="mf-feedback-subject"
                      type="text"
                      value={fbSubject}
                      onChange={(e) => setFbSubject(e.target.value)}
                      placeholder={
                        fbCategory === "bug"
                          ? "e.g., Stopwatch button issue on iPad Safari"
                          : "e.g., Add Sit & Reach preset or custom report column"
                      }
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="mf-feedback-email"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Your Email (Optional, for follow-up)
                    </label>
                    <input
                      id="mf-feedback-email"
                      type="email"
                      value={fbContactEmail}
                      onChange={(e) => setFbContactEmail(e.target.value)}
                      placeholder="teacher@menifeeusd.org"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="mf-feedback-details"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Details *
                    </label>
                    <textarea
                      id="mf-feedback-details"
                      rows={5}
                      required
                      value={fbMessage}
                      onChange={(e) => setFbMessage(e.target.value)}
                      placeholder={
                        fbCategory === "bug"
                          ? "Describe what happened, what you expected, and which device/browser you were using..."
                          : "Share your feature recommendation, workflow idea, or what you need help with..."
                      }
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white resize-y focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                    />
                  </div>

                  <div className="text-[11px] text-slate-400">
                    Context attached:{" "}
                    <span className="font-mono">
                      {schoolName ? `${schoolName} • ` : ""}
                      {isSuperAdmin ? "super_admin" : "teacher"}
                      {activeTab ? ` • ${activeTab}` : ""}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveSectionId(defaultSectionId)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                    >
                      Back to Guide
                    </button>
                    <button
                      type="submit"
                      disabled={fbSubmitting}
                      style={{ backgroundColor: brandColor }}
                      className="px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs disabled:opacity-50"
                    >
                      {fbSubmitting ? "Sending..." : "Submit Feedback"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : displayedSections.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <p className="text-sm font-semibold text-slate-600">
                No guide topics matched &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-xs font-bold text-[#0f4c81] hover:underline"
              >
                Clear search and show all topics
              </button>
            </div>
          ) : (
            displayedSections.map((section) => (
              <section key={section.id} className="space-y-3.5">
                <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 space-y-0.5">
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <span aria-hidden="true">{section.icon}</span>
                    <span>{section.label}</span>
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {section.intro}
                  </p>
                </div>

                <div className="space-y-3.5">
                  {section.cards.map((card, idx) => (
                    <div
                      key={idx}
                      className="border border-slate-200 rounded-xl p-4 bg-white space-y-2 shadow-2xs"
                    >
                      <h4 className="text-sm font-bold text-slate-900">
                        {card.title}
                      </h4>
                      <ol className="list-decimal list-outside pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                        {card.steps.map((step, stepIdx) => (
                          <li key={stepIdx}>{step}</li>
                        ))}
                      </ol>
                      {card.screenshot && (
                        <GuideScreenshot screenshot={card.screenshot} />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <span>Tip: Press Esc anytime to close.</span>
            {!isFeedbackView && (
              <>
                <button
                  type="button"
                  onClick={() => openFeedbackTab("feature")}
                  className="font-bold text-[#0f4c81] hover:underline"
                >
                  💡 Recommend a Feature
                </button>
                <button
                  type="button"
                  onClick={() => openFeedbackTab("bug")}
                  className="font-bold text-rose-700 hover:underline"
                >
                  🐞 Report a Bug
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-bold text-slate-800 hover:underline"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
