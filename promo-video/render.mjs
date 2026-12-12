import { chromium } from "playwright";
import { mkdir, access } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(here, "output");
const outputFile = resolve(outputDir, "apokolips-promo-60s.mp4");
const homeUrl = process.env.APOKOLIPS_HOME_URL || "https://www.apokolips.xyz/";
const projectsUrl = process.env.APOKOLIPS_PROJECTS_URL || "https://www.apokolips.xyz/My-project.html#gallery";
const communityUrl = process.env.APOKOLIPS_COMMUNITY_URL || "https://www.apokolips.xyz/project.gallery.html#gallery";
const width = 1920;
const height = 1080;
const targetSeconds = 60;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitForSelector(page, selector, timeout = 20000) {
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
async function waitFor3D(page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#gl");
    return canvas && canvas.width > 0 && canvas.height > 0 && getComputedStyle(canvas).opacity !== "0";
  }, null, { timeout: 20000 });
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
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => {
    document.documentElement.style.background = "#050609";
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.background = "#050609";
      if (document.body) document.body.style.background = "#050609";
    }, { once: true });
  });

  recordingStart = Date.now();

  // 0–30s: the homepage is the hero of the film.
  console.log("Scene 1/4 — Apokolips homepage and animated Blue Sun (30s)");
  await page.goto(homeUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  await waitForSelector(page, ".hero-wrap");
  await page.waitForFunction(() => {
    const video = document.querySelector(".glow video");
    return !video || video.readyState >= 2 || video.classList.contains("on");
  }, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => {
    const video = document.querySelector(".glow video");
    if (video) { video.muted = true; video.play().catch(() => {}); }
  });
  contentStart = Date.now();
  await holdUntil(contentStart, 30);

  // 30–45s: only the My Project page, showing its 3D gallery and project directory.
  console.log("Scene 2/4 — My Project 3D experience (15s)");
  await page.goto(projectsUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  await waitForSelector(page, "#dock");
  await waitFor3D(page);
  await page.waitForFunction(() => document.querySelector("#dock .tab[data-v='gallery']")?.classList.contains("on"), null, { timeout: 12000 });
  await holdUntil(contentStart, 37.5);
  await page.locator("#dock .tab[data-v='projects']").click();
  await waitForSelector(page, "#grid .t");
  await page.waitForFunction(() => document.querySelectorAll("#grid .t").length >= 5);
  await holdUntil(contentStart, 45);

  // 45–55s: only the Community Gallery page.
  console.log("Scene 3/4 — Community Gallery (10s)");
  await page.goto(communityUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  await waitForSelector(page, "#scene");
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#scene");
    return canvas && canvas.width > 0 && canvas.height > 0;
  }, null, { timeout: 20000 });
  await page.waitForFunction(() => document.fonts?.status === "loaded", null, { timeout: 10000 }).catch(() => {});
  await holdUntil(contentStart, 55);

  // 55–60s: branded closing card.
  console.log("Scene 4/4 — Apokolips brand end card (5s)");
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
  await holdUntil(contentStart, 60);
  console.log("Finalizing exact 60-second cinematic MP4 with Apokolips homepage music and sound effects…");
} finally {
  if (context) await context.close();
  await browser.close();
}

const video = page.video();
if (!video) throw new Error("Playwright did not create a recording.");
const rawVideo = await video.path();
await access(rawVideo);
const trimStart = Math.max(0, (contentStart - recordingStart) / 1000);
const soundtrack = resolve(here, "../assets/h6o7uvrvdjllo7yl9njo.mp3");
await access(soundtrack);
await run("ffmpeg", [
  "-y", "-ss", trimStart.toFixed(3), "-i", rawVideo,
  "-stream_loop", "-1", "-i", soundtrack,
  "-f", "lavfi", "-i", "sine=frequency=52:sample_rate=48000:duration=60",
  "-f", "lavfi", "-i", "anoisesrc=color=white:amplitude=0.22:sample_rate=48000:duration=60",
  "-t", String(targetSeconds),
  "-filter_complex",
  "[1:a]volume=0.68,afade=t=in:st=0:d=1.4,afade=t=out:st=56:d=4[music];" +
  "[2:a]volume='0.42*if(lt(mod(t,15),0.9),exp(-5*mod(t,15)),0)':eval=frame[bass];" +
  "[3:a]highpass=f=500,lowpass=f=7000,volume='0.28*max(0,1-abs(t-30)/1.2)+0.28*max(0,1-abs(t-45)/1.2)+0.32*max(0,1-abs(t-55)/1.1)':eval=frame[whoosh];" +
  "[music][bass][whoosh]amix=inputs=3:duration=first:dropout_transition=0,alimiter=limit=0.92,afade=t=out:st=58:d=2[aout]",
  "-map", "0:v:0", "-map", "[aout]",
  "-vf", "fps=30,tpad=stop_mode=clone:stop=1,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
  "-frames:v", "1800", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
  "-movflags", "+faststart", outputFile
]);
console.log(`Created: ${outputFile}`);
