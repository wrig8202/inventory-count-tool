// BROWSER_EXECUTABLE can select an existing Chromium executable.
// Use the sibling count app by default. FIRST_DEMO selects a downloaded legacy demo instead.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path"),
  fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const entry = pathToFileURL(path.join(root, "index.html")).href;
const countFile = path.resolve(root, "../count/index.html");
const countEntry = process.env.FIRST_DEMO
  ? pathToFileURL(path.resolve(process.env.FIRST_DEMO)).href
  : fs.existsSync(countFile)
    ? pathToFileURL(countFile).href + "#start"
    : null;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE, headless: true });
  const errors = [];
  try {
    const p = await b.newPage({ acceptDownloads: true, viewport: { width: 1366, height: 950 } });
    p.setDefaultTimeout(3600);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push("External request " + r.url());
    });
    const click = (s) => p.locator(s).click();
    const expectText = async (s, re) => assert.match(await p.locator(s).innerText(), re);
    const go = async (view) => {
      await click('.subnav a[href="#' + view + '"]');
      await p.waitForSelector('.subnav a[href="#' + view + '"][aria-current]');
    };
    const download = async (s) => {
      const [dl] = await Promise.all([p.waitForEvent("download"), click(s)]);
      return fs.readFileSync(await dl.path());
    };
    async function original(values, fallback) {
      if (!countEntry) return fs.readFileSync(path.join(root, fallback));
      await p.goto(countEntry);
      await p.evaluate(() => localStorage.clear());
      await p.reload();
      await click("#guideStart");
      for (let i = 0; i < 3; i++) {
        await p.getByLabel("Counted containers").fill(String(values[i]));
        await p.getByRole("button", { name: "Save count", exact: true }).click();
        await click("#guideNext");
      }
      return download("#guideCSV");
    }
    const data = await original([2, 4, 3], "examples/opening-count.csv");
    const custom = await original([3.25, 0, 0.75], "tests/custom.csv");
    const file = async (buffer) =>
      p.setInputFiles("#file", { name: "Last Slice_KITCHEN_count.csv", mimeType: "text/csv", buffer });
    // Keep the original exports under test even when using fresh CSVs for the full walkthrough.
    if (countEntry) {
      for (const [fixture, quantity, risk] of [
        ["examples/opening-count.csv", /4 kg/, /7:00 PM/],
        ["tests/custom.csv", /6.5 kg/, /Flour runs out at 11:00 AM/],
      ]) {
        await p.goto(entry + "#start");
        await click("#start [data-csv]");
        await file(fs.readFileSync(path.join(root, fixture)));
        await p.waitForSelector("#apply:enabled");
        await expectText("#preview", quantity);
        await click("#apply");
        await p.waitForSelector(".briefgrid");
        await expectText(".feature", risk);
      }
    }
    await p.goto(entry + "#start");
    await click("#start [data-csv]");
    assert.deepEqual(
      await download("#sampleFile"),
      fs.readFileSync(path.join(root, "examples/opening-count.csv")),
    );
    await file(data);
    await p.waitForSelector("#apply:enabled");
    await expectText("#preview", /4 kg/);
    await click("#apply");
    await p.waitForSelector(".briefgrid");
    await expectText("#activeSource", /Imported/);
    await expectText(".feature", /7:00 PM/);
    await click(".feature [data-open]");
    await p.waitForSelector("#graph");
    await expectText("#facts", /2 kg short/);
    await p.selectOption("#reference", "system");
    await expectText("#comparison", /vs. 0 kg/);
    await click('[data-scope="week"]');
    await p.selectOption("#reference", "none");
    await expectText("#comparison", /38 kg/);
    await p.locator("#graph").press("End");
    await expectText("#reading", /Thu 9:00 PM/);
    await go("simulate");
    await click('[data-test="busy"]');
    await expectText("#verdict", /3.2 kg/);
    await click("#cover");
    await expectText("#verdict", /orders are covered/);
    await click('[data-test="late"]');
    await expectText("#verdict", /2 kg is at risk/);
    await go("delivery");
    await expectText("#manifest", /Sat 2:00 PM/);
    await click('[data-test="half"]');
    await expectText("#manifest", /4 kg/);
    await go("action");
    const plan = (await download("#download")).toString();
    assert.equal(plan.trim().split(/\r?\n/).length, 22);
    assert.match(plan, /Local pickup 4:00 PM 3.2 kg/);
    await click("#reset");
    await expectText("#activeSource", /Imported/);
    await click("#work [data-csv]");
    await file(Buffer.from(data.toString().split(/\r?\n/).slice(0, 3).join("\n")));
    await p.waitForSelector("#importError:not(:empty)");
    await expectText("#importError", /Missing Tomato sauce/);
    assert.equal(await p.locator("#apply").isEnabled(), false);
    await file(custom);
    await p.waitForSelector("#apply:enabled");
    await expectText("#preview", /6.5 kg/);
    await click("#apply");
    await p.waitForSelector(".briefgrid");
    await expectText(".feature", /Flour runs out at 11:00 AM/);
    await expectText(".summary", /2.25 kg/);
    await go("simulate");
    await click("#cover");
    await expectText("#help", /Lunch is 8.33 kg short/);
    await click("#reset");
    await expectText("#activeSource", /Imported/);
    await click("#useSample");
    await p.waitForSelector(".briefgrid");
    await expectText("#activeSource", /Sample/);
    await expectText(".feature", /7:00 PM/);
    // Captured v2 outputs from the public three-stop audit engine.
    const opening = fs.readFileSync(path.join(root, "examples/opening-count-v2.csv"));
    await click("#work [data-csv]");
    await file(Buffer.from(opening.toString().replaceAll('"FULL"', '"AREA"')));
    await expectText("#importError:not(:empty)", /area check/);
    assert.equal(await p.locator("#apply").isEnabled(), false);
    await file(opening);
    await p.waitForSelector("#apply:enabled");
    await expectText("#preview", /full opening.*assisted.*3\/3/i);
    await expectText("#preview", /LS-Friday-01/);
    await expectText("#preview", /90.23 kg/);
    await expectText("#preview", /0 kg CSV/);
    await click("#apply");
    await expectText("#activeSource", /2026-12-18.*LS-Friday-01/);
    await expectText(".feature", /5:40 PM/);
    await expectText(".summary", /No demand/);
    await go("outlook");
    await expectText("#comparison", /5 kg in this plan vs. 0 kg/);
    await p.selectOption("#reference", "opening");
    await expectText("#comparison", /5 kg in this plan vs. 5 kg/);
    await click('[data-scope="week"]');
    await p.selectOption("#reference", "none");
    await expectText("#comparison", /vs. 59 kg/);
    await click('[data-pick="1"]');
    for (const ref of ["none", "system", "opening"]) {
      await p.selectOption("#reference", ref);
      await expectText("#comparison", /0 kg in this plan vs. 0 kg/);
      await expectText("#facts", /No demand/);
    }
    await go("simulate");
    await click('[data-test="busy"]');
    await expectText("#comparison", /0 kg in this plan vs. 0 kg/);
    await go("action");
    const trace = (await download("#download")).toString();
    assert.match(trace, /"Audit_ID","Audit_Scope","Count_Mode"/);
    assert.match(trace, /"2026-12-18","Flour","Friday"/);
    assert.match(trace, /"LS-Friday-01","FULL","Assisted","0","CSV"/);
    await click("#work [data-csv]");
    await file(fs.readFileSync(path.join(root, "tests/blind.csv")));
    await p.waitForSelector("#apply:enabled");
    await expectText("#preview", /full opening.*blind/i);
    await click("#apply");
    await p.waitForSelector(".briefgrid");
    await go("outlook");
    assert.equal(await p.locator('#reference option[value="system"]').isEnabled(), false);
    await expectText("#facts", /Unknown/);
    await click("#work [data-csv]");
    await file(Buffer.from("Ingredient,Total_kg\nMozzarella,4\nFlour,100\nTomato sauce,9"));
    await p.waitForSelector("#apply:enabled");
    await expectText("#preview", /receipt history/);
    await click("#apply");
    await p.waitForSelector(".briefgrid");
    await expectText(".warning", /receipt history/);
    await click("#useSample");
    await expectText("#activeSource", /Sample/);
    for (const hash of ["", "#case", "#process", "#start"]) {
      await p.goto(entry + hash);
      await p.waitForSelector(hash || "#case");
    }
    for (const width of [320, 375, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await p.goto(entry + "#start");
      await click("#start [data-csv]");
      await file(opening);
      await p.waitForSelector("#apply:enabled");
      assert.ok(
        await p.evaluate(() => {
          const d = document.querySelector("dialog");
          return d.scrollWidth <= d.clientWidth;
        }),
        "CSV preview overflow at " + width,
      );
      await click("#apply");
      await p.waitForSelector(".briefgrid");
      for (const view of [
        "case",
        "process",
        "start",
        "brief",
        "delivery",
        "simulate",
        "outlook",
        "action",
      ]) {
        await p.goto(entry + "#" + view);
        await p.waitForSelector(
          ["case", "process", "start"].includes(view)
            ? "#" + view
            : '.subnav a[href="#' + view + '"][aria-current]',
        );
        if (view === "case" || view === "start") {
          assert.ok(
            await p.evaluate(() =>
              [...document.querySelectorAll(".receipt-wrap")]
                .filter((n) => n.offsetWidth)
                .every((box) => {
                  const frame = box.getBoundingClientRect();
                  return [...box.querySelectorAll("text,.receipt-total strong,.stamp")].every((el) => {
                    const b = el.getBoundingClientRect();
                    return b.left >= frame.left && b.right <= frame.right && b.bottom <= frame.bottom;
                  });
                }),
            ),
            view + " receipt cropped at " + width,
          );
        }
        assert.ok(
          await p.evaluate(() => document.body.scrollWidth <= innerWidth),
          view + " overflow at " + width,
        );
      }
    }
    console.log(
      "PASS: legacy and v2 counts, demand, traceability, receipt bounds, validation, references, timing, pickup, scenario reset, shift CSV, six viewport widths, offline execution.",
    );
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
