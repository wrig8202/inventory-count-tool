// Exercise GitHub Pages routing under a subdirectory with shared origin storage.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const prefix = "/inventory-count-tool/";
const pages = [
  "",
  "count/",
  "forecast/",
  "accuracy/",
  "receiving/",
  "suppliers/",
  "weekly/",
  "network/",
  "index.html",
  "count/index.html",
  "forecast/index.html",
  "demo.html",
  "project-writeup.html",
];
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const name = url.pathname.slice(prefix.length);
  if (!url.pathname.startsWith(prefix) || !pages.includes(name)) {
    res.writeHead(404).end();
    return;
  }
  const file = name && !name.endsWith("/") ? name : name + "index.html";
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(fs.readFileSync(path.resolve(__dirname, "..", file)));
});
(async () => {
  let browser;
  try {
    await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    const base = "http://127.0.0.1:" + server.address().port + prefix;
    browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE, headless: true });
    const errors = [];
    for (const width of [360, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      page.setDefaultTimeout(4500);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => {
        if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) errors.push(r.url());
      });
      const fit = async () =>
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          page.url(),
        );
      const visit = async (route, selector) => {
        await page.goto(base + route);
        await page.locator(selector).first().waitFor();
        await fit();
      };
      await visit("", "#ownerJourney");
      await visit("#overview", "#story");
      assert.match(await page.title(), /Last Slice Pizzeria/);
      const legacy = JSON.stringify({ mode: "summary", step: 2, values: [2, 4, 3] });
      const current = "last_slice_opening_draft_v2";
      const saved = (key) => page.evaluate((k) => localStorage.getItem(k), key);
      await page.evaluate((v) => localStorage.setItem("last_slice_guide_v1", v), legacy);
      await visit("demo.html", "#legacyGuide");
      assert.match(await page.innerText("#legacyGuide"), /Mozzarella 2 cases/);
      assert.equal(await saved(current), null);
      await page.click("#guideStart");
      await page.fill("#guideQty", "3");
      await page.click("#guideForm [type=submit]");
      await page.locator("#guideNext").waitFor();
      const draft = await saved(current);
      assert.ok(draft);
      await visit("demo.html#sample", "#sampleNotice");
      await page.click('[data-act="outlook"]');
      const frame = page.frameLocator("#forecastFrame");
      await frame.locator(".briefgrid").waitFor();
      assert.match(await frame.locator(".briefgrid").innerText(), /7:00 PM/);
      await page.click("#returnCount");
      assert.equal(await saved(current), draft);
      await visit("project-writeup.html", "#process");
      await visit("count/", "#case");
      await visit("count/#start", "#guideStart");
      assert.match(await page.innerText("#guideStart"), /Resume count/);
      await visit("count/#sample", "#sampleNotice");
      await page.locator('#live a[href*="forecast/index.html"]').click();
      await page.locator("#begin").waitFor();
      await visit("accuracy/", "#accuracyApp");
      await visit("receiving/", "#bay");
      await visit("suppliers/", "#suppliersApp");
      await visit("#suppliers", "#spScore");
      await visit("weekly/", "#weeklyApp");
      await visit("#weekly", "#wkFinding");
      await visit("network/", "#networkApp");
      await visit("#network", "#nwStatus");
      await visit("forecast/", "#case");
      await visit("forecast/#brief", ".briefgrid");
      await visit("forecast/#simulate", "#stress");
      await visit("forecast/#process", "#process");
      await page.locator("footer .seriesLink").click();
      await page.locator("#story").waitFor();
      assert.equal(await saved("last_slice_guide_v1"), legacy);
      assert.equal(await saved(current), draft);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: published subdirectory, previous links, read-only earlier walk, shared drafts, independent cases and connected sample.",
    );
  } finally {
    await browser?.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
