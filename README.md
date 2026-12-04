# Menifee-Fit

Offline-first PE & FitnessGram Progressive Web App (PWA) built with React, Vite, Tailwind CSS v4, Firebase Auth/Firestore (with IndexedDB offline persistence), and `vite-plugin-pwa`.

## Features
- **Offline-First PWA**: Works out on the track, gym, or field with no Wi-Fi and syncs automatically when reconnected.
- **School Year Classes (Historical Archive)**: Create a class per school year (`2025-2026`, `2026-2027`, etc.) while keeping all historical rosters and FitnessGram scores accessible.
- **6 Periods per School Year**: Manage Periods 1–6 with CSV/TSV file upload or Excel/Sheets/Aeries bulk paste (`First Name`, `Last Name`, `Student ID`, `Gender`, `Grade Level`) plus student groups.
- **FitnessGram Assessments + Custom Exercises**: Preloaded with Curl-Ups, Push-Ups, Mile Run, PACER Run, Shoulder Stretch, and Trunk Lift (Trunk Fit), plus ability to add custom exercises anytime.
- **Count & Timed Activities**:
  - **Count**: Student list with quick numeric entry boxes, `-`/`+` steppers, Shoulder Stretch L/R toggles, and Absent/Exempt flags.
  - **Time**: Stopwatch with **Start** button and tap-each-student-name-to-stop grid, plus manual time adjustment.
- **Reports, Multi-Year History & CSV Export**: Summary matrix per period, cross-year student lookup, printable sheets, and CSV exports.

See [SETUP_GUIDE.md](./SETUP_GUIDE.md) for full GitHub, Firebase, and Vercel setup instructions.
