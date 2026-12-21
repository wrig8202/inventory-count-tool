// Browser regression checks for the sample brief and the data handed to the next shift.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    const failures = [];
    const p = await browser.newPage({ acceptDownloads: true });
    p.on("pageerror", (error) => failures.push(error.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) failures.push(r.url());
    });
    p.setDefaultTimeout(3500);
    const demo = pathToFileURL(path.resolve(__dirname, "..", "index.html")).href;
    const click = (selector) => p.locator(selector).click();
    const expect = async (s, re) => assert.match(await p.locator(s).innerText(), re);
    const act = (name) => click('#live [data-act="' + name + '"]');
    const tab = (name) => click('#live [data-tab="' + name + '"]');
    const storage = () => p.evaluate(() => JSON.stringify(localStorage));
    await p.goto(demo + "#sample");
    await expect("#sampleNotice", /Sample count/);
    await expect("#guideSummary", /Net difference \+1 kg.*17 kg/);
    assert.equal(await storage(), "{}");
    for (const width of [320, 375, 640, 1024, 1440]) {
      await p.setViewportSize({ width, height: 860 });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await p.pdf({ format: "Letter" });
    await expect("#paper", /Secure 2 kg.*4 kg against 6 kg/);
    await act("health");
    await click('[data-demand="0"]');
    await p.fill("#rate", "4.01");
    await click("#rateForm button.red");
    await expect("#dosBody", /Under 1 day/);
    await expect("#dosBody", /0\.01 kg/);
    await tab("dock");
    await act("advance");
    await act("advance");
    await p.fill("#received", "3");
    await tab("compare");
    await tab("dock");
    assert.equal(await p.inputValue("#received"), "3");
    p.once("dialog", (d) => d.accept());
    await act("advance");
    await act("return");
    await expect("#guideSummary", /6 kg of mozzarella received against 8 kg/);
    await click('#guideSummary [data-stop="0"]');
    await p.fill("#guideQty", "3");
    await click("#guideForm button[type=submit]");
    await click("#guideNext");
    await p.pdf({ format: "Letter" });
    await expect("#paper", /Counted 6 kg/);
    assert.equal(await storage(), "{}");
    await act("leaveSample");
    await p.waitForSelector("#guideQty");
    assert.equal(await p.inputValue("#guideQty"), "");
    for (const qty of ["1.5", "4", "3"]) {
      await p.fill("#guideQty", qty);
      await click("#guideForm button[type=submit]");
      await click("#guideNext");
    }
    await act("snapshot");
    await click('#modal [data-act="confirmSave"]');
    await act("desk");
    await tab("dock");
    await act("advance");
    await act("advance");
    await p.fill("#received", "2.5");
    await p.reload();
    assert.equal(await p.inputValue("#received"), "2.5");
    await act("return");
    await click('#guideSummary [data-stop="0"]');
    await p.fill("#guideQty", "2.25");
    await p.fill("#note", "Recount before lunch");
    const draft = await storage();
    await click("#demoLink");
    const sample = p.locator("#start [data-sample-brief]");
    if (await sample.count()) await sample.first().click();
    else await p.goto(demo + "#sample");
    await expect("#sampleNotice", /Return to my draft/);
    await expect("#guideSummary", /4 kg counted/);
    await act("desk");
    assert.equal(await p.locator('#live [data-act="snapshot"]').count(), 0);
    await tab("dock");
    await act("advance");
    await act("leaveSample");
    await p.waitForSelector("#guideQty");
    assert.equal(await p.inputValue("#guideQty"), "2.25");
    assert.equal(await p.inputValue("#note"), "Recount before lunch");
    assert.equal(await storage(), draft);
    assert.deepEqual(failures, []);
    console.log(
      "PASS: sample brief, day threshold, receipt edits, print freshness, draft and archive isolation.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
