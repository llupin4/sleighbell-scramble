// Captures racing frames for the splash banner. Serves the built bundle,
// drives a solo race to the moment the pack is flying, and saves several
// candidate frames to captures/ (gitignored). Pick the best, then:
//   cp captures/splash-cand-XX.png captures/splash-shot.png && npm run splash
//
// Run inside one shell (the sandbox reaps background processes between
// commands): npm run build && node scripts/capture-splash.cjs
const { chromium } = require("/home/llupin/.npm/_npx/e41f203b7505f1fb/node_modules/playwright");

const URL = process.env.GAME_URL ?? "http://localhost:4173/";
const OUT = "captures";

(async () => {
  const fs = require("node:fs");
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--no-sandbox", "--use-gl=swiftshader"],
  });
  // Wide, low viewport: matches the banner aspect so the crop stays honest.
  const page = await browser.newPage({
    viewport: { width: 1200, height: 340 },
    deviceScaleFactor: 2,
  });
  await page.goto(URL, { waitUntil: "networkidle" });
  // Drop the 16:9 letterbox so the canvas fills the wide banner viewport.
  await page.addStyleTag({ content: "#screen{width:100vw !important;height:100vh !important;}" });
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await page.click("button.menu-btn.primary");
  await page.click('button:has-text("Solo")');
  await page.waitForSelector(".card:not([disabled])");
  await page.click(".card:not([disabled])");
  await page.waitForSelector('button:has-text("Start Race")');
  await page.click('button:has-text("Start Race")');

  // Countdown, then grab frames while the pack spreads down the straight.
  await page.waitForTimeout(4000);
  for (let i = 0; i < 6; i++) {
    await page.screenshot({ path: `${OUT}/splash-cand-${i}.png` });
    const state = await page.evaluate(() => {
      const sim = window.__sleighbell?.sim;
      return sim && { phase: sim.phase, time: Math.round(sim.time * 10) / 10 };
    });
    console.log(`cand-${i}`, JSON.stringify(state));
    await page.waitForTimeout(1200);
  }
  await browser.close();
})();