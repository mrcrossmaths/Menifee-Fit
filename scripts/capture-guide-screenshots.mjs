import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public", "guide");
const VIEWPORT = { width: 1360, height: 860 };

const SAMPLE_AERIES_TEXT = `2026-2027,Class List by Section,Page 1
Section:,0101,Period:,1,Semester:,Y,Course: PE 7
"Teacher: Cross, R",Room:,GYM,Primary Class:,No
Stu Id,Student Name,Grade,Gndr
201100101,"Lin, Maya",7,F
201100102,"Vance, Liam",7,M
201100103,"Ramirez, Sofia",7,F
201100104,"Patel, Noah",7,M
Total Students: 4
2026-2027,Class List by Section,Page 2
Section:,0204,Period:,2,Semester:,Y,Course: PE 8
"Teacher: Cross, R",Room:,GYM,Primary Class:,No
Stu Id,Student Name,Grade,Gndr
201200201,"Brooks, Ava",8,F
201200202,"Morales, Ethan",8,M
201200203,"Chen, Chloe",8,F
Total Students: 3
2026-2027,Class List by Section,Page 3
Section:,0309,Period:,3,Semester:,Y,Course: PE 7
"Teacher: Cross, R",Room:,GYM,Primary Class:,No
Stu Id,Student Name,Grade,Gndr
201300301,"Rivera, Lucas",7,M
201300302,"Kim, Hannah",7,F
Total Students: 2`;

function startViteServer(port, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.platform === "win32" ? "npx.cmd" : "npx",
      ["vite", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
      {
        cwd: ROOT,
        env: { ...process.env, ...extraEnv },
        stdio: ["ignore", "pipe", "pipe"],
      }
    );

    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGTERM");
        reject(new Error(`Timed out waiting for Vite on port ${port}`));
      }
    }, 20000);

    const onOutput = (chunk) => {
      const text = chunk.toString();
      if (!settled && text.includes(`http://127.0.0.1:${port}`)) {
        settled = true;
        clearTimeout(timeout);
        resolve(child);
      }
    };

    child.stdout.on("data", onOutput);
    child.stderr.on("data", onOutput);
    child.on("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error(`Vite exited early on port ${port} with code ${code}`));
      }
    });
  });
}

async function stopServer(child) {
  if (!child || child.killed) return;
  child.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 400));
  if (!child.killed) child.kill("SIGKILL");
}

