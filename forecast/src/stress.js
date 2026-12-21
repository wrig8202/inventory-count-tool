/* Recalculate service after an intervention so spare stock can carry into Saturday. */
const Stress = ((model) => {
  "use strict";
  const { items, fmt, when, round, project } = model;
  const trials = [
    ["Normal dinner", 0, false],
    ["Busier dinner", 30, false],
    ["Late delivery", 0, true],
    ["Both changes", 30, true],
  ];

  function delayLock(load) {
    if (["received", "partial"].includes(load.state))
      return "The first shipment already has a receipt. Its arrival stays fixed.";
    if (load.linked) return "The linked delivery keeps its replay time.";
    if (load.state === "held") return "Confirm the arrival time before testing a late delivery.";
    if (!load.kg) return "There is no first shipment to delay.";
    if (load.at + 6 > 165)
      return "A six-hour delay would move the first shipment beyond Thursday service.";
    return "";
  }

  function run(k, start, plan, daily) {
    const f = project(k, start, plan, false, daily);
    return {
      first: f.rows.slice(0, 7).find((r) => r.gap > 0)?.first ?? null,
      lunch: f.rows[0].lunchMiss,
      dinner: f.dinnerGap,
      friday: f.rows[0].gap,
      week: round(f.rows.slice(0, 7).reduce((sum, r) => sum + r.gap, 0)),
    };
  }

  function rows(k, start, plan, daily) {
    const lock = delayLock(plan.changes[k]);
    return trials.map(([name, rush, delay], index) => {
      const draft = structuredClone(plan);
      draft.rush = rush;
      const load = draft.changes[k];
      const unavailable = delay ? lock : "";
      if (delay && !unavailable) load.at += 6;
      const before = run(k, start, draft, daily);
      // Pack rounding applies only to the extra purchase. Keep an existing pickup intact.
      const packs = Math.max(0, Math.ceil((before.dinner - 1e-7) / items[k].pack));
      const add = packs * items[k].pack;
      load.extra = round(load.extra + add);
      const after = run(k, start, draft, daily);
      return { index, name, draft, unavailable, before, after, packs, add };
    });
  }

  const kg = (n) => (n > 0 && n < 0.005 ? "&lt;0.01" : fmt(n)) + " kg";
  const short = (n) => (n ? `<strong class="risk">${kg(n)}</strong>` : "Covered");
  function render(k, start, plan, daily) {
    const item = items[k],
      load = plan.changes[k],
      current = run(k, start, plan, daily);
    const lock = delayLock(load);
    const card = ({ index, name, draft, before, after, add, packs }) => {
      const amount = packs ? `${packs} ${item.unit}${packs === 1 ? "" : "s"}` : "None";
      const eta =
        load.state === "held"
          ? "Timing unknown"
          : load.kg || ["received", "partial"].includes(load.state)
            ? when(draft.changes[k].at)
            : "Canceled";
      const result = after.week
        ? `<b class="risk">${kg(after.week)} short</b><small>${when(after.first)}</small>`
        : "<b>Covered</b>";
      return `<article class="trial">
        <div class="trial-name"><b>${name}</b><small>${draft.rush ? "+30%" : "Normal"} · ${eta}</small></div>
        <div><small>First gap</small>${before.first === null ? "None" : when(before.first)}</div>
        <div><small>Friday short</small>${short(before.friday)}</div>
        <div><small>Week short</small>${short(before.week)}</div>
        <div class="trial-add"><small>Add at 4 PM</small><b>${amount}</b>${add ? `<small>${kg(add)}</small>` : ""}</div>
        <div class="trial-result"><small>After pickup</small>${result}</div>
        <button type="button" class="button light small" data-stress="${index}" aria-label="Apply ${name.toLowerCase()}${add ? " and add " + amount : ""}">Apply</button>
      </article>`;
    };
    const scenarios = rows(k, start, plan, daily).filter((row) => !row.unavailable);
    return `<section class="stress-check" aria-labelledby="stress-title">
      <div class="listhead"><h3 id="stress-title">How much should we pick up?</h3><span class="fine">${item.name} · ${kg(item.pack)} per ${item.unit}</span></div>
      <div class="stress-strip"><b>Current plan</b><span>Friday · ${short(current.friday)}${current.friday ? " short" : ""}</span><span>Week · ${short(current.week)}${current.week ? " short" : ""}</span><span>4 PM draft · ${kg(load.extra)}</span>${load.collected ? `<span>Collected · ${kg(load.collected)}</span>` : ""}</div>
      <div class="trials">
        <div class="trial trial-head" aria-hidden="true"><span>Friday dinner · delivery</span><span>First gap</span><span>Friday short</span><span>Week short</span><span>Add at 4 PM</span><span>After pickup</span><span></span></div>
        ${scenarios.map(card).join("")}
      </div>
      ${scenarios.some((s) => s.before.lunch) ? '<p class="warning">A 4 PM pickup comes too late for lunch. Arrange earlier supply for any lunch gap.</p>' : ""}
      <p class="fine">Each pickup covers Friday dinner. “After pickup” shows any shortfall through Thursday. ${lock || "Late deliveries arrive six hours after the current estimate."} <b>Apply</b> changes dinner demand across the kitchen and adds the packs shown to your ${item.name.toLowerCase()} pickup. No order is placed.</p>
    </section>`;
  }
  return { rows, render };
})(typeof module !== "undefined" && module.exports ? require("./forecast.js") : Kitchen);
if (typeof module !== "undefined" && module.exports) module.exports = Stress;
