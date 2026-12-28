(() => {
  "use strict";
  const { items, days, fmt, clock, when, round, defaults, sample, project, readCount } = Kitchen;
  const exampleCSV = "BUILTIN_SAMPLE_CSV";
  const $ = (id) => document.getElementById(id);
  const kg = (n) => (n > 0 && n < 0.005 ? "<0.01" : fmt(n)) + " kg";
  const pickup = (n) => Math.ceil((n - 1e-7) * 100) / 100;
  const sign = (n) => (n > 0 ? "+" + fmt(n) : fmt(n));
  const soonest = (forecasts) =>
    forecasts.map((f, i) => ({ i, t: f.first ?? Infinity })).sort((a, b) => a.t - b.t);
  const titles = {
    brief: "Morning brief",
    coverage: "Kitchen coverage",
    outlook: "Inventory outlook",
    delivery: "Deliveries",
    simulate: "What if?",
    action: "Action center",
  };
  const resetPlan = () => {
    plan = sourcePlan();
    undoPlan = null;
    check = Coverage.defaults();
    reference = "opening";
  };
  let undoPlan = null,
    count = sample(),
    plan = defaults(),
    k = 0,
    view = "start",
    scope = "day",
    reference = "opening",
    pending,
    job = 0,
    timer;
  // The count defines the baseline in every scenario. An explicit zero means no demand.
  const daily = (i, source = count) => source.values[i].demand ?? items[i].demand;
  const demandSource = (i, source = count) => (source.values[i].demand === undefined ? "Sample" : "CSV");
  const run = (i, start, scenario, omitSupplier = false) =>
    project(i, start, scenario, omitSupplier, daily(i));
  const results = () => items.map((_, i) => run(i, count.values[i].stock, plan));
  const next = (route, label, light = false) =>
    `<a class="button${light ? " light" : ""}" href="#${route}">${label} <span aria-hidden="true">↗</span></a>`;
  const risk = (f, daily = false) => {
    if (daily ? f.rows[0].need === 0 : f.rows.every((row) => row.need === 0))
      return '<span class="safe">No demand</span>';
    const amt = daily ? f.rows[0].gap : f.total;
    return amt ? `<span class="risk">${kg(amt)} short</span>` : '<span class="safe">Covered</span>';
  };
  const basis = (source = count) =>
    [source.type, source.date, source.auditId].filter(Boolean).join(" · ");
  const demandNote = (source) => {
    const n = source.values.filter((v) => v.demand !== undefined).length;
    if (!n) return "The sample schedule supplies daily demand.";
    if (n === items.length) return "Daily demand comes from your opening count.";
    return "The sample schedule fills in any blank daily demand values.";
  };
  function toast(msg) {
    $("status").textContent = msg;
    clearTimeout(timer);
    timer = setTimeout(() => ($("status").textContent = ""), 3800);
  }
  // In the paired edition both screens stay in the same local document.
  // An embedded blob cannot reliably navigate to a fragment in every browser.
  const embedded = location.protocol === "blob:";
  let innerRoute = "";
  if (embedded)
    document.addEventListener("click", (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link || e.defaultPrevented) return;
      e.preventDefault();
      navigate(link.getAttribute("href").slice(1));
    });
  function navigate(route) {
    if (embedded) {
      innerRoute = route;
      renderRoute();
      return;
    }
    if (location.hash === "#" + route) renderRoute();
    else location.hash = route;
  }
  function renderRoute() {
    // Dismiss stale feedback when opening another screen, especially on phones.
    clearTimeout(timer);
    $("status").textContent = "";
    const previous = view;
    const target = embedded ? innerRoute : location.hash.slice(1);
    if (target === "main" && !$("work").hidden) {
      $("main").focus();
      return;
    }
    view =
      Object.hasOwn(titles, target) || ["case", "start", "process"].includes(target)
        ? target
        : document.body.dataset.home;
    if (view === "outlook" && previous !== view)
      reference = count.values[k].system === null ? "opening" : "system";
    if (view === "simulate" && previous !== view) reference = "opening";
    const workspace = Object.hasOwn(titles, view);
    if (dialog.open) dialog.close();
    for (const section of ["start", "case", "process", "work"])
      $(section).hidden = section !== (workspace ? "work" : view);
    $("tryLink").innerHTML = workspace ? "Demo home ↗" : "Try the demo ↗";
    document.title =
      (titles[view] ? titles[view] + " · " : "") + "Before the Dinner Rush — Olivia N. Wright";
    for (const a of document.querySelectorAll(".nav-links a,.subnav a")) {
      if (a.getAttribute("href") === "#" + view) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    if (workspace) render();
    if (view === "start") {
      $("begin").innerHTML =
        (count.date || count.type !== sample().type || changed()
          ? "Resume forecast"
          : "Start the forecast") + ' <span aria-hidden="true">↗</span>';
      $("startSource").innerHTML =
        count.type !== sample().type
          ? "Current session · " +
            basis() +
            ". The ticket shows the original example.<br>Resume to use your quantities or choose another file."
          : 'Use the sample count or bring your CSV from <a href="../count/index.html#start" target="_blank" rel="noopener">Before the First Order ↗</a>.<br>About 2 minutes · Fictional data · Runs in your browser';
    }
    $("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  const edited = () => JSON.stringify(plan) !== JSON.stringify(sourcePlan());
  const changed = edited;
  // The connected version observes plan edits and full screen changes alike.
  let reportScenario = () => {};
  function render() {
    reportScenario();
    $("workspaceTime").textContent =
      view === "coverage" ? "Last Slice Pizzeria / Shift replay" : "Last Slice Pizzeria / Friday · 8 AM";
    $("pageTitle").textContent = titles[view];
    $("activeSource").textContent = basis() + (dockRecord ? " · DEMO-01 linked" : "");
    $("useSample").hidden = count.type === "Sample count";
    $("reset").disabled = !changed() && JSON.stringify(check) === JSON.stringify(Coverage.defaults());
    const select = ["outlook", "delivery", "simulate"].includes(view);
    $("picks").innerHTML = select
      ? items
          .map((it, i) => `<button data-pick="${i}" aria-pressed="${k === i}">${it.name}</button>`)
          .join("")
      : `<span class="fine">${edited() ? "Edited scenario" : dockRecord ? "Delivery linked" : "Original schedule"} · ${view === "coverage" ? "Checkpoint replay" : "Friday through Thursday"}</span>`;
    const f = results();
    $("content").innerHTML = { brief, coverage, outlook, delivery: deliveryView, simulate, action }[
      view
    ](f);
    if (["simulate", "outlook", "delivery"].includes(view)) draw(f[k]);
  }
  function brief(fs) {
    const top = soonest(fs)[0],
      first = fs[top.i],
      it = items[top.i],
      r = first.rows[0];
    const today = r.gap > 0,
      idle = fs.every((f) => f.rows.every((r) => r.need === 0));
    const pickups = plan.changes.flatMap((c, i) =>
      c.extra ? [kg(c.extra) + " of " + items[i].name.toLowerCase()] : [],
    );
    const heading = today
      ? `${it.name} runs out at <em>${clock(first.first)}.</em>`
      : first.total
        ? `Friday is covered. <em>Check ${days[Math.floor(first.first / 24)]}.</em>`
        : idle
          ? "No demand this week."
          : "The week looks <em>covered.</em>";
    const detail = today
      ? `With ${kg(r.open)} at opening and ${kg(r.need)} of Friday demand, the plan leaves ${kg(r.gap)} of orders uncovered. ${r.lunchMiss ? "Lunch needs an earlier delivery." : first.recovery ? `The next supply arrives ${when(first.recovery).replace(" AM", "&nbsp;AM").replace(" PM", "&nbsp;PM")}.` : "No further load is scheduled."}`
      : first.total
        ? `The first projected gap is ${it.name.toLowerCase()} at ${when(first.first)}. Confirm the load before service.`
        : idle
          ? "The week has no planned demand. Review the daily rates before relying on this outlook."
          : "All three ingredients cover expected demand. Test a busier dinner or a delayed shipment.";
    return `<div class="briefgrid"><section class="feature"><div class="eyebrow">${today ? "First gap / Today" : first.total ? "Next risk" : "Service outlook"}</div>
  <h2>${heading}</h2><p>${detail}</p><div class="actions"><button class="button red" data-open="${top.i}">See the forecast ↗</button>${next("action", "View actions", true)}</div></section>
  <aside class="ticket"><div class="ticket-top">${it.name} / Friday</div>
  ${line("Opening count", kg(r.open))}${line("Planned arrivals", kg(r.received))}${line("Expected orders", kg(r.need))}<div class="receipt-rule receipt-total"><span>Unmet demand</span><strong class="${r.gap ? "" : "ok"}">${kg(r.gap)}</strong></div></aside></div>
  ${pickups.length ? `<p class="linknote"><b>Proposed for Friday at 4 PM</b> · ${pickups.join(", ")}. <button class="text-button" data-review="${plan.changes.findIndex((c) => c.extra > 0)}">Review pickup ↗</button></p>` : ""}
  ${dockRecord ? `<p class="linknote"><b>DEMO-01 · ${dockRecord.status}</b> · ${kg(dockRecord.kg)} received against 8 kg. Replay time is Saturday 8 AM, the due time. <button data-review="0" class="text-button">Review delivery ↗</button></p>` : ""}
  ${count.warning ? `<p class="warning">${count.warning}</p>` : ""}
  <div class="listhead"><h3>Friday’s opening count</h3><span class="fine"><a href="#coverage">Compare kitchen coverage ↗</a></span></div>
  <div class="summary">${fs.map((f, i) => `<button class="sumrow" data-open="${i}"><span><b>${items[i].name}</b><small>${count.values[i].system === null ? "System unknown" : kg(count.values[i].system) + " on file"}</small></span><span>${kg(f.rows[0].open)}<small>Counted</small></span><span>${kg(f.rows[0].need)}<small>Needed today</small></span><span>${risk(f, true)}<small>Friday service</small></span><span aria-hidden="true">↗</span></button>`).join("")}</div>
  <p class="fine">${count.schemaVersion === 2 ? "Full opening · " + count.mode + " · 3 of 3 stops verified." : "The counted quantities start the model."} ${plan.changes.some((c) => Object.keys(c.demand).length) ? "Daily edits override the opening rates." : demandNote(count)} The schedule is fictional. ${count.date ? "The count date identifies the source file. This replay always starts Friday at 8 AM." : ""}</p>`;
  }
  function line(label, value) {
    return `<div class="receipt-line"><span>${label}</span><b>${value}</b></div>`;
  }
  function chartPanel() {
    return `<section class="plot"><div class="plothead"><h3>${items[k].name} <i>· kg</i></h3><div class="toggle"><button data-scope="day">Friday</button><button data-scope="week">7 days</button></div></div>
  <div id="legend"></div><div id="graph"></div><div id="reading" aria-live="polite"></div><div class="compare"><label for="reference">Compare with</label><select id="reference">
  <option value="opening">Original forecast</option>
  <option value="system" ${count.values[k].system === null ? "disabled" : ""}>System stock${count.values[k].system === null ? " unavailable" : ""}</option>
  <option value="none">No unconfirmed supplier loads</option></select></div><div id="comparison"></div></section>`;
  }
  function weekly(f) {
    return `<div class="listhead"><h3>Seven days of service</h3><span class="fine">Planned arrivals include proposed pickups.</span></div>
 <div class="ledger"><table><caption class="sr-only">${items[k].name}, in kilograms</caption><thead><tr>${["Day", "Open", "In", "Need", "Close", "Unmet", "First gap"].map((t) => "<th>" + t + "</th>").join("")}</tr></thead>
 <tbody>${f.rows.map((r) => `<tr><th>${days[r.d].slice(0, 3)}</th><td>${fmt(r.open)}</td><td>${fmt(r.received)}</td><td>${fmt(r.need)}</td><td>${fmt(r.close)}</td><td class="${r.gap ? "risk" : ""}">${fmt(r.gap)}</td><td>${r.first === null ? "—" : clock(r.first)}</td></tr>`).join("")}</tbody></table></div>
 <p class="fine">All amounts in kg. The model records missed orders separately so they stay visible after the next truck arrives.</p>`;
  }
  function outlook(fs) {
    return `<div class="two">${chartPanel()}<aside class="side"><div class="eyebrow">Forecast details</div><div id="facts"></div>
  <div class="actions">${next("simulate", "Test a change")}${next("delivery", "Review deliveries", true)}</div></aside></div>${weekly(fs[k])}${dailyFields()}`;
  }
  function loadFields() {
    const c = plan.changes[k],
      start = items[k].loads[0][0],
      o = Kitchen.order(k, plan);
    const fixed = locked() || (view === "simulate" && o.posted);
    const hours = Array.from({ length: 158 }, (_, j) => j + 8).filter(
      (h) => h === c.at || (h % 24 >= 8 && h % 24 <= 21),
    );
    return `<label class="f" for="arrive">${o.posted ? "Receipt time" : "Expected usable time"}</label>
    <select class="field" id="arrive" ${fixed || c.state === "held" ? "disabled" : ""}>${hours.map((h) => opt(h, c.at, when(h) + (h === start ? " · original" : ""))).join("")}</select>
    <label class="f" for="quantity">${o.posted ? "Received" : "Load size"} · kg</label><input class="field" id="quantity" type="number" min="${o.posted ? 0.01 : 0}" max="${c.state === "partial" ? o.expected - 0.01 : 1998}" step="0.01" value="${c.kg}" ${fixed ? "disabled" : ""}>
    ${fixed || o.posted || c.state === "held" ? '<p class="fine">This load follows the delivery record.</p>' : '<div class="quick"><button data-test="late">Delay 6 hours</button><button data-test="half">Half original load</button><button data-test="original">Restore load</button></div>'}`;
  }
  function impact(f) {
    return `<div class="impact">${f.total ? `<b>${kg(f.total)} short this week</b><br>First gap · ${when(f.first)}` : "<b>All seven days covered</b><br>No unmet demand in this plan."}</div>`;
  }
  function simulate() {
    const c = plan.changes[k];
    return `<div class="two sim">${chartPanel()}
 <aside class="side"><div class="eyebrow">Change the plan</div>
 <label class="f" for="rush">Friday dinner · all ingredients <output id="rushVal"></output></label>
 <input id="rush" type="range" min="-50" max="100" step="5" value="${plan.rush}">
 <div class="quick"><button data-test="busy">+30% rush</button><button data-test="normal">Normal dinner</button></div>
 <div class="receipt-rule"><b>${items[k].name}</b></div>${loadFields()}
 <label class="f" for="extra">${c.collected ? "Extra pickup" : "Friday pickup"} at 4 PM · kg</label>
 <input class="field" type="number" id="extra" step=".01" min="0" max="${round(1500 - c.collected)}" value="${c.extra}">
 <button class="button red small" id="cover"></button><div id="help" class="fine"></div>
 </aside><div class="simtext"><div id="verdict" aria-live="polite"></div><div class="actions">${next("action", "Review shift plan")}${next("outlook", "Daily breakdown", true)}${undoPlan ? '<button id="undoDraft" class="text-button">Undo scenario</button>' : ""}</div></div></div><div id="stress"></div>`;
  }
  function action(fs) {
    return `<section class="feature decision"><div><div class="eyebrow">Shift handoff / ${basis()}</div><h2>${fs.every((f) => f.rows.every((r) => !r.need)) ? "Check demand." : fs.some((f) => f.rows[0].gap) ? "Act before service." : fs.some((f) => f.total) ? "Tonight is covered." : "Ready for service."}</h2>
 <p>${dockRecord ? "DEMO-01 uses the scheduled Saturday 8 AM as its replay time. " : ""}${plan.rush ? "Friday dinner demand " + sign(plan.rush) + "%. " : ""}Ingredients at risk this week · ${fs.filter((f) => f.total).length} of 3. Confirm proposed pickups and supplier changes with the team.</p></div>
 <div class="actions"><button class="button" id="download">Download plan CSV ↓</button><button class="button light" id="print">Print shift plan</button></div></section>
 ${count.warning ? `<p class="warning">${count.warning}</p>` : ""}
 <div class="listhead"><h3>In order of urgency</h3><span class="fine">Planning only · No orders are placed.</span></div>
 ${soonest(fs)
   .map(({ i }) => {
     const f = fs[i],
       item = items[i],
       all = tasks(f, i);
     return `<article class="todo"><div><div class="eyebrow">${f.first === null ? (f.rows.every((row) => !row.need) ? "No demand" : "Covered") : when(f.first)}</div><h3>${item.name}</h3><small>${kg(f.rows[0].open)} counted · ${kg(f.total)} unmet this week</small><small>Base demand · ${kg(daily(i))} (${demandSource(i)})${Object.keys(plan.changes[i].demand).length ? " · Daily edits applied" : ""}</small></div>
   <ul>${all.map((x) => `<li>${x}</li>`).join("")}</ul>
   <button class="button light small" data-adjust="${i}">Adjust plan ↗</button></article>`;
   })
   .join("")}
 <p class="fine">Confirm proposed pickups in Deliveries before counting them as received. All data is illustrative.</p>${changePanel()}`;
  }
  function tasks(f, i) {
    const a = [],
      c = plan.changes[i],
      r = f.rows[0],
      original = items[i].loads[0];
    if (r.lunchMiss)
      a.push(
        `Source ${kg(pickup(r.lunchMiss))} before ${clock(r.first)} for lunch. A 4 PM pickup is too late.`,
      );
    if (c.collected) a.push(`Local pickup · ${kg(c.collected)} received Friday at 4 PM.`);
    if (c.extra) a.push(`Confirm the ${kg(c.extra)} local pickup for Friday at 4 PM.`);
    if (f.dinnerGap)
      a.push(`Arrange ${kg(pickup(f.dinnerGap))} ${c.extra ? "more " : ""}for Friday dinner by 4 PM.`);
    for (const x of f.rows.slice(1))
      if (x.gap) a.push(`Secure ${kg(pickup(x.gap))} before ${when(x.first)}.`);
    const o = Kitchen.order(i, plan);
    if (c.transfer)
      a.push(`Neighboring pizzeria · ${kg(c.transfer)} received Friday at 4 PM. No supplier credit.`);
    if (o.posted) {
      if (!o.closed) a.push(`Confirm ${kg(o.remaining)} remaining by ${when(c.at + 24)}.`);
      else if (o.variance)
        a.push(`Review the ${sign(o.variance)} kg supplier variance on ${when(c.at)}.`);
      else a.push(`Receipt confirmed in full at ${when(c.at)}.`);
    } else if (c.state === "held") a.push("Verify the usable time. The first load is excluded.");
    else if (!c.kg) a.push("Confirm the cancellation of the first shipment.");
    else if (c.at !== original[0] || c.kg !== original[1])
      a.push(`Confirm the revised delivery of ${kg(c.kg)} for ${when(c.at)}.`);
    else a.push(`Verify the ${kg(c.kg)} delivery due ${when(c.at)}.`);
    const plain = run(i, count.values[i].stock, plan, true);
    const depends = plain.rows.find((row, j) => row.gap > f.rows[j].gap + 1e-7);
    if (depends) a.push(`Confirm supply before ${when(depends.first)} to protect service.`);
    return a;
  }

  function draw(f) {
    const load = plan.changes[k];
    const late = document.querySelector('[data-test="late"]');
    if (late) late.disabled = !load.kg || load.at + 6 > 165;
    if (view === "delivery") {
      updateLog(f);
      return;
    }
    if (!$("graph")) return;
    const countRow = count.values[k],
      c = plan.changes[k];
    if (reference === "system" && countRow.system === null) reference = "opening";

    let ref;
    if (reference === "none") {
      // Keep transfers, drafts and posted receipts. Omit pending supplier loads.
      ref = run(k, countRow.stock, plan, true);
    } else
      ref = reference === "opening" ? run(k, countRow.stock, defaults()) : run(k, countRow.system, plan);
    const label = {
      opening: "Original forecast",
      system: "System stock",
      none: "No unconfirmed supplier loads",
    }[reference];
    const day = scope === "day",
      r = f.rows[0],
      gap = day ? r.gap : f.total,
      old = day ? ref.rows[0].gap : ref.total;
    $("reference").value = reference;
    document
      .querySelectorAll("[data-scope]")
      .forEach((b) => b.setAttribute("aria-pressed", scope === b.dataset.scope));
    $("legend").innerHTML = `<span>Projected stock</span><span>${label}</span><span>Unmet demand</span>`;
    drawChart(f, ref, day);
    $("comparison").innerHTML =
      `<b>Unmet ${day ? "today" : "this week"}</b> · ${kg(gap)} in this plan vs. ${kg(old)} ${reference === "opening" ? "originally" : reference === "system" ? "using system stock" : "without unconfirmed shipments"}.`;
    if (view === "outlook") {
      const first = f.loads.find((l) => l.q > 0),
        short = gap > 0;
      $("facts").innerHTML =
        `<h3>${short ? `<em>${kg(gap)} short</em>` : (day ? r.need === 0 : f.rows.every((row) => !row.need)) ? "No demand" : "Demand covered"}</h3>
   ${line("Counted", kg(r.open))}${line("System", countRow.system === null ? "Unknown" : kg(countRow.system))}
   ${line("Base daily need · " + demandSource(k), kg(daily(k)))}
   ${line(day ? "Friday demand" : "Week demand", kg(day ? r.need : f.rows.reduce((a, b) => a + b.need, 0)))}
   ${line("First gap", short ? when(f.first) : "None")}
   ${line("Supply after gap", short ? (f.recovery === null ? "Beyond week" : when(f.recovery)) : "—")}
   ${line("Next arrival", first ? when(first.t) : "None")}
   <p class="fine">Lunch runs 11 AM–2 PM and dinner runs 5–9 PM. Demand is even within each service. Times are estimates.</p>`;
    } else {
      $("stress").innerHTML = Stress.render(k, count.values[k].stock, plan, daily(k));
      $("rushVal").textContent = sign(plan.rush) + "%";
      const enough = pickup(c.extra + f.dinnerGap);
      $("cover").disabled = !f.dinnerGap;
      $("cover").textContent = f.dinnerGap ? `Plan a ${kg(enough)} pickup` : "Dinner covered";
      $("help").textContent = r.lunchMiss
        ? `Lunch is ${kg(r.lunchMiss)} short. Arrange earlier supply.`
        : c.collected
          ? kg(c.collected) + " already received. A new draft adds to that quantity."
          : "Confirm a pickup in Deliveries to include it in the replay.";
      $("verdict").innerHTML =
        `<h3>${r.gap ? `Friday falls short by <em>${kg(r.gap)}.</em>` : "Friday’s orders are covered."}</h3><p>${r.gap ? `First gap at ${clock(r.first)}. ` : ""}${f.total > r.gap ? `Another ${kg(round(f.total - r.gap))} is at risk later in the week. Review the shift plan for timing.` : "The rest of the week is covered at the planned delivery times."}</p>`;
    }
  }
  function drawChart(f, ref, day) {
    const g = $("graph"),
      w = Math.max(210, g.clientWidth),
      h = w < 420 ? 218 : 248;
    const from = 8,
      to = day ? 21 : 165;
    const values = (q) => q.points.filter((p) => p.t <= to);
    const pts = values(f),
      alt = values(ref),
      gaps = f.gaps.filter((p) => p.from < to);
    const max = Math.max(1, ...pts.concat(alt).map((p) => p.kg));
    const base = 10 ** Math.floor(Math.log10(max / 4)),
      step = Math.ceil(max / (base * 4)) * base;
    const x0 = max >= 1000 ? 52 : 34,
      x1 = w - 14,
      low = h - 35,
      hi = 26;
    const x = (t) => x0 + ((t - from) / (to - from)) * (x1 - x0),
      y = (n) => low - ((low - hi) * n) / (4 * step);
    const xy = (p) => x(p.t).toFixed(2) + "," + y(p.kg).toFixed(2);
    const path = (ps) => "M" + ps.map(xy).join("L");
    const grid = Array.from(
      { length: 5 },
      (_, i) =>
        `<line x1="${x0}" y1="${y(i * step)}" x2="${x1}" y2="${y(i * step)}" stroke="#d8ddce" stroke-dasharray="3 3"/><text x="${x0 - 8}" y="${y(i * step) + 4}" text-anchor="end">${fmt(i * step)}</text>`,
    ).join("");
    const ticks = day
      ? w < 390
        ? [8, 12, 17, 21]
        : [8, 11, 14, 17, 19, 21]
      : [8, 32, 56, 80, 104, 128, 152];
    const tick = (t) => (day ? clock(t).replace(":00", "") : days[Math.floor(t / 24)].slice(0, 3));
    const bottom = ticks
      .map(
        (t, j) =>
          `<text x="${x(t)}" y="${low + 22}" text-anchor="${!j ? "start" : j === ticks.length - 1 && day ? "end" : "middle"}">${tick(t)}</text>`,
      )
      .join("");
    const areas = gaps
      .map(
        (a) =>
          `<rect x="${x(a.from)}" y="${hi}" width="${Math.max(1, x(a.to) - x(a.from))}" height="${low - hi}" fill="url(#gaplines)" opacity="0.65"/><path d="M${x(a.from)},${low}H${x(a.to)}" stroke="#b63e2b" stroke-width="4"/><circle cx="${x(a.from)}" cy="${low}" r="4" fill="#b63e2b"/>`,
      )
      .join("");
    const marker =
      day && gaps.length
        ? `<text x="${Math.max(x0 + 32, Math.min(x1 - 32, x(gaps[0].from)))}" y="14" fill="#b63e2b" font-weight="bold" text-anchor="middle">${clock(gaps[0].from)}</text>`
        : "";
    const same =
      pts.length === alt.length &&
      pts.every((p, i) => Math.abs(p.kg - alt[i].kg) < 1e-7 && p.t === alt[i].t);
    if (same) $("legend").children[1].textContent += " · identical";
    const blurb = day
      ? `${kg(f.rows[0].open)} counted · ${kg(f.rows[0].afterLunch)} at 2 PM · ${kg(f.rows[0].close)} at close`
      : `${kg(f.rows[6].close)} at Thursday close · ${kg(f.total)} unmet across seven days`;
    g.innerHTML = `<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${items[k].name} projected stock. ${blurb}. ${gaps.length ? "First shortage " + when(f.first) : "Demand covered."}">
 <defs><pattern id="gaplines" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(35)"><rect width="6" height="6" fill="#f9eee7"/><rect width="1.5" height="6" fill="#e9b8ac"/></pattern></defs>
 <path d="${path(pts)}L${x1} ${low}H${x0}Z" fill="#e8eddf"/>${grid}
 <path d="${path(alt)}" fill="none" stroke="#9a774c" stroke-width="2" stroke-dasharray="5 4" />
 <path d="${path(pts)}" fill="none" stroke="#263d32" stroke-width="2.6" stroke-linejoin="round"/>
 ${areas}${bottom}${marker}
 ${f.loads
   .filter((l) => l.q && l.t <= to)
   .map(
     (l) =>
       `<circle cx="${x(l.t)}" cy="${y(pts.filter((p) => p.t === l.t).at(-1).kg)}" r="4" fill="#fffef9" stroke="#263d32" stroke-width="2"/>`,
   )
   .join("")}
 <line id="cursor" y1="${hi}" y2="${low}" stroke="#556354" stroke-dasharray="2 3" opacity="0"/>
 </svg>`;
    const out = $("reading");
    out.textContent = blurb;
    g.tabIndex = 0;
    g.setAttribute("role", "slider");
    g.setAttribute("aria-label", "Explore forecast time, use arrow keys");
    g.setAttribute("aria-valuemin", from);
    g.setAttribute("aria-valuemax", to);
    function read(ps, t) {
      let i = ps.length - 1;
      while (i > 0 && ps[i].t > t) i--;
      const a = ps[i],
        b = ps[i + 1];
      return b ? a.kg + ((t - a.t) * (b.kg - a.kg)) / (b.t - a.t) : a.kg;
    }
    let selected = from;
    function track(t, visible = true) {
      selected = Math.min(to, Math.max(from, t));
      const line = $("cursor");
      line.setAttribute("opacity", visible ? 1 : 0);
      for (const a of ["x1", "x2"]) line.setAttribute(a, x(selected));
      const msg = `${when(selected)} · ${kg(read(pts, selected))} projected · ${kg(read(alt, selected))} comparison`;
      out.textContent = visible ? msg : blurb;
      g.setAttribute("aria-valuenow", selected);
      g.setAttribute("aria-valuetext", msg);
    }
    track(from, false);
    g.onpointermove = g.onpointerdown = (e) =>
      track(
        from +
          Math.round(((e.clientX - g.getBoundingClientRect().left - x0) / (x1 - x0)) * (to - from) * 4) /
            4,
      );
    g.onpointerleave = g.onblur = () => track(selected, false);
    g.onkeydown = (e) => {
      const t = {
        Home: from,
        End: to,
        ArrowLeft: selected - 1,
        ArrowDown: selected - 1,
        ArrowRight: selected + 1,
        ArrowUp: selected + 1,
      }[e.key];
      if (typeof t === "number") {
        e.preventDefault();
        track(t);
      }
    };
  }
  function refresh() {
    reportScenario();
    $("reset").disabled = !changed() && JSON.stringify(check) === JSON.stringify(Coverage.defaults());
    if (view === "delivery" || view === "simulate" || view === "outlook") draw(results()[k]);
  }
  function demoForecast() {
    const rush = +$("teaser").value;
    $("teaserVal").textContent = sign(rush) + "%";
    $("teaserResult").innerHTML =
      kg(2 + (4 * rush) / 100) + "<small>Minimum 4 PM pickup to cover Friday dinner.</small>";
  }
  $("teaser").oninput = demoForecast;
  demoForecast();
  /* REVIEW */
  function resetData(data, deliveryRaw) {
    pinned = null;
    countHistory = [];
    supplierWindow = 7;
    dockRecord = deliveryRaw ? Dock.read(deliveryRaw, data) : null;
    spotChecks = {};
    pendingDock = null;
    fileJob++;
    count = data;
    resetPlan();
    scope = "day";
    k = soonest(results())[0].i;
    navigate("brief");
  }
  $("reset").onclick = () => {
    resetPlan();
    render();
    toast("Scenario reset. Imported records kept.");
  };
  $("useSample").onclick = () => {
    resetData(sample());
    toast("Sample quantities restored.");
  };
  $("work").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset,
      ch = plan.changes[k];
    if (d.pick !== undefined) {
      k = +d.pick;
      render();
      $("picks")
        .querySelector('[data-pick="' + k + '"]')
        .focus({ preventScroll: true });
    } else if (d.open !== undefined || d.adjust !== undefined) {
      k = Number(d.open ?? d.adjust);
      scope = view === "action" || results()[k].first >= 24 ? "week" : "day";
      navigate(d.open !== undefined ? "outlook" : "simulate");
    } else if (d.scope) {
      scope = d.scope;
      refresh();
    } else if (d.test) {
      const [t, q] = items[k].loads[0];
      switch (d.test) {
        case "busy":
          plan.rush = 30;
          break;
        case "normal":
          plan.rush = 0;
          break;
        case "original":
          ch.at = t;
          ch.kg = q;
          break;
        case "late":
          if (!ch.kg || ch.at + 6 > 165) {
            toast("Choose an active delivery at least six hours before Thursday close.");
            return;
          }
          ch.at += 6;
          if (!$("arrive").querySelector('[value="' + ch.at + '"]')) {
            const next = [...$("arrive").options].find((opt) => +opt.value > ch.at);
            $("arrive").add(new Option(when(ch.at), String(ch.at)), next ?? null);
          }
          break;
        case "half":
          ch.kg = q / 2;
          break;
      }
      if (["half", "late", "original"].includes(d.test)) scope = "week";
      else scope = "day";
      if ($("rush")) $("rush").value = plan.rush;
      $("arrive").value = ch.at;
      $("quantity").value = ch.kg;
      refresh();
    } else if (b.id === "cover") {
      ch.extra = pickup(ch.extra + results()[k].dinnerGap);
      $("extra").value = ch.extra;
      scope = "day";
      refresh();
      toast("Proposed 4 PM pickup updated. No order placed.");
    } else if (b.id === "download") exportPlan();
    else if (b.id === "print") window.print();
  });
  $("work").addEventListener("input", (e) => {
    const el = e.target,
      c = plan.changes[k];
    switch (el.id) {
      case "reference":
        reference = el.value;
        break;
      case "arrive":
        c.at = +el.value;
        scope = "week";
        break;
      case "rush":
        plan.rush = +el.value;
        break;
      case "quantity":
      case "extra":
        if (!el.value || !el.validity.valid) {
          el.setAttribute("aria-invalid", "true");
          toast("Forecast unchanged. Use " + el.min + "–" + el.max + " kg with up to two decimals.");
          return;
        }
        if (el.hasAttribute("aria-invalid")) $("status").textContent = "";
        el.removeAttribute("aria-invalid");
        c[el.id === "quantity" ? "kg" : "extra"] = +el.value;
        scope = el.id === "quantity" ? "week" : "day";
        break;
      default:
        return;
    }
    refresh();
  });
  $("work").addEventListener("focusout", (e) => {
    const el = e.target;
    if (el.matches("#extra,#quantity") && (!el.value || !el.validity.valid)) {
      el.value = plan.changes[k][el.id === "extra" ? "extra" : "kg"];
      el.removeAttribute("aria-invalid");
      toast("Previous value kept. Use " + el.min + "–" + el.max + " kg with up to two decimals.");
    }
  });
  function download(name, txt) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" }));
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  function dayTasks(f, i, r) {
    if (!r.d)
      return tasks(f, i)
        .filter((s) => !s.startsWith("Secure "))
        .join(" ");
    const notes = [];
    if (r.gap) notes.push(`Secure ${kg(pickup(r.gap))} before ${when(r.first)}.`);
    for (const l of f.loads.filter((l) => l.q && Math.floor(l.t / 24) === r.d))
      notes.push(`${l.posted ? "Received" : "Confirm"} ${l.id} · ${kg(l.q)} ${when(l.t)}.`);
    return notes.join(" ");
  }
  function exportPlan() {
    const rows = [
      [
        "Source",
        "Count_date",
        "Ingredient",
        "Day",
        "Opening_kg",
        "Projected_in_kg",
        "Demand_kg",
        "Closing_kg",
        "Unmet_kg",
        "First_gap",
        "Planned_arrivals",
        "Friday_dinner_change_pct",
        "Action",
        "Audit_ID",
        "Audit_Scope",
        "Count_Mode",
        "Daily_Demand_kg",
        "Demand_source",
        "Source_warning",
        "Daily_base_kg",
        "Daily_override",
        "Opening_system_kg",
        "Original_order_kg_on_due_day",
        "First_order_status",
        "First_receipt_kg_on_day",
        "Final_variance_kg_on_day",
        "Transfer_kg",
        "Pickup_draft_kg",
        "Pickup_received_kg",
        "Delivery_source",
        "Confirmed_in_kg",
        "Pending_in_kg",
      ],
    ];
    const fs = results();
    for (const { i } of soonest(fs)) {
      const f = fs[i];
      for (const r of f.rows)
        rows.push([
          count.type,
          count.date,
          items[i].name,
          days[r.d],
          ...[r.open, r.received, r.need, r.close, r.gap],
          r.first === null ? "" : clock(r.first),
          f.loads
            .filter((l) => l.q && Math.floor(l.t / 24) === r.d)
            .map((l) => l.id + " " + clock(l.t) + " " + kg(l.q))
            .join(" / "),
          plan.rush,
          dayTasks(f, i, r),
          count.auditId ? count.auditId.replace(/^-/, "'-") : "",
          count.schemaVersion === 2 ? "FULL" : "",
          count.mode ?? "",
          daily(i),
          demandSource(i),
          count.warning ?? "",
          Kitchen.dayRate(i, plan, r.d, daily(i)),
          Object.hasOwn(plan.changes[i].demand, r.d),
          count.values[i].system ?? "",
          Math.floor(Kitchen.order(i, plan).due / 24) === r.d ? Kitchen.order(i, plan).expected : 0,
          plan.changes[i].kg ? Kitchen.stateNames[plan.changes[i].state] : "Canceled",
          Math.floor(plan.changes[i].at / 24) === r.d ? Kitchen.order(i, plan).received : 0,
          Math.floor(plan.changes[i].at / 24) === r.d ? (Kitchen.order(i, plan).variance ?? "") : "",
          r.d === 0 ? plan.changes[i].transfer : 0,
          r.d === 0 ? plan.changes[i].extra : 0,
          r.d === 0 ? plan.changes[i].collected : 0,
          i === 0 && dockRecord ? "DEMO-01 linked, time assumed" : "Scenario",
          ...[true, false].map((posted) =>
            round(
              f.loads
                .filter((l) => l.posted === posted && Math.floor(l.t / 24) === r.d)
                .reduce((sum, l) => sum + l.q, 0),
            ),
          ),
        ]);
    }
    download("Last-Slice-shift-plan.csv", csvText(rows));
  }
  const dialog = $("importDialog");
  function clearFile() {
    pending = null;
    $("apply").disabled = true;
    $("preview").innerHTML = "";
    $("importError").textContent = "";
    job++;
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-csv]")) {
      clearFile();
      $("file").value = "";
      dialog.showModal();
      $("file").focus();
    }
  });
  $("sampleFile").onclick = () => download("Last-Slice-opening-count.csv", exampleCSV);
  $("cancel").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    clearFile();
    $("file").value = "";
  });
  async function load(file) {
    clearFile();
    const n = job;
    if (!file) return;
    try {
      if (file.size > 524288) throw Error("Choose a single Last Slice count under 512 KB.");
      const s = await file.text();
      if (n !== job) return;
      const data = readCount(s);
      pending = data;
      $("preview").innerHTML =
        `<div class="eyebrow">${data.schemaVersion === 2 ? "Full opening · " + data.mode + " · 3/3 stops" : data.warning ? "Legacy totals" : "Opening count · Legacy CSV"}</div>
        <div class="fine">${[data.date, data.auditId].filter(Boolean).join(" · ")}</div>
        ${data.warning ? `<p class="warning">${data.warning}</p>` : ""}
        <table class="previewTable"><thead><tr><th>Ingredient</th><th>Counted</th><th>Daily demand</th></tr></thead>
        <tbody>${data.values.map((v, i) => `<tr><th>${items[i].name}</th><td>${kg(v.stock)}</td><td>${kg(daily(i, data))} <small>${demandSource(i, data)}</small></td></tr>`).join("")}</tbody></table>`;
      $("apply").disabled = false;
    } catch (e) {
      if (n === job) $("importError").textContent = e.message;
    }
  }
  $("file").onchange = (e) => load(e.target.files[0]);
  for (const type of ["dragover", "dragleave", "drop"]) {
    $("drop").addEventListener(type, (e) => {
      e.preventDefault();
      $("drop").classList.toggle("over", type === "dragover");
      if (type === "drop") {
        $("file").value = "";
        if (e.dataTransfer.files.length !== 1) {
          clearFile();
          $("importError").textContent = "Drop one opening count at a time.";
          return;
        }
        load(e.dataTransfer.files[0]);
      }
    });
  }
  $("apply").onclick = () => {
    if (!pending) return;
    const data = pending;
    dialog.close();
    resetData(data);
    toast(
      data.warning
        ? "Totals imported. Check receipt history."
        : "Opening count imported for all three ingredients.",
    );
  };
  window.addEventListener("hashchange", renderRoute);
  let resize;
  window.addEventListener("resize", () => {
    clearTimeout(resize);
    resize = setTimeout(() => {
      if (view === "simulate" || view === "outlook") refresh();
    }, 90);
  });
  document.querySelector(".skip").onclick = (e) => {
    e.preventDefault();
    $("main").focus();
  };
  renderRoute();
  /* PAIR_IMPORT */
})();
