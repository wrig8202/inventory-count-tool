"use strict";

// Run after node build.cjs. Use BROWSER_EXECUTABLE for an existing Chromium binary.
// This suite uses browser-local fixtures, never a hosted site.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const local = (file) => pathToFileURL(path.resolve(__dirname, "..", file)).href;

async function suite() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_EXECUTABLE,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 940 },
      acceptDownloads: true,
    });
    page.setDefaultTimeout(4000);
    const failures = [];
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) failures.push("Unexpected network request " + request.url());
    });
    const el = (selector) => page.locator(selector);
    const click = (selector) => el(selector).click();
    const text = async (selector, expected) => assert.match(await el(selector).innerText(), expected);
    const act = (name) => '#live [data-act="' + name + '"]';
    const tab = (name) => '#live [data-tab="' + name + '"]';
    const stop = (n) => '#live [data-stop="' + n + '"]';
    const next = () => click("#guideNext");
    const save = () => page.getByRole("button", { name: "Save count", exact: true }).click();
    const qty = (value) => el("#guideQty").fill(String(value));
    const enter = async (value) => {
      await qty(value);
      await save();
      assert.ok(await el("#guideNext").isEnabled());
    };
    const answer = (accept) => page.once("dialog", (d) => (accept ? d.accept() : d.dismiss()));
    const download = async (selector) => {
      const [file] = await Promise.all([page.waitForEvent("download"), click(selector)]);
      return fs.readFile(await file.path(), "utf8");
    };
    const restore = async (selector, json) => {
      const [picker] = await Promise.all([page.waitForEvent("filechooser"), click(selector)]);
      await picker.setFiles({
        name: "last-slice-test.json",
        mimeType: "application/json",
        buffer: Buffer.from(json),
      });
    };
    const restart = async () => {
      answer(true);
      await click(act("restart"));
      await el("#setup").waitFor();
    };
    const fit = async (view) => {
      for (const width of [320, 375, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 940 });
        const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (excess > 0) failures.push(view + " at " + width + "px overflows by " + excess + "px");
      }
    };

    await page.goto(local("index.html"));
    await text("#savings", /240 hours/);
    await el("#after").fill("45");
    await text("#savings", /300 hours/);
    await el("#after").fill("150");
    await text("#savings", /30 min longer/);
    await fit("case study");
    await page.goto(local("index.html") + "#process");
    await el("#process").waitFor();
    await fit("methods");
    await page.goto(local("index.html") + "#start");
    await el("#start").waitFor();
    await fit("welcome");
    await click('#start [data-act="tour"]');
    await text("#modalTitle", /scope/i);
    await page.keyboard.press("Escape");
    await el("#modal").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Start the opening count", exact: true }).click();
    await el("#guideQty").waitFor();
    await fit("walk");
    await click('[data-step="0.25"]');
    assert.equal(await el("#guideQty").inputValue(), "0.25");
    await text(act("undo"), /Discard edit/);
    await click(act("undo"));
    assert.equal(await el("#guideQty").inputValue(), "");
    assert.ok(await el("#guideNext").isDisabled());
    for (const bad of ["", "-1", "1000", "0.001"]) {
      await qty(bad);
      await save();
      assert.equal(await el("#guideQty").getAttribute("aria-invalid"), "true");
      assert.ok(await el("#guideNext").isDisabled());
      await text("#guideFeedback", /0 to 999/);
    }
    await el("#note").fill('Shelf "A", <recheck>');
    await enter("2");
    await text("#guideFeedback", /4 kg.*8 kg/);
    const start = JSON.parse(await download(act("backup")));
    await page.reload();
    assert.equal(await el("#guideQty").inputValue(), "2");
    const resumed = JSON.parse(await download(act("backup")));
    assert.deepEqual(resumed, start, "Reload must not rewrite timestamps or revision numbers");
    await next();
    await click('[data-act="match"]:visible');
    await text("#guideFeedback", /100 kg/);
    await next();
    await enter("3");
    await next();
    await fit("opening brief");
    await text("#guideSummary .metrics", /2\s*corrections/);
    await text("#guideSummary .side", /0\.67 days/);
    await text("#guideSummary .panel", /<recheck>/);
    const opening = await download("#guideCSV");
    assert.match(opening, /"Mozzarella","6","12","2","4","-4","-8","DISCREPANCY"/);
    assert.match(opening, /"Flour","4","100","4","100","0","0","MATCH"/);
    assert.match(opening, /"Tomato sauce","0","0","3","9","3","9","ADDED"/);
    assert.match(opening, /"Shelf ""A"", <recheck>"/);
    assert.match(opening, /"FULL","COMPLETE","OPENING","3","3"/);
    assert.equal(opening.trim().split(/\r?\n/).length, 4);
    await click(act("snapshot"));
    await click('#modal [data-act="confirmSave"]');
    await click(act("desk"));
    await fit("location review");
    await el("#tol").selectOption("0.5");
    assert.equal(await el("#tol").inputValue(), "0.5");
    await text("#recoBody", /-8 kg/);
    await el("#tol").selectOption("0");
    await click(stop(0));
    await qty("3.25");
    await el("#note").fill("Recheck this shelf");
    await text(act("undo"), /Discard edit/);
    await page.reload();
    assert.equal(await el("#guideQty").inputValue(), "3.25");
    assert.equal(await el("#note").inputValue(), "Recheck this shelf");
    assert.ok(await el("#guideNext").isDisabled());
    const draft = await download(act("backup"));
    await click(act("desk"));
    await text("#recoBody", /Unsaved edit/);
    assert.ok(await el(tab("health")).isDisabled());
    assert.equal(await el(act("export")).count(), 0);
    await click(act("return"));
    await click(act("undo"));
    assert.equal(await el("#guideQty").inputValue(), "2");
    await next();
    assert.equal(await download("#guideCSV"), opening);

    await click(act("health"));
    await fit("inventory health");
    await click(act("alert"));
    assert.match(await download('#modal [data-act="saveNote"]'), /Mozzarella.*Find 2 kg/);
    await click("#close");
    await click('[data-demand="0"]');
    await el("#rate").fill("-5");
    await click("#rateForm .button.red");
    await text("#rateError", /999/);
    await el("#rate").fill("8");
    await click("#rateForm .button.red");
    await text("#dosBody", /0\.50 days/);
    const updated = await download(act("export"));
    assert.match(updated.split(/\r?\n/)[1], /,"8"$/);
    await click(tab("dock"));
    await fit("delivery review");
    await text("#live .side h2", /^4 kg$/);
    await click(act("advance"));
    await text("#live .track .current", /At the door/);
    await text("#live .side h2", /^4 kg$/);
    await click(act("advance"));
    await el("#received").fill("0");
    await click(act("advance"));
    await text("#toast", /above 0/);
    await el("#received").fill("2.5");
    answer(false);
    await click(act("advance"));
    assert.equal(await el("#received").inputValue(), "2.5");
    answer(true);
    await click(act("advance"));
    await text("#live .side h2", /^9 kg$/);
    assert.equal(await el(act("advance")).count(), 0);
    await page.reload();
    await text("#live .side h2", /^9 kg$/);
    assert.match(await download(act("dockcsv")), /"Received","Saturday 8 AM","8","5","4"/);
    assert.equal(await download(act("export")), updated, "A receipt must not rewrite opening stock");
    await click(act("reverse"));
    await text("#live .track .current", /In transit/);
    await text("#live .side h2", /^4 kg$/);
    await click(tab("health"));
    await click('[data-demand="0"]');
    await click('#modal [data-act="defaultRate"]');
    assert.equal(await download(act("export")), opening);

    await restore(act("restore"), '{"version":1}');
    await el("#modal[open]").waitFor();
    await text("#modalTitle", /restore/i);
    await click("#close");
    assert.equal(await download(act("export")), opening);
    answer(true);
    await restore(act("restore"), draft);
    assert.equal(await el("#guideQty").inputValue(), "3.25");
    await save();
    await next();
    assert.match(await download("#guideCSV"), /"Mozzarella","6","12","3.25","6.5"/);
    await click(act("history"));
    answer(true);
    await click('#modal [data-restore="0"]');
    assert.equal(await download("#guideCSV"), opening, "A saved snapshot keeps the original values");
    answer(false);
    await click(act("restart"));
    assert.equal(await download("#guideCSV"), opening);
    await restart();

    await click("#setup");
    for (const i of [0, 1, 2]) await el('#settings input[name="where"][value="' + i + '"]').uncheck();
    assert.ok(await el("#applySettings").isDisabled());
    await el('#settings input[name="where"][value="1"]').check();
    await click("#applySettings");
    await click("#guideStart");
    await click(act("empty"));
    await next();
    await text("#guideSummary", /Area review/i);
    assert.equal(await el("#guideCSV").count(), 0);
    assert.match(await download(act("review")), /"AREA","COMPLETE","REVIEW","1","1"/);
    await click(act("extend"));
    await text("#live .panelhead h2", /Mozzarella/);
    await click(act("match"));
    await next();
    await text("#live .panelhead h2", /Tomato sauce/);
    await enter("3");
    await next();
    await text("#guideSummary .side h2", /Flour/);
    await text("#guideSummary .side", /25 kg short/);
    await click(act("desk"));
    await text("#recoBody", /earlier saved full count/);
    await restart();

    await page.setViewportSize({ width: 375, height: 820 });
    await click("#setup");
    await el('#settings input[value="Blind"]').check();
    await click("#applySettings");
    await click("#guideStart");
    await text("#live .book", /Blind count/);
    assert.equal(await el(act("match")).count(), 0);
    await page.evaluate(() => { window.print = () => {}; });
    await click(act("printblank"));
    const worksheet = await el("#paper").textContent();
    assert.match(worksheet, /Opening worksheet/);
    assert.doesNotMatch(worksheet, /Expected/);
    await qty("1.25");
    await click('[data-unit="kg"]');
    assert.equal(await el("#guideQty").inputValue(), "2.5");
    await save();
    await next();
    await enter("4");
    await next();
    await click('[data-unit="kg"]');
    await qty("1");
    await click('[data-unit="containers"]');
    await text("#guideFeedback", /precision/);
    assert.equal(await el("#guideQty").inputValue(), "1");
    await save();
    await next();
    const blind = await download("#guideCSV");
    assert.match(blind, /"Blind"/);
    assert.match(blind, /"Mozzarella","","","1.25","2.5","","","COUNTED"/);
    assert.match(blind, /"Tomato sauce","","","","1","","","COUNTED"/);
    await fit("blind summary");
    assert.deepEqual(failures, []);
    console.log("PASS: offline walk, errors, reload, drafts, snapshots, backups, area expansion, blind kg, demand, delivery, exports and six screen widths.");
  } finally {
    await browser.close();
  }
}

suite().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
