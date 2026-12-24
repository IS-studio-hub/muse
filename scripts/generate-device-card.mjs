#!/usr/bin/env node
/**
 * Compose a homepage card (desktop browser + phone, same layout as the AVA card)
 * from a live site.
 *   node scripts/generate-device-card.mjs <slug> <url> [waitMs]
 * Env: HIDE_TEXT="text in a pop-up to remove"  SCROLL=600  CLICK="button label to press first"  GPU=1 (WebGL sites)
 */
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// HIDE_TEXT hides a pop-up containing that text; SCROLL scrolls down (px) before capturing.
const [slug, url, wait = "4000"] = process.argv.slice(2);
const { HIDE_TEXT, SCROLL, CLICK, GPU } = process.env;
if (!slug || !url) {
  console.error("usage: node scripts/generate-device-card.mjs <slug> <url> [waitMs]");
  process.exit(1);
}
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public/projects", slug, "card.png");

const browser = await chromium.launch({
  channel: "chrome",
  args: GPU ? ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] : [],
});

async function shot(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForTimeout(Number(wait));
  if (CLICK) {
    await page.getByRole("button", { name: CLICK }).first().click({ timeout: 60000 });
    await page.waitForTimeout(Number(wait));
  }
  if (SCROLL) {
    await page.mouse.wheel(0, Number(SCROLL));
    await page.waitForTimeout(2500);
  }
  if (HIDE_TEXT) {
    await page.evaluate((text) => {
      for (const el of document.querySelectorAll("body *")) {
        if (getComputedStyle(el).position === "fixed" && el.textContent.toLowerCase().includes(text.toLowerCase())) el.style.display = "none";
      }
    }, HIDE_TEXT);
    await page.waitForTimeout(300);
  }
  const buf = await page.screenshot({ type: "png" });
  await context.close();
  return `data:image/png;base64,${buf.toString("base64")}`;
}

const desktop = await shot({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const phone = await shot({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

const html = `<!doctype html><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1600px;height:1000px;overflow:hidden;position:relative;background:radial-gradient(ellipse at 50% 40%,#0d0d0d 0%,#090909 60%,#0e0e0e 100%)}
  img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}
  .win{position:absolute;left:210px;top:110px;width:1180px;height:780px;border:1px solid #2e2e2e;border-radius:14px;overflow:hidden;background:#111;box-shadow:0 30px 70px rgba(0,0,0,.6)}
  .bar{height:43px;background:#1c1c1c;display:flex;align-items:center;padding:0 14px;gap:8px}
  .bar i{width:10px;height:10px;border-radius:50%;background:#ff5f57}
  .bar i:nth-child(2){background:#febc2e}.bar i:nth-child(3){background:#28c840}
  .bar b{flex:1;height:20px;margin-left:16px;border:1px solid #2e2e2e;border-radius:6px;background:#161616}
  .screen{height:737px}
  .phone{position:absolute;left:1242px;top:413px;width:248px;height:510px;border:2px solid #333;border-radius:46px;padding:11px;background:#111;box-shadow:0 24px 60px rgba(0,0,0,.65)}
  .phone div{width:100%;height:100%;border-radius:34px;overflow:hidden;background:#000}
</style>
<div class="win"><div class="bar"><i></i><i></i><i></i><b></b></div><div class="screen"><img src="${desktop}"></div></div>
<div class="phone"><div><img src="${phone}"></div></div>`;

const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "card-")), "card.html");
fs.writeFileSync(tmp, html);
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(`file://${tmp}`, { waitUntil: "load" });
await page.screenshot({ path: OUT, type: "png" });
await browser.close();
fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
console.log("Wrote", OUT);
