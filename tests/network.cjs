"use strict";

// Compare a local decision, a split and the suggested plan in both offline editions.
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
    const act = (name, n) =>
      el(
        '#networkApp [data-nw="' +
          name +
          '"]' +
          (n === undefined ? "" : '[data-n="' + n + '"]') +
          ":visible",
      )
        .first()
        .click();
    const expect = async (s, re) => assert.match(await el(s).innerText(), re);
    const move = el("#nwMove"),
      oven = el("#nwOven"),
      prep = el("#nwPrep");
    const month = el("#nwMonth"),
      band = el("#nwBand");
    const covered = () => expect("#nwStatus", /\bcovered\b/i);
    async function fit(stage) {
      for (const width of [320, 375, 441, 660, 768, 1024, 1280, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, stage + " overflows by " + overflow + " px at " + width + " px");
      }
    }
    async function download(name) {
      const [file] = await Promise.all([p.waitForEvent("download"), act(name)]);
      return fs.readFile(await file.path(), "utf8");
    }
    async function exportRows() {
      const [header, ...rows] = splitCSV(await download("csv"));
      assert.equal(rows.length, 38);
      return rows.map((row) => {
        assert.equal(row.length, header.length);
        return Object.fromEntries(header.map((key, j) => [key, row[j]]));
      });
    }
    async function plan(expectedMove, cost) {
      assert.equal(await move.inputValue(), String(expectedMove));
      assert.match(await el("#nwFee").innerText(), new RegExp("\\$" + cost + "(?![0-9])"));
    }
    async function exercise(stage) {
      await act("start", 0);
      await el("#nwDesk").waitFor();
      assert.equal(await month.inputValue(), "0");
      assert.equal(await band.inputValue(), "100");
      assert.deepEqual(
        await month.locator("option").evaluateAll((options) => options.map((o) => o.value)),
        Array.from({ length: 19 }, (_, n) => String(n)),
      );
      await plan(0, 0);
      await expect("#nwStatus", /\b50\b/);
      assert.ok(await oven.isDisabled());
      assert.ok(await prep.isEnabled());
      await fit(stage + " opening");

      // The even split covers the rush. Moving ten fewer orders also works.
      await act("start", 1);
      await plan(60, 60);
      await covered();
      await act("start", 2);
      await plan(50, 50);
      await covered();
      await act("reset");
      await plan(0, 0);
      await move.fill("49");
      await expect("#nwStatus", /\b1\b/);
      await move.press("ArrowRight");
      await covered();

      // Keep three different plans and make sure switching demand restores each one.
      await band.selectOption("90");
      await act("best");
      await plan(29, 29);
      await expect("#nwBox", /9 slots/);
      await band.selectOption("110");
      await act("best");
      await plan(71, 131);
      await expect("#nwBox", /69 is the largest/);
      assert.ok(await prep.isChecked());
      await covered();
      await band.selectOption("90");
      await plan(29, 29);
      assert.ok(!(await prep.isChecked()));
      await band.selectOption("100");
      await plan(50, 50);

      // Festival orders move in the opposite direction. Maintenance needs both actions.
      await month.selectOption("2");
      await move.fill("-40");
      await plan(-40, 40);
      await covered();
      await month.selectOption("3");
      assert.ok(await oven.isEnabled());
      await oven.check();
      await prep.check();
      await move.fill("50");
      await plan(50, 195);
      await covered();
      await act("reset");
      assert.ok(!(await oven.isChecked()) && !(await prep.isChecked()));
      await month.selectOption("2");
      await plan(-40, 40);

      // Never treat missing cheese supply as confirmed capacity in the bulk plan.
      await month.selectOption("4");
      await expect("#nwStatus", /pending/i);
      await fit(stage + " pending supply");
      await act("all");
      const pending = (await exportRows()).filter((r) => r.Period === "M4");
      assert.equal(pending.length, 2);
      for (const row of pending) {
        assert.equal(row.Status, "Pending");
        assert.equal(row.Confirmed_shortfall, "");
        assert.equal(row.Suggested_net_in, "");
      }
      assert.equal(pending.find((r) => r.Shop === "Riverside").Cheese_slots, "");
      // Undo must restore the previous custom plans. The pending month was skipped.
      await act("undo");
      await month.selectOption("2");
      await plan(-40, 40);
      await month.selectOption("3");
      await plan(0, 0);
      await month.selectOption("4");
      await act("reply");
      await expect("#nwShops", /\b140\b/);
      await act("best");
      await plan(-30, 115);
      await covered();

      // The pickup promotion locks more orders into Old Town than it can serve.
      await el('#nwHorizon [data-nw="period"][data-n="5"]').first().click();
      assert.equal(await month.inputValue(), "5");
      assert.equal(await move.getAttribute("max"), "34");
      await act("best");
      await plan(34, 119);
      await expect("#nwStatus", /\b16\b/);
      await fit(stage + " locked demand");
      await month.selectOption("6");
      assert.ok(await prep.isDisabled());
      await expect("#nwPickup", /196 orders/);
      await expect("#nwBox", /30 is the largest/);
      await el('#nwJuly [data-n="17"]').click();
      assert.equal(await month.inputValue(), "17");
      await expect("#nwAdvice", /box 360 pizzas against 390 orders/);
      await month.selectOption("18");
      await act("all");
      const rows = await exportRows();
      for (let t = 0; t < 19; t++) {
        const pair = rows.filter((r) => r.Period === "M" + t);
        assert.equal(pair.length, 2);
        assert.equal(+pair[0].Net_in + +pair[1].Net_in, 0);
        assert.equal(
          +pair[0].Assigned_orders + +pair[1].Assigned_orders,
          +pair[0].Original_orders + +pair[1].Original_orders,
        );
        for (const row of pair) {
          assert.equal(row.Demand_percent, "100");
          assert.notEqual(row.Status, "Pending");
          assert.equal(row.Net_in, row.Suggested_net_in);
          assert.equal(row.Spare_oven, row.Suggested_oven);
          assert.equal(row.Prep_cook, row.Suggested_cook);
          assert.equal(row.Confirmed_shortfall, row.Suggested_shortfall);
        }
      }
      const shop = (t, name) => rows.find((r) => r.Period === "M" + t && r.Shop === name);
      assert.equal(shop(4, "Riverside").Cheese_slots, "140");
      assert.equal(shop(5, "Old Town").Confirmed_shortfall, "16");
      assert.equal(shop(18, "Old Town").Month, "2028-08");
      assert.match(await download("note"), /Old Town|Riverside|capacity|Friday/i);
    }

    for (const linked of [false, true]) {
      await p.goto(linked ? url("index.html") + "#network" : url("network/index.html"));
      if (linked) await el('#seriesNav [href="#network"][aria-current="page"]').waitFor();
      await exercise(linked ? "Series" : "Standalone");
      const href = (name) => (linked ? "#" + name : "../" + name + "/index.html");
      await el('#networkApp a[href="' + href("weekly") + '"]:visible')
        .first()
        .click();
      await el("#weeklyApp").waitFor();
      await el('#weeklyApp a[href="' + href("network") + '"]:visible')
        .first()
        .click();
      await el("#networkApp").waitFor();
      if (linked) {
        await el('#seriesNav [href="#network"][aria-current="page"]').waitFor();
        await el(".nav .identity").click();
        await el('#story .journey [href="#network"]').click();
        await el("#networkApp").waitFor();
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Capacity choices, demand bands, supplier reply, horizon exports and both layouts at 320–1920 px.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
