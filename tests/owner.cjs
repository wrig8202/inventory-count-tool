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
      await click("#bio");
      await el("#maker[open]").waitFor();
      assert.match(await el("#maker").innerText(), /industrial engineer/);
      assert.equal(await el("#maker a").last().getAttribute("href"), "https://oliviawright.me/contact/");
      await p.keyboard.press("Escape");
      await el("#maker").waitFor({ state: "hidden" });
      // The last pickup is a reversible trial. It must never change the seven decisions.
      const tryPickup = async (before, after, price) => {
        const loads = () => el("#win .then strong").allTextContents();
        const recorded = await el("#record").innerText();
        assert.deepEqual(await loads(), before);
        await click("#ticket301");
        assert.equal(await el("#ticket301").getAttribute("aria-pressed"), "true");
        assert.deepEqual(await loads(), after);
        assert.ok((await el("#promise").innerText()).includes(price));
        assert.equal(await el("#record").innerText(), recorded);
        await fit();
        await click("#ticket301");
        assert.equal(await el("#ticket301").getAttribute("aria-pressed"), "false");
        assert.deepEqual(await loads(), before);
        assert.equal(await el("#record").innerText(), recorded);
      };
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
      assert.match(await el("#win").innerText(), /one more pizza for pickup at Old Town/);
      assert.match(await el("#promise").innerText(), /\$60/);
      assert.match(await el('#record a[href="#owner-2"]').innerText(), /runs out at 7 PM/);
      await tryPickup(["150 / 160", "150 / 160"], ["151 / 160", "150 / 160"], "$60");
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
        assert.equal(await el("#progress .on").count(), 1);
        assert.match(await el("#position").textContent(), new RegExp("Decision " + n + " of 7"));
        await fit();
        await el(".pick").last().click();
        await el("#finding").waitFor();
        await checkButton("#next");
        if ([2, 3, 4, 5].includes(j)) await click("#experimentTitle");
        if ([2, 3, 5].includes(j)) await el("#switcher").selectOption("1");
        if (j === 3) {
          await assertLate();
          async function assertLate() {
            assert.match(await el("#finding").innerText(), /door sits idle/);
            assert.match(await el("#because").innerText(), /unload flour/);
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
          // A delayed arrival makes both queues miss prep. There is no positive break-even fee.
          assert.match(await el("#delta").innerText(), /even with free pickups/);
          assert.match(await el("#finding").innerText(), /save \$21/);
          await el("#switcher").fill("4");
          assert.match(await el("#finding").innerText(), /save \$18/);
          assert.match(await el("#because").innerText(), /12:30 PM.*12:15 PM/);
          assert.match(await el("#context").innerText(), /\$4\./);
          await el("#switcher").fill("4.75");
        }
        if (j === 5) {
          assert.match(await el("#because").innerText(), /flour plan/);
          assert.match(await el("#delta").innerText(), /15 to 40 kg/);
        }
        await fit();
        await click("#full");
        if (j === 1) {
          await el("#forecastPanel[open]").waitFor();
          assert.ok(p.url().endsWith("#forecast"));
          const frame = p.frameLocator("#forecastFrame");
          await frame.locator("#content").getByText(/2 kg of mozzarella/i).first().waitFor();
          assert.doesNotMatch(await frame.locator("#content").innerText(), /Mozzarella runs out at 7/);
          await p.reload();
          await el("#forecastPanel[open]").waitFor();
          await click('#forecastPanel [href="#owner-2"]');
        } else {
          await el("#ownerHere").waitFor();
          await fit();
          assert.equal(await el("#ownerHere").getAttribute("href"), "#owner-" + n);
          if (j === 3) await el('[data-b="delay"][data-n="30"][aria-pressed=true]').waitFor();
          if (j === 4) {
            assert.equal(await el("#spFee").inputValue(), "475");
            await p.reload();
            await el("#ownerHere").waitFor();
            assert.match(await el("#spSource").innerText(), /12:30 PM/);
            assert.match(await el("#spAdvice").innerText(), /Bell Meadow costs \$21.00 less/);
          }
          if (j === 5) {
            assert.equal(await el("#wkMove").inputValue(), "4");
            assert.match(await el("#wkImpact").innerText(), /15 kg to 40 kg/);
          }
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
      assert.match(await el('#record a[href="#owner-2"]').innerText(), /pickup covers dinner/);
      assert.match(await el('#record a[href="#owner-5"]').innerText(), /\$21 less/);
      await tryPickup(["160 / 160", "140 / 160"], ["160 / 160", "141 / 160"], "$51");
      await click("#ticket301");
      await p.reload();
      await el("#win").waitFor();
      assert.equal(await el("#riverSlots").innerText(), "140 / 160");
      assert.equal(await el("#record a").count(), 7);
      await el('#record a[href="#owner-5"]').click();
      assert.equal(await el("#switcher").inputValue(), "4.75");
      await p.goBack();
      await el("#finish").waitFor();
      await click("#restart");
      await el("#hint").waitFor();
      await el("#menu").selectOption("3");
      await el(".pick").first().click();
      await click("#next");
      await el(".pick").last().click();
      assert.match(await el("#finding").innerText(), /save \$50/);
      await click("#back");
      await el("#explain").waitFor();
      await el(".pick").last().click();
      await click("#next");
      await el("#menu option[value='4']:checked").waitFor({state:"attached"});
      assert.match(await el("#finding").innerText(), /save \$29/);
      await click("#experimentTitle");
      await el("#switcher").fill("4.75");
      assert.match(await el("#finding").innerText(), /tie/);
      await el("#switcher").fill("4");
      assert.match(await el("#finding").innerText(), /extra \$3/);
      await click("#full");
      await el("#ownerHere").waitFor();
      assert.match(await el("#spSource").innerText(), /12:00 PM/);
      assert.match(await el("#spAdvice").innerText(), /Clover Dairy costs \$3.00 less/);
      await click("#ownerHere");
      await click("#experimentTitle");
      await el("#switcher").fill("15");
      assert.match(await el("#trial").innerText(), /\$4 trial/);
      await click("#trial");
      await el("#ownerHere").waitFor();
      assert.equal(await el("#spFee").inputValue(), "400");
      await click("#ownerHere");
      await click("#full");
      await el("#ownerHere").waitFor();
      await p.reload();
      await el("#ownerHere").waitFor();
      assert.equal(await el("#spFee").inputValue(), "1500");
      assert.match(await el("#spAdvice").innerText(), /Bell Meadow costs \$41.00 less/);
      await click("#ownerHere");
      await el("#menu").selectOption("6");
      await el(".pick").first().click();
      await click("#full");
      await el("#ownerHere").waitFor();
      assert.equal(await el("#nwMove").inputValue(), "60");
      await click("#ownerHere");
      await el(".pick").last().click();
      await click("#trial");
      await el("#ownerHere").waitFor();
      assert.equal(await el("#nwMove").inputValue(), "60");
      await click("#ownerHere");
      await click("#full");
      await el("#ownerHere").waitFor();
      assert.equal(await el("#nwMove").inputValue(), "50");
      await click("#ownerHere");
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
