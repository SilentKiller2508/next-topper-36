# NextToppers 36 — refreshed mobile build

A mobile-first study planner with a redesigned dashboard and navigation.

## Included
- Goal setup, editing, creating a new goal, and resetting the active goal
- Day-by-day progress tracker with notes and optional photo upload
- OCR-assisted day-label detection (requires internet for the OCR library and user confirmation)
- Focus timer with 25-minute focus and 5/15-minute break presets
- Focus session totals and simple progress analytics
- Manual distraction-usage logging and configurable daily allowances
- Local data export
- Optional Supabase account sync and private proof-photo upload (requires setup below)
- Capacitor Android local-notification integration
- Responsive desktop and Android phone layouts

## Important feature boundaries
- **Distraction control is still manual.** This build does not read Android app-usage statistics, force-close apps, or block access. The screen labels this clearly.
- **Cloud sync is optional.** It works only after a Supabase project, environment variables, database migration, and authentication configuration are completed.
- **Reminders need testing on the installed Android build.** Grant notification permission and test a scheduled reminder. Browser/PWA reminders while fully closed are not guaranteed.
- **Photo OCR needs internet** the first time because Tesseract.js is loaded from a CDN. OCR suggestions are not proof by themselves; the user must confirm.
- Data is stored locally by default. Export a JSON backup before resetting or reinstalling. Do not rely on this starter app as the only copy of important records.
- The APK produced by the supplied GitHub Actions workflow is a **debug APK**, not a Play Store release build.

## Build on GitHub Actions
The project is designed so the Android build can run in GitHub Actions without installing Node.js or Android Studio on a low-spec laptop. Keep your repository's `.github/workflows/android.yml` workflow in place, push the project files, then run the workflow from the Actions tab. Download the `NextToppers36-APK` artifact and extract `app-debug.apk` from the artifact ZIP.

## Local web development (optional)
Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Build the web app:

```bash
npm run build
```

## Android build workflow
The GitHub Actions workflow installs dependencies, builds the web app, creates the Capacitor Android project, syncs it and builds a debug APK. If rebuilding locally, the Android SDK and Java are also required.

## Cloud sync setup (optional)
1. Create a Supabase project.
2. Copy the Project URL and public anon/publishable key from Project Settings → API.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `supabase/migrations/0001_study_accounts.sql` in the Supabase SQL Editor.
5. Build and install the app again.
6. Open Settings → Cloud Backup and sign in using the email magic link.

Never put a Supabase service-role key in frontend code. Only the public anon/publishable key belongs in the client environment.

## Project structure
- `index.html` — app entry point
- `www/main.js` — app logic and screens
- `www/style.css` — refreshed responsive interface
- `www/cloud.js` — optional Supabase integration
- `www/notifications.js` — Capacitor local reminders
- `www/manifest.webmanifest` and `www/sw.js` — PWA metadata and service worker
- `www/icon.svg` — app icon
- `capacitor.config.json` — Android packaging configuration
- `supabase/` — optional database migration and reminder function starter
