"use strict";

// Run the same decisions from the standalone page and the connected case series.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { splitCSV } = require("../forecast/src/forecast.js");
const url = (s) => pathToFileURL(path.resolve(__dirname, "..", s)).href;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    const p = await browser.newPage({ acceptDownloads: true, offline: true });
    const errors = [];
    p.setDefaultTimeout(4500);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const el = (s) => p.locator(s);
    const expect = async (s, re) => assert.match(await el(s).innerText(), re);
    const action = (name, n, i) =>
      el(
        '#weeklyApp [data-wk="' +
          name +
          '"]' +
          (n === undefined ? "" : '[data-n="' + n + '"]') +
          (i === undefined ? "" : '[data-i="' + i + '"]') +
          ":visible",
      ).first();

    async function fit(stage) {
      for (const width of [320, 375, 660, 768, 1280, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (await el("#wkWeek").isVisible()) {
          for (const sel of ["#wkWeek", "#wkItem"]) {
            const widthPx = await el(sel).evaluate((e) => e.getBoundingClientRect().width);
            assert.ok(widthPx >= 116, sel + " collapsed at " + width);
          }
        }
        assert.ok(overflow <= 1, stage + " overflows by " + overflow + " px at " + width + " px");
      }
      for (const name of ["plan", "csv", "note"])
        assert.ok(await action(name).isVisible(), stage + " needs the " + name + " download");
    }

    async function download(name) {
      const [d] = await Promise.all([p.waitForEvent("download"), action(name).click()]);
      return fs.readFile(await d.path(), "utf8");
    }
    async function records(name, count) {
      const [header, ...rows] = splitCSV(await download(name));
      assert.equal(rows.length, count);
      return rows.map((row) => {
        assert.equal(row.length, header.length);
        return Object.fromEntries(header.map((key, j) => [key, row[j]]));
      });
    }

    async function exercise(stage) {
      await action("guess", 0).click();
      await el("#wkDesk").waitFor();
      const item = el("#wkItem"),
        week = el("#wkWeek");
      assert.equal(await item.inputValue(), "0");
      assert.equal(await week.inputValue(), "1");
      await expect("#wkFinding", /8\s*kg/i);
      await expect("#wkFinding", /Tuesday/i);
      assert.equal(await el('#wkOrders [data-wk="day"]').count(), 7);
      await action("day", 2).click();
      await expect("#wkDetail", /Tuesday/i);
      await fit(stage + " comparison");

      // A supplier switch leaves the total unchanged. Absent demand is a separate case.
      await item.selectOption("2");
      await expect("#wkDetail", /Red Row/);
      await expect("#wkDetail", /Orchard Foods/);
      await item.selectOption("1");
      await week.selectOption("2");
      await expect("#wkFinding", /missing/i);
      await week.selectOption("1");
      await item.selectOption("0");

      // Moving two cases restores coverage without increasing the week's total.
      await action("tab", 1).click();
      const move = el("#wkMove");
      await move.waitFor();
      assert.equal(await move.inputValue(), "0");
      assert.equal(await move.getAttribute("step"), "2");
      await expect("#wkImpact", /Thursday/i);
      await expect("#wkImpact", /4\s*kg/i);
      await move.fill("4");
      await expect("#wkImpact", /\bcovered\b/i);
      await fit(stage + " simulation");
      const plan = await records("plan", 7);
      assert.deepEqual(
        plan.map((r) => Number(r.Trial_order_kg)),
        [0, 8, 4, 0, 0, 12, 8],
      );
      assert.equal(plan[4].Revised_projected_close_kg, "-4");
      assert.equal(plan[4].Trial_projected_close_kg, "0");
      assert.match(await download("note"), /mozzarella|Friday/i);

      // Saturday's 06:55 scan closes Friday. The 07:00 scan starts Saturday.
      await action("tab", 2).click();
      await el('#wkGrid [data-wk="week"][data-n="1"]').click();
      await action("cell", 1, 0).click();
      for (const re of [/06:55/, /07:00/, /\b14\b/]) await expect("#wkLog", re);
      await fit(stage + " receipts");
      await action("cell", 2, 1).click();
      await expect("#wkLog", /missing/i);
      const month = await records("csv", 84);
      const find = (item, day) => month.find((r) => r.Ingredient === item && r.Operating_day === day);
      const friday = find("Mozzarella", "2027-01-15");
      assert.equal(friday.Received_kg, "14");
      assert.equal(friday.Event_2_local, "2027-01-16T06:55");
      assert.equal(find("Mozzarella", "2027-01-16").Event_1_local, "2027-01-16T07:00");
      assert.equal(find("Flour", "2027-01-15").Received_kg, "0");
      assert.equal(find("Flour", "2027-01-20").Received_kg, "");
      await action("tab", 0).click();
      await el("#wkOrders").waitFor();
    }

    for (const linked of [false, true]) {
      await p.goto(linked ? url("index.html") + "#weekly" : url("weekly/index.html"));
      if (linked) await el('#seriesNav [href="#weekly"][aria-current="page"]').waitFor();
      await exercise(linked ? "Series" : "Standalone");
      const href = (name) => (linked ? "#" + name : "../" + name + "/index.html");
      await el('#weeklyApp a[href="' + href("suppliers") + '"]:visible')
        .first()
        .click();
      await el("#suppliersApp").waitFor();
      await el('#suppliersApp a[href="' + href("weekly") + '"]:visible')
        .first()
        .click();
      await el("#weeklyApp").waitFor();
      if (linked) await el('#seriesNav [href="#weekly"][aria-current="page"]').waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Weekly comparisons, coverage, receipt cutoff, downloads and both layouts at 320–1920 px.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
