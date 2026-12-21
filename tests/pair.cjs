const { chromium } = require("playwright");
const fs = require("node:fs"),
  { splitCSV } = require("../forecast/src/forecast.js"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE, headless: true });
  try {
    const errors = [];
    for (const w of [375, 1280]) {
      const p = await b.newPage({ viewport: { width: w, height: 850 } });
      p.setDefaultTimeout(3200);
      p.on("pageerror", (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      p.on("request", (r) => {
        if (/^https?:/.test(r.url())) errors.push("Unexpected remote request");
      });
      const entry = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
      await p.goto(entry + "#start");
      await p.click("#guideStart");
      for (let i = 0; i < 3; i++) {
        await p.fill("#guideQty", ["2", "4", "3"][i]);
        if (i === 0) await p.fill("#note", 'Closing </script> · check "case"');
        await p.click("#guideForm [type=submit]");
        await p.click("#guideNext");
      }
      const one = () => p.click('[data-act="outlook"]');
      const getCSV = async (control) => {
        const [download] = await Promise.all([p.waitForEvent("download"), control.click()]);
        const [headers, ...rows] = splitCSV(fs.readFileSync(await download.path(), "utf8"));
        return rows.map((row) => Object.fromEntries(headers.map((key, j) => [key, row[j]])));
      };
      const opening = await getCSV(p.locator("#guideCSV"));
      assert.equal(opening.length, 3);
      const openingId = opening[0].Audit_ID;
      assert.ok(openingId);
      await one();
      const sub = p.frameLocator("#forecastFrame");
      await sub.locator(".briefgrid").waitFor();
      assert.match(await sub.locator(".feature").innerText(), /7:00 PM/);
      assert.match(await sub.locator("#activeSource").innerText(), /Imported/);
      if (process.env.QA) await p.screenshot({ path: path.join(process.env.QA, "pair" + w + ".png") });
      await sub.locator('.subnav [href="#simulate"]').click();
      await sub.locator('[data-test="busy"]').click();
      assert.match(await sub.locator("#verdict").textContent(), /3.2 kg/);
      await p.click("#returnCount");
      await one();
      assert.match(await sub.locator("#verdict").textContent(), /3.2 kg/);
      await p.click("#returnCount");
      // A delivery change must preserve the busier dinner and update only one load.
      await p.click('[data-act="desk"]');
      await p.click('[data-tab="dock"]');
      await p.click('[data-act="advance"]');
      await p.click('[data-act="advance"]');
      await p.fill("#received", "3");
      p.once("dialog", (dialog) => dialog.accept());
      await p.click('[data-act="advance"]');
      assert.match(await p.locator(".track .current").innerText(), /Received/i);
      await p.click('[data-act="return"]');
      await one();
      await sub.locator(".briefgrid").waitFor();
      assert.match(await sub.locator(".feature").innerText(), /6:32 PM/);
      assert.match(await sub.locator(".feature").innerText(), /3.2 kg/);
      await sub.locator('.subnav [href="#delivery"]').click();
      const shipment = sub.locator("#manifest .loadrow").filter({ hasText: "DEMO-01" });
      assert.match(await shipment.innerText(), /Received/i);
      assert.match(await shipment.innerText(), /\b6 kg/i);
      await sub.locator('.subnav [href="#action"]').click();
      const plan = await getCSV(sub.locator("#download"));
      assert.equal(plan.length, 21);
      assert.ok(plan.every((row) => row.Audit_ID === openingId));
      const mozzarella = (day) => plan.find((row) => row.Day === day && row.Ingredient === "Mozzarella");
      assert.equal(mozzarella("Friday").Opening_kg, "4");
      assert.equal(mozzarella("Friday").Demand_kg, "7.2");
      assert.equal(mozzarella("Friday").Unmet_kg, "3.2");
      assert.equal(mozzarella("Friday").Friday_dinner_change_pct, "30");
      assert.equal(mozzarella("Saturday").First_receipt_kg_on_day, "6");
      assert.equal(mozzarella("Saturday").Final_variance_kg_on_day, "-2");
      await p.click("#returnCount");
      await p.click('[data-act="desk"]');
      await p.click('[data-tab="dock"]');
      await p.click('[data-act="reverse"]');
      await p.click('[data-act="return"]');
      await one();
      await sub.locator(".briefgrid").waitFor();
      await sub.locator('.subnav [href="#delivery"]').click();
      assert.match(await shipment.innerText(), /\b8 kg/i);
      assert.doesNotMatch(await shipment.innerText(), /\b6 kg/i);
      await p.click("#returnCount");
      await p.click('[data-act="health"]');
      await p.click('[data-demand="0"]');
      await p.fill("#rate", "8");
      await p.click("#rateForm button[type=submit],#rateForm button.red");
      await p.click('[data-act="return"]');
      await one();
      await sub.locator(".briefgrid").waitFor();
      assert.match(await sub.locator(".feature").innerText(), /4 kg of orders uncovered/);
      await p.click("#returnCount");
      await p.click('#guideSummary [data-stop="1"]');
      await p.fill("#guideQty", "0");
      await p.click("#guideForm [type=submit]");
      await p.click("#guideNext");
      await one();
      await sub.locator(".briefgrid").waitFor();
      assert.match(await sub.locator(".feature").innerText(), /Flour runs out at 11:00 AM/);
      await p.click("#returnCount");
      assert.equal(
        await sub
          .locator('a[href^="../count/"], a[href^="https://wrig8202.github.io/inventory-count-tool"]')
          .count(),
        0,
        "Embedded Case 01 links must stay inside the connected experience",
      );
      await one();
      await sub.locator('.footer [data-count-view="count-story"]').click();
      await p.locator("#case").waitFor();
      await p.getByRole("button", { name: /Resume dinner forecast/ }).click();
      assert.match(await sub.locator(".feature").innerText(), /Flour runs out at 11:00 AM/);
      await p.click("#returnCount");
      await p.click("#demoLink");
      await p.getByText("Import an existing count CSV").click();
      await sub.locator("#cancel").click();
      assert.match(await sub.locator(".feature").innerText(), /Flour runs out at 11:00 AM/);
      await p.click("#returnCount");
      await p.getByText("Import an existing count CSV").click();
      await sub.locator("#file").waitFor();
      await sub
        .locator("#file")
        .setInputFiles(path.join(__dirname, "..", "forecast/examples/opening-count.csv"));
      await sub.locator("#apply").click();
      assert.match(await sub.locator(".feature").innerText(), /7:00 PM/);
      await p.click("#returnCount");
      // A preview starts from the worked example and leaves the zero-flour draft untouched.
      await p.goto(entry + "#sample");
      await p.locator("#sampleNotice").waitFor();
      await one();
      await sub.locator(".briefgrid").waitFor();
      assert.match(await sub.locator(".feature").innerText(), /7:00 PM/);
      await p.click("#returnCount");
      await p.click('[data-act="leaveSample"]');
      await one();
      await sub.locator(".briefgrid").waitFor();
      assert.match(await sub.locator(".feature").innerText(), /Flour runs out at 11:00 AM/);
      await p.close();
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: direct handoff, receipt revision and undo, retained scenario, matching CSV exports, local case links, recalculation, desktop and mobile",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
