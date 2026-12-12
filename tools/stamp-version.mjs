#!/usr/bin/env node
// Cache busting for GitHub Pages: run `node tools/stamp-version.mjs` before every commit.
//
// 1. Every local <script src> and <link href> in every page gets ?v=<hash of that file>,
//    so a changed file has a new address and browsers fetch it fresh, while unchanged
//    files (like the big three.min.js) stay cached.
// 2. version.json and each page's version-check snippet get one site version (a hash of
//    everything). When a visitor opens a page that their browser kept from before, the
//    snippet sees a newer version.json and reloads the page once with ?v=<new version>,
//    so the latest version shows without a hard refresh.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set([".git", "node_modules", ".github", "tools"]);
const pages = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith(".html")) pages.push(p);
  }
})(ROOT);

const hash = buf => createHash("sha256").update(buf).digest("hex").slice(0, 10);
const fileHash = new Map();
const hashOf = file => { if (!fileHash.has(file)) fileHash.set(file, hash(readFileSync(file))); return fileHash.get(file); };
const isLocal = url => !/^(https?:)?\/\//i.test(url) && !url.startsWith("data:") && !url.startsWith("#");

// Pass 1: version each page's own scripts and styles.
const ASSET = /(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^"?#]+\.(?:js|css|webmanifest))(?:\?v=[^"#]*)?(")/gi;
const out = new Map();
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  out.set(page, html.replace(ASSET, (m, pre, url, post) => {
    if (!isLocal(url)) return m;
    const file = resolve(dirname(page), url);
    if (!existsSync(file)) { console.warn(`  missing: ${url} in ${relative(ROOT, page)}`); return m; }
    return `${pre}${url}?v=${hashOf(file)}${post}`;
  }));
}

// Pass 2: one site version from every page and asset, ignoring the old version stamps.
const SNIP = /[ \t]*<script data-version="[^"]*">[\s\S]*?<\/script>\n?/;
const site = createHash("sha256");
for (const page of [...pages].sort()) site.update(relative(ROOT, page)).update(out.get(page).replace(SNIP, ""));
const VERSION = site.digest("hex").slice(0, 10);

for (const page of pages) {
  const toRoot = relative(dirname(page), ROOT).split(sep).join("/");
  const root = toRoot ? toRoot + "/" : "";
  const snippet = `<script data-version="${VERSION}">/* Added by tools/stamp-version.mjs: reload once when a newer version of the site is live. */
  (function () { var v = window.APP_VERSION = "${VERSION}";
    if (!window.fetch || location.protocol === "file:") return;
    fetch("${root}version.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.v || d.v === v) return;
      var k = "reloaded-for:" + d.v; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch (e) { return; }
      var u = new URL(location.href); u.searchParams.set("v", d.v); location.replace(u.href);
    }).catch(function () {});
  })();
  </script>
`;
  let html = out.get(page);
  if (SNIP.test(html)) html = html.replace(SNIP, "  " + snippet);
  else html = html.replace(/(<meta charset="[^"]*">\s*\n)/i, `$1  ${snippet}`);
  if (!html.includes(`data-version="${VERSION}"`)) console.warn(`  no <meta charset> to put the version check after: ${relative(ROOT, page)}`);
  if (html !== readFileSync(page, "utf8")) { writeFileSync(page, html); console.log(`  stamped ${relative(ROOT, page)}`); }
}
writeFileSync(join(ROOT, "version.json"), JSON.stringify({ v: VERSION }) + "\n");
console.log(`Site version ${VERSION} (${pages.length} pages)`);
