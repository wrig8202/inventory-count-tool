// Workspace views. These share the current session with the chart and handoff.
let check = Coverage.defaults(),
  dockRecord = null,
  fileJob = 0,
  spotChecks = {};
const sourcePlan = () => (dockRecord ? Kitchen.attach(defaults(), dockRecord) : defaults());
function csvText(rows) {
  return rows
    .map((r) => r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
}
const opt = (value, selected, title) =>
  `<option value="${value}" ${value === selected ? "selected" : ""}>${title}</option>`;
const stockRisk = (n) => (n ? "risk" : "safe");
function coverage() {
  const rows = Coverage.view(count, plan, check),
    t = check.time;
  const gapCount = rows.filter((r) => r.gap).length,
    flagged = rows.filter((r) => r.pending?.length || r.unknown).length;
  const current = check.basis === "stock" ? "Physical count" : "System record";
  return `<div class="covertools">
 <label>Replay through<select class="field" id="asOf">${Coverage.windows.map((h) => opt(h, t, when(h))).join("")}</select></label>
 <label>Opening stock<select class="field" id="basisSelect">${opt("stock", check.basis, "Physical count")}${opt("system", check.basis, "System record")}</select></label>
 <label>Include in projection<select class="field" id="policy">${Object.entries(Coverage.sources)
   .map(([key, v]) => opt(key, check.scope, v))
   .join("")}</select></label>
 <label>Horizon<select class="field" id="horizon">${[7, 14].map((n) => opt(n, check.horizon, n + " days")).join("")}</select></label>
 </div>
 <div class="replayNote"><span>${current} · ${when(t)} · ${rows.length} of 3 ingredients</span><label><input id="attention" type="checkbox" ${check.attention ? "checked" : ""}> Needs attention</label>${JSON.stringify(check) !== JSON.stringify(Coverage.defaults()) ? '<button class="text-button" id="clearCoverage">Reset view</button>' : ""}<button class="text-button" id="covCSV" ${rows.length ? "" : "disabled"}>Export this view ↓</button></div>
 <div class="nowgrid">${rows.map((r) => currentCard(r)).join("") || '<div class="empty">No ingredients need attention. Clear the filter to see the full kitchen.</div>'}</div>
 <div class="listhead"><h3>${check.scope === "posted" ? "Service with recorded receipts" : "Where service depends on a delivery"}</h3><span class="fine">${gapCount} with a gap · ${flagged} to verify</span></div>
 ${rows.length ? matrix(rows, 0) + (check.horizon === 14 ? matrix(rows, 7) : "") : ""}
 <p class="fine">The replay changes this view and its CSV only. Cells show closing kg. Select an ingredient for its Friday plan. <strong class="risk">Short</strong> gives unmet kg instead. <b class="depkey">Needs supply</b> means removing unconfirmed supply would leave more orders uncovered.${check.horizon === 14 ? " Week two repeats the original schedule and usual demand. One-off changes apply only in week one." : ""}</p>
 <details class="fold"><summary>How the replay works</summary><p>Only receipts marked received by the selected time add to estimated stock. We subtract the quantity the kitchen could have served by then. An overdue shipment or proposed pickup stays out until someone confirms it or updates the time. The projection includes recorded receipts at their replay time, even when they occur after the checkpoint. The estimate assumes uniform use within each service.</p><p>Days of supply use the remaining demand of this service day, then the next active days. The ≥ sign means stock lasts through the horizon. Less than one service day is critical, under 1.5 calls for expediting, and under three is a watch. A projected gap or an unresolved receipt also needs attention.</p><p>This replay changes only this view and its export. The other tabs preserve Friday’s original planning perspective. A spot check compares a new observation with the estimate and leaves the count intact.</p></details>
 ${check.basis === "stock" ? spotForm(rows) + countTrace() : ""}
 <div class="actions">${next("delivery", "Review deliveries")}${next("outlook", "Friday forecast", true)}</div>`;
}
function currentCard(r) {
  const it = items[r.k];
  if (r.unknown)
    return `<article class="nowcard"><b>${it.name}</b><h3>Unknown</h3><p>The opening file has no system balance. Switch to the physical count to see coverage.</p></article>`;
  const off = r.altGap !== null && Math.abs(r.altGap - r.gap) > 1e-7;
  return `<article class="nowcard">
 <div class="stateLine"><h3>${it.name}</h3><b class="${stockRisk(r.tier === "Critical" || r.tier === "Expedite")}">${r.tier}</b></div>
 <div class="bigstock">${kg(r.stock)}<small>Estimated now</small></div>
 <div class="equation">${fmt(r.start)} opening + ${fmt(r.posted)} received − ${fmt(r.used)} used</div>
 ${line("Cover · " + r.target + " d target", Coverage.displayDays(r.cover))}${line("In transit or at door", kg(r.incoming))}${line("Projected close", kg(r.close))}
 <div class="cue ${stockRisk(r.gap)}">${r.gap ? "First gap · " + when(r.first) : r.relies !== null ? "Needs supply by " + Coverage.date(r.relies) : "No projected gap"}</div>
 ${r.missed ? `<small>${kg(r.missed)} missed before this check.</small>` : ""}
 ${off ? `<small>Remaining shortfall · ${kg(r.gap)} vs. ${kg(r.altGap)} using ${check.basis === "stock" ? "the system" : "the count"}.</small>` : ""}
 ${r.pending.length ? `<button class="reviewLink" data-review="${r.k}">Verify ${r.pending.map((l) => l.id).join(", ")} ↗</button>` : ""}
 </article>`;
}
function matrix(rows, offset) {
  return `<div class="servicemap" role="region" aria-label="Week ${offset ? 2 : 1} closing inventory" tabindex="0"><table><thead><tr><th>Week ${offset ? 2 : 1}</th>${days.map((day) => `<th>${day.slice(0, 3)}</th>`).join("")}</tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr><th><button data-open="${r.k}" title="Open the original Friday planning view">${items[r.k].name} ↗</button></th>${
          r.unknown
            ? '<td colspan="7">System balance unknown</td>'
            : r.byDay
                .slice(offset, offset + 7)
                .map(
                  (d) =>
                    `<td class="${d.past ? "prior" : d.qty ? "short" : d.depends ? "relies" : ""}"><b>${fmt(d.qty || d.close)}</b><small>${d.label}</small></td>`,
                )
                .join("")
        }</tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function spotForm(rows) {
  if (!rows.length) return "";
  return `<details class="fold" id="spot"><summary>Check a shelf against the estimate</summary><p>Enter a physical check for ${when(check.time)}. Check usage and receipts where the estimate differs from the observation.</p><form class="spotform" id="spotForm"><label>Ingredient<select class="field" id="spotItem">${rows.map((r) => opt(r.k, -1, items[r.k].name)).join("")}</select></label><label>Observed kg<input class="field" type="number" min="0" step="0.01" max="100000" required id="observed"></label><button class="button small">Compare count</button></form><div id="spotResult" aria-live="polite">${spotResult(rows)}</div></details>`;
}
function spotResult(rows) {
  return rows
    .map((r) => {
      const v = spotChecks[check.time + "-" + r.k];
      if (v === undefined) return "";
      const diff = round(v.obs - v.expected);
      return `<p><b>${items[r.k].name}</b> · ${kg(v.obs)} observed − ${kg(v.expected)} estimated = <b class="${stockRisk(diff)}">${sign(diff)} kg</b>. ${diff ? "Check the last receipt and the quantity used." : "Matches the estimate."}${r.stock !== v.expected ? " The estimate changed since this check. Compare again to update it." : ""}</p>`;
    })
    .join("");
}
function dailyFields() {
  const c = plan.changes[k];
  return `<details class="fold" id="rates"><summary>Adjust demand by day · ${items[k].name}</summary><p>Enter the base need in kg before any Friday dinner change. Zero means no service demand. A blank restores the opening rate of ${kg(daily(k))}.</p><form id="rateEdit"><div class="rategrid">${days.map((d, i) => `<label>${d.slice(0, 3)}<input class="field" min="0" max="999" type="number" step=".01" name="rate${i}" value="${c.demand[i] ?? ""}" placeholder="${fmt(daily(k))}"></label>`).join("")}</div><div class="actions"><button class="button small">Update week</button><button type="button" class="text-button" id="clearRates">Use opening rates</button></div></form></details>`;
}

const locked = () => k === 0 && !!dockRecord;
function deliveryView() {
  const c = plan.changes[k];
  return `<div class="two deliveries"><section class="plot">
 <div class="eyebrow">Receiving log / ${items[k].name}</div><h3>When can we use it?</h3>
 <div id="manifest"></div>
 ${c.extra || c.collected ? `<div class="quick">${c.extra ? `<button id="acceptPickup">Mark ${kg(c.extra)} pickup received</button>` : ""}${c.collected ? `<button id="unpostPickup">Return ${kg(c.collected)} pickup to draft</button>` : ""}</div>` : ""}
 <p class="fine">An order can support the plan at its expected time. Only a receipt adds stock at a replay checkpoint.</p>
 <div class="actions">${next("coverage", "Check coverage")}${next("simulate", "Test a pickup", true)}</div>
 </section>
 <aside class="side"><div class="eyebrow">First delivery / ${items[k].name}</div>
 <label class="f" for="stage">Delivery status</label><select class="field" id="stage" ${locked() ? "disabled" : ""}>${Object.entries(
   Kitchen.stateNames,
 )
   .map(([key, label]) =>
     opt(
       key,
       c.state,
       key === "partial"
         ? "Part received · rest tomorrow"
         : key === "received"
           ? "Received · close order"
           : label,
     ),
   )
   .join("")}</select>
 ${loadFields()}<p id="stageHint" class="fine"></p>
 <div id="impact" aria-live="polite"></div></aside></div>
 <div id="orderCard"></div>
 <div class="two extras">
 <section class="plot"><div class="eyebrow">Neighboring pizzeria / Friday · 4 PM</div><h3>Borrow a ${items[k].unit}?</h3><p>Try a confirmed ${kg(items[k].pack)} transfer of ${items[k].name.toLowerCase()} from the pizzeria down the street. You can use it now. Your supplier still owes the same amount.</p>
 <button class="button light small" id="transfer">${c.transfer ? "Undo transfer" : "Receive " + kg(items[k].pack) + " transfer"}</button>
 <p class="fine" id="transferImpact"></p></section>
 <section class="plot"><div class="eyebrow">From the opening count</div><h3>Match a delivery</h3>
 ${dockRecord ? `<p>DEMO-01 · ${dockRecord.status} · ${kg(dockRecord.kg)} received. The file has a due time only. We use Saturday 8 AM for this replay.</p><button class="text-button" id="unlink">Remove linked delivery</button>` : `<p>${count.auditId ? "Use the delivery CSV for " + count.auditId + "." : "Start with a full version 2 opening CSV from Before the First Order."} This updates the mozzarella order once.</p>`}
 <label class="f" for="dockFile">Delivery CSV · DEMO-01</label><input type="file" id="dockFile" accept=".csv,text/csv" ${count.auditId ? "" : "disabled"}>
 <div id="dockPreview" role="status"></div>
 ${count.auditId ? "" : '<button class="text-button" data-csv>Import opening count</button>'}
 </section></div>${SupplierHistory.render(k, plan, supplierWindow)}`;
}
function updateLog(f) {
  const c = plan.changes[k],
    o = Kitchen.order(k, plan),
    draft = structuredClone(plan);
  draft.changes[k].transfer = c.transfer ? 0 : items[k].pack;
  const alternative = run(k, count.values[k].stock, draft);
  $("transferImpact").textContent =
    "Friday shortfall · " +
    kg((c.transfer ? alternative : f).rows[0].gap) +
    " without transfer, " +
    kg((c.transfer ? f : alternative).rows[0].gap) +
    " with it." +
    (c.extra ? " The plan also has a proposed pickup." : "") +
    (c.collected ? " Includes " + kg(c.collected) + " collected locally." : "");
  $("manifest").innerHTML = Kitchen.schedule(k, plan)
    .map(
      (l) =>
        `<div class="loadrow"><div><b>${l.state === "held" ? "Awaiting a time" : when(l.t)}</b><small>${l.id} · ${l.balance ? "Remaining order" : l.state === "draft" ? "Proposed" : !l.q ? "Canceled" : Kitchen.stateNames[l.state]}</small></div><strong>${kg(l.q)}</strong></div>`,
    )
    .join("");
  $("impact").innerHTML = impact(f);
  $("stageHint").textContent = locked()
    ? "Linked delivery. Saturday 8 AM is an assumed time. Remove the link below to edit this shipment."
    : c.state === "held"
      ? "Excluded from the plan until you choose a status with a usable time."
      : c.state === "partial"
        ? "Enter the quantity received. The remaining amount is scheduled 24 hours later."
        : o.closed
          ? "The order closes at the quantity received. No remainder is assumed."
          : "The time is when stock should be usable. Enter 0 kg to cancel this load.";
  const delta = o.variance;
  const summary =
    delta === null
      ? c.kg === 0
        ? "Canceled"
        : c.state === "partial"
          ? kg(o.remaining) + " still open"
          : c.state === "held"
            ? "Verify timing"
            : "Pending"
      : delta < 0
        ? kg(-delta) + " short"
        : delta > 0
          ? kg(delta) + " over"
          : "In full";
  $("orderCard").innerHTML =
    `<div class="reviewOrder"><div><small>Original order</small><strong>${kg(o.expected)}</strong><small>${when(o.due)}</small></div><div><small>Supplier receipt · replay</small><strong>${kg(o.received)}</strong><small>${o.posted ? when(o.at) : "Awaiting receipt"}</small></div><div><small>Supplier balance</small><strong class="${delta ? "risk" : ""}">${summary}</strong><small>${delta === null ? "No final variance" : sign(delta) + " kg vs. ordered"}</small></div></div>`;
}
let pendingDock = null;
function setDockRecord(doc) {
  dockRecord = doc;
  undoPlan = null;
  const { at, kg, state } = sourcePlan().changes[0];
  Object.assign(plan.changes[0], { at, kg, state });
  if (doc) plan.changes[0].linked = true;
  else delete plan.changes[0].linked;
  k = 0;
  pendingDock = null;
  render();
  window.scrollTo(0, 0);
  toast(
    doc ? "DEMO-01 matched once. Opening stock is unchanged." : "Original mozzarella order restored.",
  );
}
$("work").addEventListener("change", async (e) => {
  const el = e.target,
    c = plan.changes[k];
  if (el.id === "stage") {
    undoPlan = null;
    c.state = el.value;
    const q = items[k].loads[0][1];
    if (c.state === "partial" && (!c.kg || c.kg >= q)) c.kg = q / 2;
    if (c.state === "received" && !c.kg) c.kg = q;
    render();
    $("stage").focus({ preventScroll: true });
  } else if (el.id === "dockFile") {
    pendingDock = null;
    const out = $("dockPreview"),
      n = ++fileJob,
      file = el.files[0];
    out.textContent = "";
    if (!file) return;
    try {
      if (file.size > 524288) throw Error("Choose a delivery CSV under 512 KB.");
      const data = await file.text();
      if (n !== fileJob || !out.isConnected) return;
      const doc = Dock.read(data, count);
      pendingDock = doc;
      out.innerHTML = `<p>${doc.status} · ${kg(doc.kg)} received against 8 kg ordered. Use the scheduled Saturday 8 AM as the replay time. This replaces the first mozzarella shipment.</p><button id="applyDock" class="button red small">Use this delivery</button>`;
    } catch (err) {
      out.textContent = err.message;
    }
  } else if (["asOf", "basisSelect", "policy", "horizon", "attention"].includes(el.id)) {
    if (el.id === "asOf") check.time = +el.value;
    if (el.id === "basisSelect") check.basis = el.value;
    if (el.id === "policy") check.scope = el.value;
    if (el.id === "horizon") check.horizon = +el.value;
    if (el.id === "attention") check.attention = el.checked;
    render();
    $(el.id).focus({ preventScroll: true });
  }
});
$("work").addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "rateEdit") {
    const data = new FormData(e.target);
    const overrides = {};
    days.forEach((d, i) => {
      const s = data.get("rate" + i);
      if (s !== "") overrides[i] = Number(s);
    });
    undoPlan = null;
    plan.changes[k].demand = overrides;
    scope = "week";
    render();
    toast("Daily plan updated. Opening rates preserved.");
  } else if (e.target.id === "spotForm") {
    const idx = +$("spotItem").value;
    spotChecks[check.time + "-" + idx] = {
      obs: +$("observed").value,
      expected: Coverage.inspect(idx, count, plan, check).stock,
    };
    $("spotResult").innerHTML = spotResult(Coverage.view(count, plan, check));
  }
});
$("work").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (b.id === "clearCoverage") {
    check = Coverage.defaults();
    render();
    $("asOf").focus({ preventScroll: true });
    toast("Opening view restored. Scenario unchanged.");
  }
  if (b.id === "acceptPickup" || b.id === "unpostPickup") {
    const c = plan.changes[k];
    undoPlan = null;
    const accept = b.id === "acceptPickup";
    const total = round(c.extra + c.collected);
    c.collected = accept ? total : 0;
    c.extra = accept ? 0 : total;
    render();
    $(accept ? "unpostPickup" : "acceptPickup").focus({ preventScroll: true });
    toast(
      accept
        ? "Pickup received at 4 PM. Supplier credit is unchanged."
        : "Pickup moved back to the draft.",
    );
  }
  if (b.id === "covCSV") download("Last-Slice-coverage.csv", csvText(Coverage.csv(count, plan, check)));
  if (b.id === "applyDock" && pendingDock) setDockRecord(pendingDock);
  if (b.id === "unlink") setDockRecord(null);
  if (b.id === "transfer") {
    undoPlan = null;
    const c = plan.changes[k];
    c.transfer = c.transfer ? 0 : items[k].pack;
    render();
    toast(
      c.transfer ? "Transfer received in the replay. Supplier credit unchanged." : "Transfer removed.",
    );
    $("transfer").focus({ preventScroll: true });
  }
  if (b.id === "clearRates") {
    undoPlan = null;
    plan.changes[k].demand = {};
    render();
    toast("Opening rates restored.");
  }
  if (d.stress !== undefined) {
    const choice = Stress.rows(k, count.values[k].stock, plan, daily(k))[+d.stress];
    if (choice.unavailable) return;
    undoPlan = structuredClone(plan);
    plan = choice.draft;
    scope = "week";
    render();
    window.scrollTo(0, 0);
    toast("Scenario applied. Review the week before acting.");
  }
  if (b.id === "undoDraft" && undoPlan) {
    plan = undoPlan;
    undoPlan = null;
    render();
    toast("Previous scenario restored.");
  }
  if (d.review !== undefined) {
    k = Number(d.review);
    navigate("delivery");
  }
});

let pinned = null,
  countHistory = [],
  supplierWindow = 7;
function changePanel() {
  const earlier = pinned || Review.snapshot(count, defaults()),
    latest = Review.snapshot(count, plan);
  return `<details class="fold" id="snapshots"><summary>What changed since the ${pinned ? "saved plan" : "original forecast"}?</summary>
 <p>Read earlier → current. Compare this week with ${pinned ? "your saved snapshot" : "the unedited opening plan"}. Save the current plan here before changing demand or supply. The snapshot stays in this tab until you replace it or start a new count.</p>
 <div class="compgrid">${latest
   .map((now, k) => {
     const prior = earlier[k];
     const changedTime = prior.firstOrder !== now.firstOrder;
     const showAt = (t) => (t === null ? "None" : when(t));
     return `<div><h3>${now.name}</h3>${line("Demand change", sign(round(now.need - prior.need)) + " kg")}${line("Supply change", sign(round(now.supply - prior.supply)) + " kg")}${changedTime ? `<small>First order · ${showAt(prior.firstOrder)} → ${showAt(now.firstOrder)}</small>` : ""}${line("Unmet", fmt(prior.unmet) + " → " + kg(now.unmet))}${prior.first !== now.first ? `<small>First gap · ${showAt(prior.first)} → ${showAt(now.first)}</small>` : line("First gap", showAt(now.first))}</div>`;
   })
   .join(
     "",
   )}</div><div class="actions"><button id="pinPlan" class="button small">${pinned ? "Replace snapshot" : "Save plan snapshot"}</button><button id="compareCSV" class="button light small">Download daily changes ↓</button>${pinned ? '<button class="text-button" id="unpin">Use original forecast</button>' : ""}</div></details>`;
}
function countTrace() {
  const t = check.time;
  return `<details class="fold" id="followup"><summary>Reconcile a full follow-up count</summary>
 <p>Enter all three physical weights at ${when(t)}. Expected stock starts with the opening count and includes confirmed receipts and estimated usage through this time. Each comparison keeps the figures available when you saved it.</p>
 <form id="followForm"><div class="spotform">${items.map((item, i) => `<label>${item.name} · kg<input id="follow${i}" required type="number" step=".01" min="0" max="100000" class="field"></label>`).join("")}<button class="button small">Save comparison</button></div></form>
 <div id="fullTrace" aria-live="polite">${countLog()}</div></details>`;
}
function countLog() {
  if (!countHistory.length) return "";
  const last = countHistory.at(-1);
  return `<p>${when(last.time)} · Comparison ${countHistory.length} · Observed minus estimated stock</p><div class="compgrid">${last.rows.map((r) => `<div><h3>${r.item}</h3>${line("Estimated", kg(r.expected))}${line("Observed", kg(r.observed))}${line("Difference", sign(r.difference) + " kg")}</div>`).join("")}</div>
 <p>${last.rows.some((r) => r.difference) ? "Check receipt timing and actual usage where the figures differ." : "All three observations agree with the estimate."} The opening count stays unchanged.</p><button id="traceCSV" class="button light small">Download count differences ↓</button>`;
}
$("work").addEventListener("submit", (e) => {
  if (e.target.id !== "followForm") return;
  const rows = Review.compareCount(
    count,
    plan,
    check.time,
    items.map((_, k) => +$("follow" + k).value),
  );
  countHistory.push({ time: check.time, rows });
  $("fullTrace").innerHTML = countLog();
  e.target.reset();
});
$("work").addEventListener("change", (e) => {
  if (e.target.id !== "supplierWindow") return;
  supplierWindow = +e.target.value;
  $("supplierHistory").outerHTML = SupplierHistory.render(k, plan, supplierWindow);
  $("supplierHistory").open = true;
  $("supplierWindow").focus({ preventScroll: true });
});
$("work").addEventListener("click", (e) => {
  const id = e.target.closest("button")?.id;
  if (id === "pinPlan" || id === "unpin") {
    pinned = id === "pinPlan" ? Review.snapshot(count, plan) : null;
    $("snapshots").outerHTML = changePanel();
    $("snapshots").open = true;
    toast(pinned ? "Plan saved for this session." : "Comparing with the original forecast.");
  }
  if (id === "compareCSV")
    download(
      "Last-Slice-plan-changes.csv",
      csvText(
        Review.compare(
          count,
          pinned || Review.snapshot(count, defaults()),
          Review.snapshot(count, plan),
        ),
      ),
    );
  if (id === "traceCSV") {
    const rows = [
      [
        "Opening_audit",
        "Check",
        "Check_time",
        "Ingredient",
        "Opening_kg",
        "Confirmed_kg",
        "Estimated_usage_kg",
        "Expected_kg",
        "Observed_kg",
        "Difference_kg",
      ],
    ];
    countHistory.forEach(({ time, rows: observations }, j) =>
      observations.forEach((r) =>
        rows.push([
          (count.auditId || "").replace(/^-/, "'-"),
          j + 1,
          when(time),
          r.item,
          r.start,
          r.posted,
          r.used,
          r.expected,
          r.observed,
          r.difference,
        ]),
      ),
    );
    download("Last-Slice-count-differences.csv", csvText(rows));
  }
  if (id === "supplierCSV")
    download("Last-Slice-supplier-history.csv", csvText(SupplierHistory.csv(k, plan, supplierWindow)));
});
