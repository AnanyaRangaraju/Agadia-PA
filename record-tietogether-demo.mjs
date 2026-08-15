import { chromium } from "playwright";

const BASE = "http://localhost:3000";

async function main() {
  const browser = await chromium.launch({
    executablePath: "/opt/pw-browsers/chromium/chrome-linux/chrome",
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    recordVideo: { dir: "/tmp/tietogether-video", size: { width: 1280, height: 900 } },
  });
  const page = await context.newPage();

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  // --- Step 1: submit a PA through the Provider App ---
  await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
  await pause(1200);

  await page.click('button:has-text("Run CRD Check")');
  await pause(1500);

  await page.fill('textarea', "Patient failed 12-week trial of methotrexate with inadequate response; biologic therapy clinically indicated per plan step-therapy policy.");
  await pause(800);

  await page.click('button:has-text("Submit Prior Authorization Request")');
  await page.waitForSelector('text=DECISION:', { timeout: 15000 });
  await pause(2500);

  // grab the PA reference number for the demo's narrative continuity
  const refText = await page.locator('text=PA Reference #:').locator('xpath=..').innerText();
  console.log("Submitted:", refText.replace(/\s+/g, " "));
  await pause(1500);

  // scroll down to show it landed in the submissions table
  await page.evaluate(() => window.scrollBy(0, 400));
  await pause(2000);

  // --- Step 2: switch to the Patient Access side ---
  await page.goto(`${BASE}/patient-access`, { waitUntil: "networkidle" });
  await pause(1800);

  await page.click('button:has-text("Authorize the demo patient app")');
  await page.waitForURL(/\/api\/oauth\/authorize/, { timeout: 10000 });
  await pause(2000);

  // consent screen: approve
  await page.click('button:has-text("Approve access")');
  await page.waitForURL(/\/patient-access\/callback/, { timeout: 10000 });
  await pause(1000);

  await page.waitForSelector('text=Prior authorization history', { timeout: 15000 });
  await pause(3000);

  // scroll to show the claim history entry matching the submission
  await page.evaluate(() => window.scrollBy(0, 300));
  await pause(3000);

  // --- Step 3: introspect + revoke, to prove it's real ---
  await page.click('button:has-text("Introspect current token")');
  await pause(2500);

  await page.click('button:has-text("Revoke access")');
  await page.waitForSelector('text=Confirmed: token no longer works after revocation', { timeout: 10000 });
  await pause(3000);

  await context.close();
  await browser.close();
  console.log("done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
