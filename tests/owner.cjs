"use strict";
const assert = require("node:assert/strict"),
  { chromium } = require("playwright"),
  { pathToFileURL } = require("node:url"),
  path = require("node:path");
const url = (s = "index.html") => pathToFileURL(path.resolve(__dirname, "..", s)).href;
const cases = ["count", "forecast", "accuracy", "receiving", "suppliers", "weekly", "network"];
const entry = process.env.OWNER_FILE ? url(process.env.OWNER_FILE) : url();
(async () => {
  const b = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    const errors = [];
    for (const width of [320, 390, 1280]) {
      const p = await b.newPage({
        viewport: { width, height: width === 320 ? 640 : 844 },
        offline: true,
        hasTouch: true,
      });
      p.setDefaultTimeout(3300);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      const el = (x) => p.locator(x),
        click = (x) => el(x).click(),
        fit = async () =>
          assert.ok(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            "width " + width + " " + p.url(),
          );
      await p.goto(entry);
      await el("#question").waitFor();
      assert.match(await el("#question").innerText(), /You own a pizza shop/);
      assert.match(await el("#rows").innerText(), /113 kg/);
      assert.equal(await el("#fieldNotes").evaluate((e) => e.open), false);
      assert.ok(
        await el('meta[property="og:image"]')
          .getAttribute("content")
          .then((v) => v.endsWith("last-slice.png")),
      );
      const checkButton = async (selector) => {
        const box = await el(selector).last().boundingBox();
        assert.ok(
          box.y >= 0 && box.y + box.height <= p.viewportSize().height + 1,
          selector + " within view at " + width + "px, " + p.url(),
        );
      };
      await checkButton(".pick");
      // A casual visitor can finish the entire story with just two taps per stop.
      for (let j = 0; j < 7; j++) {
        await el("#menu option[value='" + j + "']:checked").waitFor({ state: "attached" });
        await checkButton(".pick");
        await el(".pick").first().click();
        if (!j) assert.match(await el("#because").innerText(), /7 PM/);
        assert.equal(await el("#experiment").evaluate((e) => e.open), false);
        await checkButton("#next");
        await click("#next");
      }
      await el("#win").waitFor();
      assert.match(await el("#win").innerText(), /You just practiced industrial engineering/);
      assert.match(await el("#promise").innerText(), /\$60/);
      await click("#restart");
      await el("#hint").waitFor();
      await el("#menu").selectOption("7");
      await el("#resume").waitFor();
      assert.ok(await el("#win").isHidden());
      await click("#resume");
      await el("#hint").waitFor();
      const y = (await el(".pick").first().boundingBox()).y;
      assert.ok(y + 48 < p.viewportSize().height, "Both choices fit on the opening screen");
      for (let j = 0; j < 7; j++) {
        const n = j + 1;
        await el("#menu option[value='" + j + "']:checked").waitFor({ state: "attached" });
        assert.equal(await el("#menu").inputValue(), String(j));
        await fit();
        await el(".pick").last().click();
        await el("#finding").waitFor();
        await checkButton("#next");
        if ([2, 3, 4, 5].includes(j)) await click("#experimentTitle");
        if ([2, 3, 5].includes(j)) await el("#switcher").selectOption("1");
        if (j === 3) {
          await assertLate();
          async function assertLate() {
            assert.match(await el("#finding").innerText(), /Unload flour/);
            assert.match(await el("#rows").innerText(), /18 min/);
          }
          await el("#switcher").selectOption("0");
          assert.match(await el("#finding").innerText(), /Waiting protects lunch/);
          assert.match(await el("#rows").innerText(), /12 min/);
          await el("#switcher").selectOption("1");
          await assertLate();
        }
        if (j === 4) {
          await el("#switcher").fill("4.75");
          assert.match(await el("#delta").innerText(), /tie/);
          assert.match(await el("#finding").innerText(), /tie/);
          await el("#switcher").fill("4");
          assert.match(await el("#finding").innerText(), /extra \$3/);
          await el("#switcher").fill("4.75");
        }
        await fit();
        await click("#full");
        if (j === 1) {
          await el("#forecastPanel[open]").waitFor();
          assert.ok(p.url().endsWith("#forecast"));
          await p.reload();
          await el("#forecastPanel[open]").waitFor();
          await click('#forecastPanel [href="#owner-2"]');
        } else {
          await el("#ownerHere").waitFor();
          await fit();
          assert.equal(await el("#ownerHere").getAttribute("href"), "#owner-" + n);
          if (j === 3) await el('[data-b="delay"][data-n="30"][aria-pressed=true]').waitFor();
          if (j === 4) assert.equal(await el("#spFee").inputValue(), "475");
          if (j === 6) assert.equal(await el("#nwMove").inputValue(), "50");
          await click("#ownerHere");
        }
        await el("#next").waitFor();
        assert.equal(await el(".pick").last().getAttribute("aria-pressed"), "true");
        await click("#next");
        await el(n === 7 ? "#finish" : "#question").waitFor();
      }
      await fit();
      assert.match(await el("#finalIntro").innerText(), /all seven/);
      assert.match(await el("#promise").innerText(), /\$50/);
      await el('#record a[href="#owner-5"]').click();
      assert.equal(await el("#switcher").inputValue(), "4.75");
      await p.goBack();
      await el("#finish").waitFor();
      await click("#restart");
      await el("#hint").waitFor();
      await el("#menu").selectOption("3");
      await el(".pick").first().click();
      await click("#next");
      await click("#back");
      await el("#explain").waitFor();
      await click('#trail [href="#overview"]');
      await el("#story").waitFor();
      await click('#story [href="#owner-1"]');
      await el("#question").waitFor();
      if (!process.env.OWNER_FILE) {
        for (const [k, name] of cases.entries()) {
          await p.goto(url(name + "/index.html"));
          await el("#ownerNext").waitFor();
          await fit();
          await click("#ownerNext");
          await el(k === 6 ? "#finish" : "#question").waitFor();
          assert.equal(await el("#menu").inputValue(), String(k + 1));
        }
      }
      console.log("Owner walkthrough passed", width, "px, first choice at", y, "px");
      await p.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
