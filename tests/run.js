#!/usr/bin/env node
// Runs the game tests. Usage:
//   node tests/run.js            every test
//   node tests/run.js city       only files or tests whose name contains "city"
//   node tests/run.js town plane several filters (any match)
// Each test file exports { page: { url, storage, ready }, tests: [{ name, run(page) }] }. run() returns
// { fail: [messages], info } and the test passes when fail is empty. One page is opened per file.
const fs = require("fs"), path = require("path");
const { openPage, closeBrowser } = require("./harness");

const filters = process.argv.slice(2).map(s => s.toLowerCase());
const files = [];
for (const dir of ["town", "city", "games"]) {
  const d = path.join(__dirname, dir);
  if (fs.existsSync(d)) for (const f of fs.readdirSync(d).sort()) if (f.endsWith(".test.js")) files.push(path.join(d, f));
}
const rel = f => path.relative(__dirname, f).replace(/\\/g, "/");
const match = s => !filters.length || filters.some(f => s.toLowerCase().includes(f));

(async () => {
  let passed = 0, failed = 0;
  const t0 = Date.now();
  for (const file of files) {
    const mod = require(file);
    const fileHit = match(rel(file));
    const tests = mod.tests.filter(t => fileHit || match(t.name));
    if (!tests.length) continue;
    console.log(`\n${rel(file)}`);
    let pg;
    try { pg = await openPage(mod.page.url, mod.page); }
    catch (e) { console.log(`  ✗ could not open ${mod.page.url}: ${e.message}`); failed += tests.length; continue; }
    for (const t of tests) {
      const s = Date.now();
      let res;
      try {
        if (mod.reset) await pg.page.evaluate(mod.reset);
        res = await t.run(pg.page);
      } catch (e) { res = { fail: ["threw: " + (e && e.message || e)] }; }
      const fail = (res && res.fail) || [];
      if (pg.errors.length) { fail.push(...pg.errors.map(m => "page error: " + m)); pg.errors.length = 0; }
      const secs = ((Date.now() - s) / 1000).toFixed(1);
      if (fail.length) {
        failed++;
        console.log(`  ✗ ${t.name}  (${secs}s)`);
        for (const m of fail.slice(0, 8)) console.log(`      - ${m}`);
        if (fail.length > 8) console.log(`      ... and ${fail.length - 8} more`);
      } else {
        passed++;
        console.log(`  ✓ ${t.name}  (${secs}s)${res && res.info ? "  " + res.info : ""}`);
      }
    }
    await pg.close();
  }
  await closeBrowser();
  console.log(`\n${passed} passed, ${failed} failed  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  process.exit(failed ? 1 : 0);
})();
