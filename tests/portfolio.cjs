// Headless end-to-end check of the shareable, single-page portfolio.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const { splitCSV } = require("../forecast/src/forecast.js");
const url = pathToFileURL(process.env.PORTFOLIO_FILE || path.resolve(__dirname, "..", "index.html")).href;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE, headless: true });
  const errors = [];
  try {
    for (const width of [320, 375, 640, 768, 1024, 1440]) {
      const p = await b.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
      p.setDefaultTimeout(3800);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (q) => {
        if (/^https?:/.test(q.url())) errors.push(q.url());
      });
      const fit = async () =>
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          "Overflow " + width,
        );
      const f = p.frameLocator("#forecastFrame"),
        click = (s) => p.locator(s).click();
      const inApp = async (s, re) => assert.match(await f.locator(s).innerText(), re);
      const csv = async (el) => {
        const [dl] = await Promise.all([p.waitForEvent("download"), el.click()]);
        return splitCSV(fs.readFileSync(await dl.path(), "utf8"));
      };
      await p.goto(url + "#overview");
      await p.locator("#story").waitFor();
      await fit();
      assert.match(await p.locator("#storyResult").innerText(), /7:00 PM/);
      await p.locator('[data-basis="system"]').press("Enter");
      assert.match(await p.locator("#storyPlot").innerText(), /6 kg left at close/);
      await click('[data-basis="stock"]');
      assert.match(await p.locator("#storyPlot").innerText(), /2 kg short by close/);
      await click("#sampleLink");
      await p.locator("#sampleNotice").waitFor();
      await fit();
      assert.match(await p.locator("#guideSummary").innerText(), /Net difference \+1 kg.*17 kg/);
      const [head, ...opening] = await csv(p.locator("#guideCSV"));
      const id = opening[0][head.indexOf("Audit_ID")];
      assert.equal(opening.length, 3);
      assert.equal(+opening[0][head.indexOf("Counted_kg")], 4);
      await click('[data-act="outlook"]');
      await inApp(".briefgrid", /7:00 PM/);
      await f.locator('.subnav [href="#simulate"]').click();
      await f.locator("#cover").click();
      await inApp("#verdict", /orders are covered/);
      await f.locator('.subnav [href="#delivery"]').click();
      await f.locator("#acceptPickup").click();
      await f.locator('.subnav [href="#action"]').click();
      const [cols, ...data] = await csv(f.locator("#download"));
      assert.equal(data.length, 21);
      assert.ok(data.every((row) => row[cols.indexOf("Audit_ID")] === id));
      const cheese = data.find(
        (r) => r[cols.indexOf("Ingredient")] === "Mozzarella" && r[cols.indexOf("Day")] === "Friday",
      );
      assert.equal(+cheese[cols.indexOf("Unmet_kg")], 0);
      assert.equal(+cheese[cols.indexOf("Pickup_received_kg")], 2);
      await click("#returnCount");
      await click(".nav .identity");
      await p.locator("#story").waitFor();
      await click("#story .actions [data-jump-forecast]");
      await inApp(".briefgrid", /7:00 PM/);
      await click("#returnCount");
      await click(".nav .identity");
      await click('#seriesNav [data-jump-forecast="case"]');
      await f.locator("#case").waitFor();
      await click("#returnCount");
      await click(".nav .identity");
      await click('#story [data-jump-forecast="simulate"]');
      await f.locator("#stress").waitFor();
      await f.locator('[data-stress="3"]').click();
      await inApp(".stress-strip", /1.2 kg/);
      await click("#returnCount");
      await click(".nav .identity");
      await click("#seriesNav a:first-child");
      await p.locator("#case").waitFor();
      await fit();
      await click("#case [data-sample-brief]");
      await p.locator("#sampleNotice").waitFor();
      await p.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: overview and all entry paths, keyboard toggle, original count, CSV identity, received pickup and combined shock, 320–1440 px.",
    );
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
