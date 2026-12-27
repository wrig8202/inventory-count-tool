"use strict";

// Offline regression checks for the investigation, the ledger and the Case 01 handoff.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const Audit = require("../count/src/count.js");
const { splitCSV } = require("../forecast/src/forecast.js");

const local = (file) => pathToFileURL(path.resolve(__dirname, "..", file)).href;
const portfolio = local("index.html");
const standalone = local("accuracy/index.html");
const draftKey = "last_slice_opening_draft_v2";
const archiveKey = "last_slice_opening_archive_v2";

function opening(id, date, mode = "Assisted", scope = [0, 1, 2]) {
  const audit = Audit.create(mode, scope);
  audit.id = "LS-" + id;
  audit.date = date;
  for (const i of scope) Audit.save(audit, i, String(Audit.stops[i].seen), "containers", "");
  return audit;
}

function records(text) {
  const [columns, ...rows] = splitCSV(text);
  return rows.map((row) => {
    assert.equal(row.length, columns.length);
    return Object.fromEntries(columns.map((key, i) => [key, row[i]]));
  });
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE,
    headless: true,
  });
  try {
    const errors = [];
    const p = await browser.newPage({ acceptDownloads: true });
    p.setDefaultTimeout(4500);
    p.on("pageerror", (error) => errors.push(error.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const el = (s) => p.locator(s);
    const click = (s) => el(s).click();
    const expect = async (s, re) => assert.match(await el(s).innerText(), re);
    const fit = async (view) => {
      for (const width of [1366, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 0, view + " overflows by " + overflow + "px at " + width + "px");
      }
    };
    const download = async (selector) => {
      const [file] = await Promise.all([p.waitForEvent("download"), click(selector)]);
      return fs.readFile(await file.path(), "utf8");
    };
    const details = async () => records(await download('[data-ac="export"]'));
    const upload = async (...texts) => {
      const [picker] = await Promise.all([
        p.waitForEvent("filechooser"),
        click('#acReport [data-ac="files"]'),
      ]);
      await picker.setFiles(
        texts.map((text, i) => ({
          name: "opening-" + i + ".csv",
          mimeType: "text/csv",
          buffer: Buffer.from(text),
        })),
      );
      await el("#acStage").waitFor();
    };
    const storage = () => p.evaluate(() => JSON.stringify(localStorage));

    // A positive net change hides two gaps. The receipt separates weight and exact stops.
    await p.goto(standalone);
    await el("#acBrief").waitFor();
    await expect("#acSlip", /86\.0%/);
    await expect("#acSlip", /1 of 3/);
    await expect("#acSlip", /\+1 kg/);
    await expect("#acSlip", /17 kg/);
    await fit("Opening");
    await click('#acBrief [data-ac="sauce"]');
    await expect("#acLead", /batch log/i);
    assert.equal(await el("#acLead .ac-line").count(), 3);
    await fit("Sauce");
    await el('#acLead [data-ac="cheese"]').press("Enter");
    await expect("#acLead", /18 other days matched/i);
    assert.equal(await el("#acLead .ac-line").count(), 4);
    await click('[data-ac="tickets"]');
    await expect("#acRemaining", /20 kg open/);
    const gaps = () => el('#acTicketTable [data-l="Gap kg"] b').allTextContents();
    assert.deepEqual(await gaps(), ["−2", "−4", "−6", "−8"]);
    await expect("#acDocket", /T-095/);
    await fit("Transfer tickets");
    await click('[data-ac="what-if"]');
    assert.deepEqual(await gaps(), ["0", "0", "0", "−2"]);
    await expect("#acResult", /3 of 4 Fridays reconcile/);
    await expect("#acWhat", /18 of 20 kg/);
    await expect("#acRemaining", /2 kg open/);
    assert.equal(await el('[data-ac="what-if"]').getAttribute("aria-pressed"), "true");
    const note = await download('[data-ac="note"]');
    assert.match(note, /T-095.*6 kg.*07:50.*08:14/);
    assert.match(note, /2 kg still unexplained/);
    await fit("Shift handoff");
    await click('[data-ac="as-is"]');
    assert.equal(await el("#acNext").isVisible(), false);
    assert.deepEqual(await gaps(), ["−2", "−4", "−6", "−8"]);
    await click('[data-ac="what-if"]');
    await click('#acNext [data-ac="ledger"]');

    // Simulating an earlier posting never changes any source balance or exported gap.
    assert.equal(await el("#acDate option").count(), 22);
    await expect("#acMetrics", /86\.0%/);
    await click('[data-ac="isolate"]');
    await expect("#acMetrics", /33\.3%/);
    await click('[data-ac="isolate"]');
    await expect("#acMetrics", /86\.0%/);
    const all = await details();
    assert.equal(all.length, 66);
    assert.deepEqual(
      all.slice(-3).map((r) => r.Delta_kg),
      ["-8", "0", "9"],
    );
    assert.equal(all.at(-3).On_file_kg, "12");
    assert.equal(all.at(-3).Counted_kg, "4");
    await el("#acStop").selectOption("0");
    await expect("#acMetrics", /33\.3%/);
    await expect("#acRows", /Mozzarella/);
    await click('#acCalendar [data-ac="day"][data-i="14"]');
    assert.equal(await el("#acDate").inputValue(), "14");
    const partial = await details();
    assert.equal(partial.length, 15);
    assert.ok(partial.every((r) => r.Ingredient === "Mozzarella" && r.Date <= "2026-12-11"));
    assert.equal(partial.at(-1).Prior_dates_same_type, "2026-11-27 | 2026-12-04");
    await el("#acDate").selectOption("0");
    assert.equal(await el('[data-ac="prev"]').isDisabled(), true);
    await expect("#acMetrics", /83\.3%/);
    assert.equal((await details())[0].Repeat, "No");
    await click("#acReviewTitle");
    await fit("Filtered ledger and count review");

    // Staging or cancelling a new set of CSVs must leave the active report unchanged.
    const current = opening("current", "2026-12-18");
    const prior = opening("prior", "2026-12-11");
    const revision = opening("revision", current.date);
    Audit.save(revision, 0, "3", "containers", "");
    const blind = opening("blind", "2026-12-15", "Blind");
    const area = opening("area", "2026-12-14", "Assisted", [0]);
    const one = Audit.exportCount(current);
    const two = Audit.exportCount(prior);
    await upload("Date,Ingredient\n2026-12-18,Mozzarella");
    await expect("#acStage [role=alert]", /Report unchanged/);
    await click('[data-ac="cancel"]');
    await upload(Audit.exportCount(blind));
    await expect("#acStage", /No eligible opening counts/);
    assert.equal(await el('[data-ac="apply"]').count(), 0);
    await click('[data-ac="cancel"]');
    await upload(one);
    await click('[data-ac="cancel"]');
    assert.equal(await el("#acDate option").count(), 22);
    assert.equal(await el("#acDate").inputValue(), "0");
    await upload(one, two, one, Audit.exportCount(revision));
    await expect("#acStage", /1 duplicate/);
    await click('[data-ac="apply"]');
    await expect("#acStage [role=alert]", /2026-12-18/);
    assert.equal(await el("#acDate option").count(), 22);
    await el('#acStage select[data-date="2026-12-18"]').selectOption(current.id);
    await fit("Import preview");
    await click('[data-ac="apply"]');
    await el("#acUser").waitFor();
    assert.equal(await el("#acDate option").count(), 2);
    assert.equal(await el("#acBrief").isVisible(), false);
    assert.equal(await el("#acTickets").isVisible(), false);
    const imported = await details();
    assert.equal(imported.length, 6);
    assert.equal(imported[0].Audit_ID, prior.id);
    assert.equal(imported[3].Audit_ID, current.id);
    assert.equal(imported[3].Repeat, "Yes");
    await fit("Imported openings");
    await click('#acReport [data-ac="reset"]');
    await el("#acBrief").waitFor();
    const example = await download('[data-ac="example"]');
    const fixture = path.resolve(__dirname, "../accuracy/examples/opening-history.csv");
    assert.deepEqual(records(example), records(await fs.readFile(fixture, "utf8")));

    // The connected story and a direct sample entry work without an upload.
    await click("#acSeries");
    await el("#story").waitFor();
    await click('#seriesNav [href="#accuracy"]');
    await el('#seriesNav [aria-current="page"][href="#accuracy"]').waitFor();
    await el("#acBrief").waitFor();
    assert.match(await p.title(), /Behind the Counter/);
    await fit("Connected case");
    await click("#acSeries");
    await el("#story").waitFor();
    await p.goto(portfolio + "#sample");
    await p.reload();
    const sample = records(await download("#guideCSV"));
    assert.equal(sample[0].Date, "2026-12-18");
    await click('#guideSummary [data-act="accuracy"]');
    await el('#acReturn[href="#sample"]').waitFor();
    assert.equal(await el("#acDate option").count(), 22);
    assert.equal((await details()).at(-1).Audit_ID, sample[0].Audit_ID);
    await click("#acReturn");
    await click('#guideSummary [data-stop="0"]');
    await el("#guideQty").fill("3");
    await click("#guideForm [type=submit]");
    await click("#guideNext");
    await click('#guideSummary [data-act="accuracy"]');
    await el("#acUser").waitFor();
    assert.equal(await el("#acBrief").isVisible(), false);
    assert.equal((await details()).at(-3).Counted_kg, "6");
    await click("#acReturn");
    await el("#sampleNotice").waitFor();
    await expect("#guideSummary", /6 kg counted/);
    assert.equal(await storage(), "{}");

    // A live count has only its own earlier eligible snapshots. No fabricated history.
    const pending = opening("pending", "2026-12-16");
    pending.pending[0] = { raw: "4", unit: "containers", note: "" };
    const archive = [
      current,
      prior,
      prior,
      pending,
      opening("future", "2026-12-19"),
      revision,
      area,
      blind,
    ].map((audit) => ({ audit, saved: audit.started }));
    await p.evaluate(
      ([draftKey, archiveKey, a, archive]) => {
        localStorage.setItem(draftKey, JSON.stringify({ a, screen: "brief", activeTab: "compare" }));
        localStorage.setItem(archiveKey, JSON.stringify(archive));
      },
      [draftKey, archiveKey, current, archive],
    );
    await p.goto(portfolio + "#walk");
    await p.reload();
    await el("#guideSummary").waitFor();
    const saved = await storage();
    await click('#guideSummary [data-act="accuracy"]');
    await el('#acReturn[href="#walk"]').waitFor();
    assert.deepEqual(await details(), imported);
    await click("#acReturn");
    await el("#guideSummary").waitFor();
    assert.equal(await storage(), saved);
    for (const count of [area, blind]) {
      await p.evaluate(
        ([key, a]) => {
          localStorage.setItem(key, JSON.stringify({ a, screen: "brief", activeTab: "compare" }));
        },
        [draftKey, count],
      );
      await p.reload();
      await el("#guideSummary").waitFor();
      assert.equal(await el('#guideSummary [data-act="accuracy"]').count(), 0);
    }
    await p.goto(local("count/index.html") + "#sample");
    await click('#guideSummary a[href="../accuracy/index.html"]');
    await el("#acBrief").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS: offline investigation, transfer test, note, ledger, exports, CSV review, sample and saved counts, 320–1366 px.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
