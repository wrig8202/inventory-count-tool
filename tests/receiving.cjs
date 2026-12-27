const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url");
const file = (s) => path.resolve(__dirname, "..", s),
  url = (s) => pathToFileURL(file(s)).href;
const K = require("../forecast/src/forecast.js"),
  Dock = require("../forecast/src/dock.js");
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    const p = await browser.newPage({ acceptDownloads: true, offline: true }),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    p.setDefaultTimeout(3300);
    const loc = (x) => p.locator(x),
      act = (a) =>
        loc('#bay [data-b="' + a + '"]:visible')
          .first()
          .click(),
      expect = async (x, re) => assert.match(await loc(x).innerText(), re),
      download = async (a) => {
        const [d] = await Promise.all([p.waitForEvent("download"), act(a)]);
        return fs.readFileSync(await d.path(), "utf8");
      };
    async function fit(stage) {
      for (const width of [320, 375, 660, 768, 1280, 1920]) {
        await p.setViewportSize({ width, height: width > 1300 ? 1080 : 850 });
        const diff = await p.evaluate(() =>
          Math.max(
            document.documentElement.scrollWidth - innerWidth,
            document.getElementById("bayBoard").scrollWidth -
              document.getElementById("bayBoard").clientWidth,
          ),
        );
        assert.ok(diff <= 1, stage + " overflow " + diff + " at " + width);
      }
    }
    const submit = async (qty) => {
      await loc("#bayCount input").fill(String(qty));
      await loc("#bayCount button").click();
    };
    await p.goto(url("receiving/index.html"));
    await expect("#bayCall", /12:12 PM/);
    await fit("hero");
    await act("flour");
    await expect("#bayPlan", /18 min gap/);
    await fit("plan");
    await loc('#bayPlan [data-n="30"]').click();
    await expect("#bayPlan", /Same lunch risk/);
    await loc('#bayPlan [data-n="0"]').click();
    await act("switch");
    await act("run");
    await act("tv");
    await fit("TV");
    await act("arrive");
    await act("start");
    await act("finish");
    await expect(".bHot", /0.13 kg/);
    await fit("count");
    await submit(4);
    await expect("#bayError", /tally/);
    await loc("#bayCount input").fill("3");
    await act("watch");
    await act("stop");
    assert.equal(await loc("#bayCount input").inputValue(), "3");
    await act("tv");
    await submit(3);
    await expect(".bReceipt", /6 kg received/);
    await act("tv");
    const s = await download("log");
    await act("watch");
    await act("pause");
    await fit("replay");
    for (let n = 0; n < 11; n++) await act("forward");
    await expect("#bayFrame", /All receipts posted/);
    await act("stop");
    assert.equal(await download("log"), s);
    const c = K.readCount(await download("opening"));
    assert.equal(Dock.read(await download("delivery"), c).kg, 6);
    await act("start");
    await act("finish");
    await submit(4);
    await expect(".bAction", /Hold R-08/);
    await act("verify");
    await act("wrong");
    await expect("#bayPrompt", /stays on hold/);
    await act("match");
    await act("start");
    await act("finish");
    await submit(4);
    await expect(".bFoot", /3 of 3 posted/);
    await fit("done");
    await act("reset");
    await act("restart");
    await loc("#bayInput").setInputFiles(file("count/examples/opening-blind.csv"));
    await act("use");
    await expect("#baySource", /Blind/);
    await loc("#bayInput").setInputFiles(file("forecast/examples/delivery-v2.csv"));
    await loc("#bayModal[open]").waitFor();
    await expect("#bayTitle", /Shift unchanged/);
    await act("cancel");
    await expect("#baySource", /Blind/);
    await p.goto(url("index.html") + "#sample");
    await loc("#guideSummary [data-act=receiving]").click();
    await loc("#bayBack").waitFor();
    await expect("#baySource", /Case 01/);
    await fit("integrated");
    await act("flour");
    await act("run");
    await act("start");
    await act("finish");
    await submit(4);
    await act("start");
    await act("finish");
    await submit(3);
    await expect(".bFoot", /18 min/);
    await loc("#bayBack").click();
    await loc("#guideSummary").waitFor();
    await loc(".nav .identity").click();
    await loc('#story .journey [href="#receiving"]').click();
    await loc("#bay").waitFor();
    await expect(".bFoot", /18 min/);
    await act("watch");
    await p.keyboard.press("Escape");
    assert.equal(await loc("#bayPlayback").isVisible(), false);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Saturday queue, watch mode, gates, receipts, CSV round trip, connected navigation and 320–1920 px.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
