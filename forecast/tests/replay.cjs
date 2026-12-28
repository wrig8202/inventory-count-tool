// Run after building the offline demo. BROWSER_EXECUTABLE may point to a local Chromium.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { splitCSV } = require("../src/forecast.js");

const file = (name) => path.resolve(__dirname, "..", name);
const demo = pathToFileURL(file("index.html")).href;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1366, height: 950 } });
    p.setDefaultTimeout(3500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push("External request " + r.url());
    });
    const click = (s) => p.locator(s).click();
    const select = (s, v) => p.locator(s).selectOption(String(v));
    const value = async (s, v) => assert.equal(await p.locator(s).inputValue(), String(v), s);
    const text = async (s, re) => assert.match(await p.locator(s).innerText(), re, s);
    const go = async (name) => {
      const link = '.subnav a[href="#' + name + '"]';
      await click(link);
      await p.waitForSelector(link + "[aria-current]");
    };
    const csv = async (button) => {
      const [download] = await Promise.all([p.waitForEvent("download"), click(button)]);
      const [keys, ...data] = splitCSV(fs.readFileSync(await download.path(), "utf8"));
      return data.map((row) => {
        assert.equal(row.length, keys.length, "Exported row width");
        return Object.fromEntries(keys.map((key, i) => [key, row[i]]));
      });
    };
    const opening = async (name) => {
      await click("#work [data-csv]");
      await p.setInputFiles("#file", file(name));
      await click("#apply:enabled");
      await p.waitForSelector(".briefgrid");
    };
    const cheese = '.nowcard:has-text("Mozzarella")';

    // Replay is a separate observation point. A spot check must not replace the count.
    await p.goto(demo + "#coverage");
    await text(cheese + " .cue", /Fri 7:00 PM/);
    await select("#asOf", 15);
    await text(cheese + " .equation", /4 opening.*0 received.*2 used/);
    await click("#spot summary");
    await select("#spotItem", 0);
    await p.fill("#observed", "1.5");
    await click("#spotForm button");
    await text("#spotResult", /1.5 kg observed.*2 kg estimated.*-0.5 kg/);
    await select("#basisSelect", "system");
    await text(cheese + " .bigstock", /^10 kg/);
    assert.equal(await p.locator("#spot").count(), 0);
    await select("#basisSelect", "stock");
    await text(cheese + " .bigstock", /^2 kg/);
    await click("#attention");
    await text(".replayNote", /1 of 3 ingredients/);
    const filtered = await csv("#covCSV");
    assert.equal(filtered.length, 7);
    assert.ok(filtered.every((r) => r.Attention_only === "true" && r.Ingredient === "Mozzarella"));
    assert.equal(filtered[0].Estimated_now_kg, "2");
    assert.equal(filtered[0].As_of, "Fri 3:00 PM");
    assert.equal(filtered[0].Unmet_remaining_kg, "2");
    await click("#attention");
    await select("#horizon", 14);
    assert.equal(await p.locator(".servicemap").count(), 2);
    const fortnight = await csv("#covCSV");
    assert.equal(fortnight.length, 42);
    assert.ok(fortnight.every((r) => r.Horizon_days === "14" && r.Basis === "stock"));
    assert.equal(fortnight.filter((r) => r.Day === "W2 Thu").length, 3);
    await select("#horizon", 7);
    await select("#policy", "posted");
    await text('.nowcard:has-text("Flour") .cue', /Tue 11:00 AM/);
    await select("#policy", "planned");

    // Reaching an ETA is not evidence of receipt. Follow the exception to the log.
    await select("#asOf", 32);
    await text(cheese + " .bigstock", /^0 kg/);
    await text('[data-review="0"]', /DEMO-01/);
    await click('[data-review="0"]');
    await value("#stage", "transit");
    assert.ok(await p.locator("#dockFile").isDisabled());
    await select("#stage", "partial");
    await text("#orderCard", /4 kg still open/);
    await text("#manifest", /Remaining order/);
    await select("#stage", "received");
    await text("#orderCard", /4 kg short/);
    const balance = await p.locator("#orderCard").innerText();
    await click("#transfer");
    await text("#manifest", /Neighboring pizzeria/);
    await text("#transferImpact", /2 kg without transfer, 0 kg with it/);
    assert.equal(await p.locator("#orderCard").innerText(), balance);
    await go("coverage");
    await select("#asOf", 32);
    await text(cheese + " .equation", /4 opening.*6 received.*6 used/);
    assert.equal(await p.locator('[data-review="0"]').count(), 0);
    await click("#reset");

    // The combined stress case uses two whole cases yet leaves a Saturday gap.
    await go("simulate");
    await click('[data-pick="0"]');
    await click('[data-stress="3"]');
    await value("#rush", 30);
    await value("#extra", 4);
    await value("#arrive", 38);
    await text(".stress-strip", /1\.2 kg/);
    await click("#undoDraft");
    await value("#rush", 0);
    await value("#extra", 0);
    await value("#arrive", 32);
    await go("outlook");
    await click("#rates summary");
    await p.fill('[name="rate0"]', "3");
    await p.fill('[name="rate1"]', "0");
    await click("#rateEdit button:not([type=button])");
    await go("action");
    const week = (await csv("#download")).filter((r) => r.Ingredient === "Mozzarella");
    assert.deepEqual(
      week.slice(0, 3).map((r) => r.Demand_kg),
      ["3", "0", "6"],
    );
    assert.deepEqual(
      week.slice(0, 3).map((r) => r.Daily_override),
      ["true", "true", "false"],
    );
    assert.equal(week[0].Unmet_kg, "0");

    await click("#reset");
    await go("coverage");
    await select("#asOf", 15);
    await click("#followup summary");
    for (const [i, v] of ["1.5", "91.67", "8"].entries()) await p.fill("#follow" + i, v);
    await click("#followForm button");
    const saved = await csv("#traceCSV");
    assert.equal(saved.length, 3);
    assert.equal(saved[0].Difference_kg, "-0.5");
    await go("action");
    await click("#snapshots summary");
    await click("#pinPlan");
    await go("simulate");
    await click('[data-stress="3"]');
    await go("action");
    await click("#snapshots summary");
    const changes = await csv("#compareCSV");
    assert.equal(changes.length, 21);
    assert.equal(changes[0].Current_first_week_gap, "Sat 12:12 PM");
    assert.equal(changes[0].Demand_change_kg, "1.2");
    await click("#reset");
    await go("delivery");
    await click("#supplierHistory summary");
    await select("#supplierWindow", 90);
    const history = await csv("#supplierCSV");
    assert.equal(history.length, 180);
    assert.equal(history.at(-1).Closed_day, "Thursday");
    await go("coverage");
    await select("#asOf", 15);
    await click("#followup summary");
    await text("#fullTrace", /-0.5 kg/);
    await click("#reset");

    // Only a matching opening can receive this delivery, even if the file is applied twice.
    await opening("examples/opening-count-v2.csv");
    await go("delivery");
    const delivery = file("examples/delivery-v2.csv");
    await p.setInputFiles("#dockFile", {
      name: "other.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(fs.readFileSync(delivery, "utf8").replace("LS-Friday-01", "LS-other")),
    });
    await text("#dockPreview:not(:empty)", /audit ID differs/i);
    assert.equal(await p.locator("#applyDock").count(), 0);
    for (let i = 0; i < 2; i++) {
      await p.setInputFiles("#dockFile", delivery);
      await click("#applyDock");
      await text("#orderCard", /2 kg short/);
      await value("#quantity", 6);
      for (const selector of ["#stage", "#quantity", "#arrive"]) {
        assert.ok(await p.locator(selector).isDisabled(), selector + " must honor the linked receipt");
      }
    }
    await click("#transfer");
    await click("#reset");
    await text("#activeSource", /LS-Friday-01/);
    assert.ok(await p.locator("#stage").isDisabled());
    assert.doesNotMatch(await p.locator("#manifest").innerText(), /Neighboring pizzeria/);
    await go("coverage");
    await select("#asOf", 32);
    await text(cheese + " .bigstock", /^6 kg/);
    const saturday = (await csv("#covCSV")).find(
      (r) => r.Ingredient === "Mozzarella" && r.Day === "Sat",
    );
    assert.equal(saturday.Audit_ID, "LS-Friday-01");
    assert.equal(saturday.Opening_kg, "4");
    assert.equal(saturday.Posted_by_check_kg, "6");
    assert.equal(saturday.Unmet_remaining_kg, "3");
    await go("delivery");
    await click("#unlink");
    await value("#quantity", 8);
    assert.ok(await p.locator("#stage").isEnabled());
    await opening("tests/blind.csv");
    await go("coverage");
    await select("#basisSelect", "system");
    await text(cheese, /Unknown/);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: replay, spot checks, filtered exports, supply, transfers, stress, demand and linked receipts.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
