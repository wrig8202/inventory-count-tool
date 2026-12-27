"use strict";

// Exercise the purchase decision and both ways of carrying a confirmed Case 04 receipt.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { splitCSV } = require("../forecast/src/forecast.js");
const file = (s) => path.resolve(__dirname, "..", s);
const url = (s) => pathToFileURL(file(s)).href;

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
    const act = (name) =>
      el('#suppliersApp [data-sp="' + name + '"]:visible')
        .first()
        .click();
    const pick = (i) => el('#suppliersApp [data-sp="pick"][data-i="' + i + '"]').click();
    const orders = el('#spOrders [data-sp="order"]');
    async function fit(stage) {
      for (const width of [320, 375, 660, 768, 1280, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, stage + " overflows by " + overflow + " px at " + width + " px");
      }
    }
    async function download(name) {
      const [d] = await Promise.all([p.waitForEvent("download"), act(name)]);
      return fs.readFile(await d.path(), "utf8");
    }
    async function reviewExport(available, backup) {
      const [columns, ...rows] = splitCSV(await download("csv"));
      assert.equal(rows.length, 24);
      const records = rows.map((row) => {
        assert.equal(row.length, columns.length);
        return Object.fromEntries(columns.map((key, i) => [key, row[i]]));
      });
      const receipts = records.filter((r) => r.Order === "DEMO-01");
      assert.equal(receipts.length, 1, "The handoff must replace the sample receipt");
      const r = receipts[0];
      assert.deepEqual(
        [r.Supplier, r.Ordered_kg, r.Received_kg, r.Net_kg, r.Available, r.Backup_kg, r.OTIF],
        ["Clover Dairy", "8", "6", "-2", available, backup, "No"],
      );
      assert.equal(records.filter((r) => r.Supplier === "Bell Meadow" && r.OTIF === "Yes").length, 10);
    }
    async function flourFirst() {
      await el("#spFile").setInputFiles(file("suppliers/examples/case-04-shift.csv"));
      await act("apply");
      await expect("#spSource", /12:30 PM/);
    }

    await p.goto(url("suppliers/index.html"));
    await fit("Standalone");
    await pick(0);
    await expect("#spScore", /58\.3%/);
    await expect("#spScore", /83\.3%/);
    await expect("#spDetail", /DEMO-01/);
    await expect("#spAdvice", /Bell Meadow/);
    await expect("#spAdvice", /\$29\.00/);
    assert.equal(await orders.count(), 24);
    await reviewExport("12:00 PM", "2");
    await p.setViewportSize({ width: 375, height: 667 });
    await orders.nth(3).click();
    await expect("#spDetail", /CD-04/);
    await expect("#spDetail", /extra 2 kg/);
    assert.ok(
      await el("#spDetail").evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight + 1),
    );
    await act("history");
    assert.equal(await orders.nth(3).evaluate((e) => e === document.activeElement), true);
    await act("next");
    await expect("#spFast", /Bell Meadow/);
    assert.ok(await el("#spFast").evaluate((e) => e.getBoundingClientRect().top >= 0));
    await el("#spSpot").fill("1600");
    await expect("#spFast", /85\.00/);
    await act("reset");
    await pick(1);
    assert.match(await download("note"), /Bell Meadow/);

    // Backup trip cost alone can change the winner without changing OTIF.
    const fee = el("#spFee");
    for (const [name, value] of [
      ["min", "0"],
      ["max", "3000"],
      ["step", "25"],
    ])
      assert.equal(await fee.getAttribute(name), value);
    await fee.fill("0");
    await expect("#spAdvice", /Clover Dairy/);
    await expect("#spAdvice", /\$19\.00/);
    await fee.fill("475");
    await expect("#spAdvice", /\btie\b/i);
    await expect("#spScore", /58\.3%/);
    for (const weeks of [8, 12, 4]) {
      await el("#spWeeks").selectOption(String(weeks));
      assert.equal(await orders.count(), weeks * 2);
    }
    for (const cutoff of ["540", "735", "780", "495"]) await el("#spCutoff").selectOption(cutoff);
    await act("reset");
    assert.equal(await fee.inputValue(), "1200");
    assert.equal(await el("#spWeeks").inputValue(), "12");
    assert.equal(await el("#spCutoff").inputValue(), "735");
    assert.equal(await orders.count(), 24);

    // Unloading flour first moves the receipt past the kitchen's 12:15 PM cutoff.
    await flourFirst();
    await reviewExport("12:30 PM", "8");
    await fit("Imported shift");
    const before = await el("#spMessage").textContent();
    await el("#spFile").setInputFiles(file("count/examples/opening-assisted.csv"));
    await p.waitForFunction((previous) => {
      const message = document.getElementById("spMessage");
      return message.textContent.trim() && message.textContent !== previous;
    }, before);
    await el("#spMessage").waitFor();
    await expect("#spSource", /12:30 PM/);
    await reviewExport("12:30 PM", "8");

    // Seed a different posting time so a silent fallback to the previous shift fails.
    await p.goto(url("index.html") + "#suppliers");
    await el('#seriesNav [href="#suppliers"][aria-current="page"]').waitFor();
    await flourFirst();
    await el('#seriesNav [href="#receiving"]').click();
    const receive = (action) =>
      el('#bay [data-b="' + action + '"]:visible')
        .first()
        .click();
    for (const step of ["dairy", "run", "arrive", "start", "finish"]) await receive(step);
    assert.equal(await el('#bay [data-b="suppliers"]').count(), 0);
    await el("#bayCount input").fill("3");
    await el("#bayCount button").click();
    await receive("suppliers");
    await el('#seriesNav [href="#suppliers"][aria-current="page"]').waitFor();
    await expect("#spSource", /12:00 PM/);
    await reviewExport("12:00 PM", "2");
    await fit("Connected shift");
    await p.goBack();
    await expect("#bay .bReceipt", /6 kg received/);
    await el(".nav .identity").click();
    await el('#story .journey [href="#suppliers"]').click();
    await el("#suppliersApp").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Supplier comparison, break-even fee, exports, both receiving handoffs and 320–1920 px.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
