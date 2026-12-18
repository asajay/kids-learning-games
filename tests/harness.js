// Opens a page of the site in headless Chromium, serving the files straight from this repo (no web server needed).
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("@playwright/test"); }

let browser = null;
async function getBrowser() {
  if (browser) return browser;
  const opts = { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"] };
  if (process.env.CHROMIUM_PATH) opts.executablePath = process.env.CHROMIUM_PATH;
  browser = await playwright.chromium.launch(opts);
  return browser;
}
async function closeBrowser() { if (browser) await browser.close(); browser = null; }

// storage: localStorage values to set before the page starts. ready: a function (run in the page) that is true once the game is up.
async function openPage(url, { storage = {}, ready, width = 960, height = 540 } = {}) {
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = [];
  await page.route("http://site.test/**", route => {
    const u = new URL(route.request().url());
    const file = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: "" });
    route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || "application/octet-stream" });
  });
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  await page.goto("http://site.test/" + url.replace(/^\//, ""));
  if (ready) await page.waitForFunction(ready, null, { timeout: 120000, polling: 250 });
  return { page, errors, close: () => ctx.close() };
}

module.exports = { openPage, closeBrowser, ROOT };
