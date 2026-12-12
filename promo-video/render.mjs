import { chromium } from "playwright";
import { mkdir, access } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(here, "output");
const outputFile = resolve(outputDir, "apokolips-promo-15s.mp4");
const homeUrl = process.env.APOKOLIPS_HOME_URL || "https://www.apokolips.xyz/";
const projectsUrl = process.env.APOKOLIPS_PROJECTS_URL || "https://www.apokolips.xyz/My-project.html#gallery";
const width = 1920;
const height = 1080;
const targetSeconds = 15;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitForSelector(page, selector, timeout = 18000) {
  await page.locator(selector).first().waitFor({ state: "visible", timeout });
}
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", code => code === 0 ? resolve() : reject(new Error(`${command} exited with code ${code}`)));
  });
}
async function holdUntil(start, seconds) {
  const remaining = start + seconds * 1000 - Date.now();
  if (remaining > 0) await sleep(remaining);
}

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
let context;
let page;
let recordingStart = 0;
let contentStart = 0;

try {
  context = await browser.newContext({
    viewport: { width, height },
    screen: { width, height },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    reducedMotion: "no-preference",
    recordVideo: { dir: outputDir, size: { width, height } }
  });
  page = await context.newPage();
  page.setDefaultTimeout(18000);
  await page.addInitScript(() => {
    document.documentElement.style.background = "#050609";
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.background = "#050609";
      if (document.body) document.body.style.background = "#050609";
    }, { once: true });
  });

  recordingStart = Date.now();
  console.log("Scene 1/4 — Apokolips Blue Sun homepage");
  await page.goto(homeUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await waitForSelector(page, ".hero-wrap");
  await page.waitForFunction(() => {
    const video = document.querySelector(".glow video");
    return !video || video.readyState >= 2 || video.classList.contains("on");
  }, null, { timeout: 12000 }).catch(() => {});
  await page.evaluate(() => {
    const video = document.querySelector(".glow video");
    if (video) { video.muted = true; video.play().catch(() => {}); }
  });
  contentStart = Date.now();
  await holdUntil(contentStart, 2.5);

  console.log("Scene 2/4 — real-time Three.js 3D project sphere");
  await page.goto(projectsUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await waitForSelector(page, "#dock");
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#gl");
    return canvas && canvas.width > 0 && canvas.height > 0 && getComputedStyle(canvas).opacity !== "0";
  }, null, { timeout: 18000 });
  await page.waitForFunction(() => document.querySelector("#dock .tab[data-v='gallery']")?.classList.contains("on"), null, { timeout: 10000 });
  await holdUntil(contentStart, 6.0);

  console.log("Scene 3/4 — curated project portfolio");
  await page.locator("#dock .tab[data-v='projects']").click();
  await waitForSelector(page, "#grid .t");
  await page.waitForFunction(() => document.querySelectorAll("#grid .t").length >= 10);
  await sleep(2400);
  await holdUntil(contentStart, 10.5);

  console.log("Scene 4/4 — branded closing frame");
  await page.evaluate(() => {
    const overlay = document.createElement("div");
    overlay.id = "apokolips-promo-endcard";
    overlay.innerHTML = `
      <div class="sun-mark" aria-hidden="true"><span></span></div>
      <p class="eyebrow">CUSTOM WEBSITES · WEB APPS · DIGITAL EXPERIENCES</p>
      <h1>Ideas become<br><em>something real.</em></h1>
      <p class="sub">A digital experience built around your idea.</p>
      <div class="url">APOKOLIPS.XYZ</div>
    `;
    const style = document.createElement("style");
    style.textContent = `
      #apokolips-promo-endcard{position:fixed;inset:0;z-index:999999;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:rgba(3,5,9,.97);color:#edf7ff;font-family:Geist,Inter,system-ui,sans-serif;opacity:0;animation:apPromoIn .8s ease forwards;overflow:hidden}
      #apokolips-promo-endcard:before{content:"";position:absolute;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,rgba(20,145,255,.18),rgba(20,145,255,.035) 38%,transparent 68%);filter:blur(12px);animation:apPromoPulse 4s ease-in-out infinite}
      #apokolips-promo-endcard>*{position:relative}
      #apokolips-promo-endcard .sun-mark{width:48px;height:48px;border:1px solid rgba(105,203,255,.65);border-radius:50%;display:grid;place-items:center;margin-bottom:28px;box-shadow:0 0 34px rgba(35,158,255,.24)}
      #apokolips-promo-endcard .sun-mark span{width:13px;height:13px;border-radius:50%;background:#8fe3ff;box-shadow:0 0 24px #38b6ff}
      #apokolips-promo-endcard .eyebrow{font-size:13px;letter-spacing:.28em;color:#91dfff;margin:0 0 25px}
      #apokolips-promo-endcard h1{font-size:clamp(62px,7vw,112px);font-weight:500;line-height:.98;letter-spacing:-.065em;margin:0}
      #apokolips-promo-endcard h1 em{font-family:Newsreader,Georgia,serif;font-weight:300;color:#91dfff}
      #apokolips-promo-endcard .sub{font:300 24px Newsreader,Georgia,serif;color:#aebed0;margin:28px 0 38px}
      #apokolips-promo-endcard .url{font-size:14px;letter-spacing:.34em;color:#f2f8ff;border:1px solid rgba(143,227,255,.35);border-radius:999px;padding:13px 25px}
      @keyframes apPromoIn{to{opacity:1}}@keyframes apPromoPulse{50%{transform:scale(1.12);opacity:.72}}
    `;
    document.head.appendChild(style);
    document.body.appendChild(overlay);
  });
  const endStart = Date.now();
  await holdUntil(endStart, 4.0);

  const elapsedAfterReady = (Date.now() - contentStart) / 1000;
  if (elapsedAfterReady < targetSeconds) await sleep((targetSeconds - elapsedAfterReady) * 1000);
  console.log("Finalizing exact 15-second silent MP4…");
} finally {
  if (context) await context.close();
  await browser.close();
}

const video = page.video();
if (!video) throw new Error("Playwright did not create a recording.");
const rawVideo = await video.path();
await access(rawVideo);
const trimStart = Math.max(0, (contentStart - recordingStart) / 1000);
await run("ffmpeg", [
  "-y", "-ss", trimStart.toFixed(3), "-i", rawVideo,
  "-t", String(targetSeconds),
  "-vf", "fps=30,tpad=stop_mode=clone:stop_duration=0.1,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
  "-frames:v", "450", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
  "-movflags", "+faststart", outputFile
]);
console.log(`Created: ${outputFile}`);