async function shot(page, filename, options = {}) {
  const dest = path.join(OUT_DIR, filename);
  await page.waitForTimeout(350);
  await page.screenshot({ path: dest, ...options });
  console.log(`Captured: public/guide/${filename}`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  let liveServer = null;
  let demoServer = null;

  try {
    // 1. Capture the real Teacher Sign-In landing screen (using .env.local Firebase config)
    const livePort = 4173;
    liveServer = await startViteServer(livePort);
    const liveContext = await browser.newContext({ viewport: VIEWPORT });
    const livePage = await liveContext.newPage();
    await livePage.goto(`http://127.0.0.1:${livePort}/`, {
      waitUntil: "networkidle",
    });
    await livePage.getByRole("heading", { name: "Menifee-Fit" }).waitFor();
    await shot(livePage, "01-signin-and-home.png");
    await liveContext.close();
    await stopServer(liveServer);
    liveServer = null;

    // 2. Capture all signed-in & student records screens using Local Offline Demo Mode
    const demoPort = 4174;
    demoServer = await startViteServer(demoPort, {
      VITE_FIREBASE_API_KEY: "your_api_key",
      VITE_FIREBASE_PROJECT_ID: "your_project_id",
    });

    const context = await browser.newContext({ viewport: VIEWPORT });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${demoPort}/`, {
      waitUntil: "networkidle",
    });

    await page
      .getByRole("button", { name: /Launch Local Offline Demo Mode/i })
      .click();
    await page
      .getByRole("button", { name: "Activities & Timer" })
      .waitFor({ timeout: 10000 });

    // 02: Navigation header & main workspace overview
    await shot(page, "02-navigation-header.png", {
      clip: { x: 0, y: 0, width: VIEWPORT.width, height: 520 },
    });

    // 06: Expanded + New Activity creator (while already on Activities & Timer)
    await page.getByRole("button", { name: "+ New Activity" }).click();
    await page
      .getByRole("heading", { name: /Create New Activity/i })
      .waitFor();
    await shot(page, "06-create-activity.png");

    // 07: Timed Mile Run Stopwatch Runner (then delete the temporary 1-second session so Reports & /records keep realistic 7:18 Mile times)
    await page.locator("select").nth(1).selectOption("mile");
    await page
      .getByRole("button", { name: /Create & Open Stopwatch Timer/i })
      .click();
    await page.getByRole("button", { name: "Start", exact: true }).waitFor();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.waitForTimeout(1150);
    await page.getByText("Maya Lin").first().click();
    await page.waitForTimeout(450);
    await page.getByText("Liam Vance").first().click();
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await shot(page, "07-timed-stopwatch.png");
    await page.getByRole("button", { name: /← Back/i }).click();
    await page
      .getByRole("heading", { name: /FitnessGram Activities/i })
      .waitFor();
    page.once("dialog", (d) => d.accept());
    await page
      .locator(".divide-y > div", { hasText: /^Mile Run — Period 1/ })
      .first()
      .getByRole("button", { name: "Delete" })
      .click();
    await page.waitForTimeout(300);

    // 08: Count Score Entry (open existing Fall Curl-Ups session)
    await page
      .locator(".divide-y > div", { hasText: "Fall Curl-Ups" })
      .first()
      .getByRole("button", { name: "Open / Record" })
      .click();
    await page
      .getByRole("heading", { name: /Enter Curl-Ups Scores/i })
      .waitFor();
    await shot(page, "08-count-score-entry.png");
    await page.getByRole("button", { name: /← Back/i }).click();

    // 04 & 03 & 05: Rosters tab
    await page.getByRole("button", { name: /Rosters \(Periods 1–6\)/i }).click();
    await page
      .getByRole("heading", { name: /Class Rosters \(Periods 1–6\)/i })
      .waitFor();
    await shot(page, "04-roster-management.png");

    // 03: Aeries multi-period upload preview
    await page
      .getByRole("button", { name: /Upload Class List from Aeries/i })
      .click();
    const aeriesTextarea = page.locator("textarea").first();
    await aeriesTextarea.fill(SAMPLE_AERIES_TEXT);
    await page.getByText(/Found 9 student\(s\) across 3 sections/i).waitFor();
    await page
      .getByRole("heading", { name: /Upload Class Roster/i })
      .scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 260));
    await shot(page, "03-aeries-upload.png");
    await page
      .getByRole("button", { name: /Hide Aeries Uploader/i })
      .click();

    // 05: Bulk select & Move bar in Rosters
    await page.evaluate(() => window.scrollTo(0, 500));
    const checkboxes = page.locator('tbody input[type="checkbox"]');
    if ((await checkboxes.count()) >= 2) {
      await checkboxes.nth(0).check();
      await checkboxes.nth(1).check();
    }
    await page.getByRole("button", { name: /Remove Selected/i }).waitFor();
    await page
      .getByRole("button", { name: /Remove Selected/i })
      .scrollIntoViewIfNeeded();
    await shot(page, "05-bulk-roster-move.png");
    await page.getByRole("button", { name: /Clear/i }).first().click().catch(() => {});

    // 09: Exercises & School Years
    await page
      .getByRole("button", { name: /Exercises & School Years/i })
      .click();
    await page
      .getByRole("heading", { name: /School Year Classes/i })
      .waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, "09-school-years-exercises.png");

    // 10, 11, 12: Reports & Progress
    await page.getByRole("button", { name: /Reports & Progress/i }).click();
    await page.getByRole("button", { name: "Class Summary" }).waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, "10-reports-class-summary.png");

    // 11: Individual & Batch Progress Cards
    await page
      .getByRole("button", { name: /Individual & Batch Reports/i })
      .click();
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 180));
    await shot(page, "11-batch-progress-cards.png");

    // 12: School Rankings (Gender & Grade)
    await page
      .getByRole("button", { name: /School Rankings \(Gender & Grade\)/i })
      .click();
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 160));
    await shot(page, "12-school-rankings.png");

    // 14: Branding, Logo & Settings modal
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: /Logo & Settings/i }).click();
    await page
      .getByRole("heading", { name: /Branding, Logo & Settings/i })
      .waitFor();
    await shot(page, "14-branding-and-settings.png");
    await page.getByRole("button", { name: "Close", exact: true }).click();

    // 13: Public Student Records (/records) unlocked with Demo code MVMSPE
    const enablePublicBtn = page.getByRole("button", {
      name: /Enable School Records Page/i,
    });
    if (await enablePublicBtn.isVisible().catch(() => false)) {
      await enablePublicBtn.click();
      await page.getByRole("button", { name: /Open \/records/i }).waitFor();
    }
    await page.getByRole("button", { name: /Open \/records/i }).click();
    await page.getByRole("heading", { name: /School PE Records/i }).waitFor();
    await page.locator('input[type="text"]').first().fill("MVMSPE");
    await page
      .getByRole("button", { name: /View My School's Records/i })
      .click();
    await page
      .getByRole("button", { name: /Change School Code/i })
      .waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    await shot(page, "13-public-student-records.png");
    await page.getByRole("button", { name: /Back to App/i }).click();
    await page.getByRole("button", { name: "Super Admin" }).waitFor();

    // 15: Super Admin Console
    await page.getByRole("button", { name: "Super Admin" }).click();
    await page
      .getByRole("heading", { name: /Teacher Account Requests/i })
      .waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, "15-super-admin-console.png");

    await context.close();
  } finally {
    await browser.close();
    await stopServer(liveServer);
    await stopServer(demoServer);
  }
}

main().catch((err) => {
  console.error("Screenshot capture failed:", err);
  process.exit(1);
});
