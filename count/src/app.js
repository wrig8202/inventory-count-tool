(() => {
  "use strict";
  const {
    stops,
    shipping,
    where,
    create,
    check,
    checked,
    done,
    complete,
    ready,
    next,
    row,
    save,
    health,
    exportCount,
    parseQty,
    formatTime,
    number,
    str,
    date,
    movement,
    setDock,
    csv,
  } = Audit;
  const $ = (id) => document.getElementById(id);
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const kg = (n) => (n === null ? "—" : str(n) + " kg"),
    sign = (n) => (n === null ? "—" : (n > 0 ? "+" : "") + kg(n));
  const yn = (test, yes = "disabled") => (test ? yes : "");
  const rule = (key, val) => `<div class="receipt-line"><span>${key}</span><b>${val}</b></div>`;
  const tool = (act, text, cls = "") =>
    `<button type="button" class="${cls}" data-act="${act}">${text}</button>`;
  const btn = (act, text, kind = "") => tool(act, text, "button " + kind);
  const panel = $("modal"),
    draftKey = "last_slice_opening_draft_v2",
    archiveKey = "last_slice_opening_archive_v2";
  let a = null,
    screen = "count",
    prefs = { mode: "Assisted", scope: [0, 1, 2] },
    timer,
    activeTab = "compare",
    beforeSample = null;
  const full = (s) => s.scope.length === 3,
    area = (s) => (full(s) ? "Full kitchen" : "Area check");
  const stamp = (s) => area(s) + " · " + s.mode + " · Logged " + s.date;
  function notify(text) {
    $("toast").textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => ($("toast").textContent = ""), 3900);
  }
  function persist() {
    // Recruiter walkthroughs must not replace a count in progress.
    if (beforeSample) return;
    try {
      if (a) localStorage.setItem(draftKey, JSON.stringify({ a, screen, activeTab }));
      else localStorage.removeItem(draftKey);
    } catch {
      $("saveNotice").hidden = false;
    }
  }
  try {
    const prev = JSON.parse(localStorage.getItem(draftKey));
    if (prev) {
      a = check(prev.a);
      if (["count", "brief", "desk"].includes(prev.screen)) screen = prev.screen;
      if (["compare", "dock", "health"].includes(prev.activeTab)) activeTab = prev.activeTab;
    }
  } catch {
    $("saveNotice").hidden = false;
  }
  function archives() {
    if (beforeSample) return [];
    try {
      const data = JSON.parse(localStorage.getItem(archiveKey) || "[]");
      return data.filter((r) => {
        try {
          return Boolean(check(r.audit) && Number.isFinite(Date.parse(r.saved)));
        } catch {
          return false;
        }
      });
    } catch {
      return [];
    }
  }
  function snapshot() {
    if (beforeSample) return;
    if (!complete(a)) return notify("Finish the selected stops before saving a snapshot.");
    const records = archives().filter((d) => d.audit.id !== a.id);
    records.unshift({ audit: a, saved: new Date().toISOString() });
    try {
      localStorage.setItem(archiveKey, JSON.stringify(records.slice(0, 12)));
      panel.close();
      notify("Saved in this browser. Your draft remains editable.");
    } catch {
      notify("Can’t save locally. Download a backup instead.");
    }
  }
  function dialog(title, body) {
    $("modalTitle").textContent = title;
    $("modalContent").innerHTML = body;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  function historyDialog() {
    const records = archives();
    dialog(
      "Saved counts",
      `<p>Each saved count keeps its original audit date. This browser holds up to 12 snapshots.</p>
 ${records.map((d, j) => `<div class="history"><div><b>${stamp(d.audit)}</b><small>Saved ${esc(new Date(d.saved).toLocaleString("en-US"))} · ${done(d.audit)} stops</small></div><button class="button light sm" data-restore="${j}">Open</button></div>`).join("") || '<p class="fine">No saved counts yet. Use Save snapshot at the end of a walk.</p>'}
 <div class="actions">${btn("restore", "Restore backup", "light")}</div>`,
    );
  }
  function openBackup(b) {
    if (a && !confirm("Replace the current draft? Download a backup first if you need to keep it."))
      return;
    a = check(b);
    activeTab = "compare";
    screen = complete(a) ? "brief" : "count";
    panel.close();
    openWork();
  }
  const route = () => location.hash.slice(1) || document.body.dataset.entry || document.body.dataset.home;
  function sampleOpening() {
    const a = create();
    const opening = new Date(2026, 11, 18, 8);
    a.date = date(opening);
    a.started = opening.toISOString();
    a.startTime = formatTime(opening);
    stops.forEach((s, i) => {
      save(a, i, String(s.seen), "containers", "");
      a.data[i].time = a.started;
    });
    return a;
  }
  if (window.openOutlook) window.sampleOpening = sampleOpening;
  function sampleBrief() {
    if (beforeSample) return;
    beforeSample = { a, screen, activeTab };
    a = sampleOpening();
    screen = "brief";
    activeTab = "compare";
  }
  function leaveSample() {
    if (!beforeSample) return;
    ({ a, screen, activeTab } = beforeSample);
    beforeSample = null;
  }
  function show() {
    // The paired planner overlays this screen. Keep any draft or sample edits behind it.
    if (window.isForecastRoute?.(location.hash)) return;
    const key = route();
    const network = key === "network" && $("networkApp");
    const weekly = key === "weekly" && $("weeklyApp");
    const suppliers = key === "suppliers" && $("suppliersApp");
    const receiving = key === "receiving" && $("bay");
    const accuracy = key === "accuracy" && $("accuracyApp");
    if (panel.open) panel.close();
    if (key === "sample") sampleBrief();
    else if (!accuracy && !receiving && !suppliers && !weekly && !network) leaveSample();
    let target = "start";
    if (network) target = "networkApp";
    else if (weekly) target = "weeklyApp";
    else if (suppliers) target = "suppliersApp";
    else if (receiving) target = "bay";
    else if (accuracy) target = "accuracyApp";
    else if ((key === "walk" || key === "sample") && a) target = "live";
    else if (key === "case" || key === "process") target = key;
    document.body.classList.toggle("count-live", target === "live");
    for (const id of ["case", "process", "start", "live", "accuracyApp", "bay", "suppliersApp", "weeklyApp", "networkApp"]) {
      if ($(id)) $(id).hidden = id !== target;
    }
    if (target === "start") welcome();
    if (target === "live") render();
    $("demoLink").innerHTML = target === "live" ? "Demo home ↗" : "Try the demo ↗";
    for (const el of document.querySelectorAll(".nav-links a")) {
      if (el.hash === "#" + target) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    }
    $("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function openWork() {
    persist();
    if (route() === "walk") show();
    else location.hash = "walk";
  }
  function inside(name, tab) {
    screen = name;
    if (tab) activeTab = tab;
    persist();
    render();
    $("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  // The previous walkthrough had no verifiable audit ID. Keep it read-only.
  function previousWalk() {
    try {
      const values = JSON.parse(localStorage.getItem("last_slice_guide_v1"))?.values;
      if (
        !Array.isArray(values) ||
        values.length !== stops.length ||
        !values.every((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 999))
      )
        return "";
      const lines = stops.flatMap((stop, i) =>
        values[i] === null
          ? []
          : [stop.name + " " + values[i] + " " + (values[i] === 1 ? stop.unit : stop.plural)],
      );
      return lines.length
        ? "Earlier walk · " + lines.join(", ") + ". Recheck these quantities to start a new count."
        : "";
    } catch {
      return "";
    }
  }
  function welcome() {
    const earlier = a ? "" : previousWalk();
    $("legacyGuide").textContent = earlier;
    $("legacyGuide").hidden = !earlier;
    const state = a || prefs;
    $("receiptBody").innerHTML = state.scope
      .map((i, j) => rule(stops[i].place, a && checked(a, i) ? "Checked" : "0" + (j + 1)))
      .join("");
    $("stamp").textContent = (area(state) + " / " + state.mode).toUpperCase();
    $("guideStart").innerHTML =
      (a
        ? "Resume " + (complete(a) ? "review" : "count")
        : full(state)
          ? "Start the opening count"
          : "Start area check") + ' <span aria-hidden="true">↗</span>';
    $("setupHint").textContent = a
      ? stamp(a) +
        " · " +
        done(a) +
        " of " +
        a.scope.length +
        " stops checked. Your draft is ready to resume."
      : full(state)
        ? "The standard walk shows the recorded quantity. A blind count hides it."
        : "Check the selected areas and review the differences. This walk won’t create an opening forecast.";
    $("newWelcome").hidden = !a;
    $("setup").hidden = !!a;
  }
  function settings() {
    dialog(
      "Choose your walk",
      `<form id="settings">
 <fieldset><legend>Count mode</legend>
 <label class="choice"><input type="radio" name="mode" value="Assisted" ${yn(prefs.mode === "Assisted", "checked")}><span><b>System-assisted</b><small>Compare what you see with the recorded balance.</small></span></label>
 <label class="choice"><input type="radio" name="mode" value="Blind" ${yn(prefs.mode === "Blind", "checked")}><span><b>Blind count</b><small>Count independently, without a system balance.</small></span></label></fieldset>
 <fieldset><legend>Stops to check</legend>${stops.map((s, i) => `<label class="choice"><input type="checkbox" name="where" value="${i}" ${yn(prefs.scope.includes(i), "checked")}><span>${s.place}</span></label>`).join("")}</fieldset>
 <p class="fine" id="scopeInfo" role="status"></p><div class="actions"><button class="button red" id="applySettings">Apply settings</button>${btn("all", "Select all", "light")}</div></form>`,
    );
    scopeHint();
  }
  function scopeHint() {
    const n = document.querySelectorAll("#settings input:checked[type=checkbox]").length;
    $("scopeInfo").textContent =
      n === 3
        ? "Full kitchen · Finish all three stops to unlock inventory health and export for dinner."
        : n
          ? "Area check · Review locations and save your observations. No whole-kitchen forecast."
          : "Select at least one stop.";
    $("applySettings").disabled = !n;
  }
  function tour(j) {
    const steps = [
      [
        "Choose your scope",
        "A full walk covers the whole kitchen. For a quick investigation, select one or two stops in Count settings. Choose Blind to count without seeing the recorded balance.",
      ],
      [
        "Check each shelf",
        "Enter a container count or weight. A zero means you inspected an empty location. A blank leaves it open. Save each observation and use the route to go back.",
      ],
      [
        "Review the differences",
        "Compare the record and the count at each location. Check the largest differences and read the notes. An area check only reports the stops you selected.",
      ],
      [
        "Hand off the shift",
        "A complete kitchen walk unlocks the opening CSV and the inventory outlook. Later dock activity stays separate. Keep a snapshot or download a backup if you need to return.",
      ],
    ];
    dialog(
      steps[j][0],
      `<p>${steps[j][1]}</p><p class="fine">${j + 1} of 4 · This tour leaves your draft unchanged.</p><div class="actions">${j > 0 ? btn("tour" + (j - 1), "Back", "light") : ""}${j === 3 ? btn("close", "Finish tour") : btn("tour" + (j + 1), "Continue")}</div>`,
    );
  }
  function controls() {
    if (beforeSample)
      return `<div class="tools foottools">${tool("tour", "Quick tour")}${tool("printblank", "Print blank sheet")}${tool("backup", "Download backup")}</div>`;
    return `<div class="tools foottools">${tool("tour", "Quick tour")}${tool("printblank", "Print blank sheet")}${tool("backup", "Download backup")}${tool("restore", "Restore backup")}${tool("history", "Saved counts")}${tool("restart", "Restart demo")}</div>`;
  }
  function routeList() {
    return `<aside class="route"><div class="eyebrow">Your route</div><ol>${a.scope.map((i, j) => `<li><button data-stop="${i}" ${yn(a.at === i, 'aria-current="step"')}><span>${j + 1}</span><div>${stops[i].place}<small>${a.pending[i] ? "Unsaved edit" : checked(a, i) ? (row(a, i).kg === 0 ? "Checked empty" : "Checked") : "Pending"}</small></div></button></li>`).join("")}</ol>
 <p class="fine">${done(a)} of ${a.scope.length} verified</p><progress aria-label="Verified stops" value="${done(a)}" max="${a.scope.length}"></progress>
 ${tool("desk", "Explore workspace", "link")}</aside>`;
  }
  function entry() {
    const i = a.at,
      s = stops[i],
      v = a.data[i],
      p = a.pending[i],
      unit = p?.unit || v?.unit || "containers",
      metric = unit === "kg",
      ok = checked(a, i),
      j = a.scope.indexOf(i),
      blind = a.mode === "Blind";
    const val = p ? p.raw : v ? str(v.qty) : "",
      note = p ? p.note : v?.note || "";
    const another = next(a, i) !== undefined;
    return `<div class="workhead"><div><div class="eyebrow">${stamp(a)}</div><h1>One stop at a time.<br><em>One clearer picture.</em></h1></div><span class="fine">${blind ? "No system quantities shown" : "Check the shelf before confirming a match."}</span></div>
 <div class="walk">${routeList()}<section class="panel">
 <div class="panelhead"><div><div class="eyebrow">Stop 0${j + 1} / ${where(i)}</div><h2>${s.name}</h2></div><span class="pill">${a.mode}</span></div>
 <div class="entrybody"><div class="count-grid">
 <div class="observation"><div class="eyebrow">What you see</div>
 <div class="shelf ${["casepack", "bagpack", "tubpack"][i]}" aria-hidden="true">${Array(s.seen).fill(`<i>${s.pack} kg</i>`).join("")}</div>
 <p><b>${s.seen} ${s.plural}</b> of ${s.name.toLowerCase()}, ${s.pack} kg each. Use this observation or try a different quantity.</p>
 <div class="book">${blind ? "Blind count<strong>Record what you see.</strong>" : `System balance<strong>${s.book} ${s.plural} · ${kg(s.book * s.pack)}</strong>`}</div>
 ${blind ? "" : tool("match", s.book ? "Use verified balance" : "Confirm empty shelf", "link")}
 </div>
 <form id="guideForm" novalidate>
 <div class="quantitytop"><label for="guideQty">Counted ${metric ? "weight" : s.plural}</label>
 <div class="switch"><button type="button" data-unit="containers" aria-pressed="${!metric}">${s.plural}</button><button type="button" data-unit="kg" aria-pressed="${metric}">kg</button></div></div>
 <input id="guideQty" type="number" autocomplete="off" aria-label="Counted ${metric ? "kilograms" : "containers"}" aria-describedby="guideConversion" step=".01" min="0" max="999" inputmode="decimal" placeholder="Enter quantity" value="${esc(val)}">
 <div class="adjust">${[-1, -0.25, 0.25, 1].map((n) => `<button type="button" data-step="${n}">${n > 0 ? "+" : "−"}${Math.abs(n) === 1 ? "1" : "¼"}</button>`).join("")}</div>
 <p id="guideConversion" class="fine"></p>
 <label class="fine note" for="note">Investigation note (optional)</label><input id="note" type="text" maxlength="160" placeholder="What should the next shift check?" value="${esc(note)}">
 <div class="save"><button class="button" type="submit">Save count</button>${tool("empty", "Found none", "link")}</div>
 </form></div>
 <div id="guideFeedback" class="feedback" role="status">${ok ? feedback(i) : p ? "Unsaved edit. Save this observation before you continue." : "Enter zero for an empty location. A blank leaves this stop unchecked."}</div>
 <div class="bottom"><div>${j ? tool("prev", "Previous stop", "link") : ""}<button class="link" type="button" data-act="undo" ${yn(!(v || p), "hidden")}>${p ? "Discard edit" : "Clear this stop"}</button></div>
 <button id="guideNext" class="button red" ${yn(!ok)}>${another ? "Next stop" : full(a) ? "See the opening brief" : "Review area check"}</button></div>
 </div></section></div>${controls()}`;
  }
  function feedback(i) {
    const v = row(a, i);
    return (
      "Saved · " +
      kg(v.kg) +
      ". " +
      (v.diff === null
        ? "Independent count recorded."
        : v.diff === 0
          ? "Matches the system."
          : kg(Math.abs(v.diff)) + (v.diff < 0 ? " less than the system." : " more than the system.")) +
      (v.over ? " Above this location’s storage limit." : "")
    );
  }
  function conversion() {
    const s = stops[a.at],
      el = $("guideQty"),
      v = parseQty(el.value),
      metric = el.getAttribute("aria-label") === "Counted kilograms";
    $("guideConversion").textContent =
      v === null
        ? `1 ${s.unit} = ${kg(s.pack)}`
        : metric
          ? `${kg(v)} ≈ ${str(v / s.pack)} ${s.plural}`
          : `${str(v)} × ${kg(s.pack)} = ${kg(s.pack * v)}`;
  }
  function draft() {
    const i = a.at,
      el = $("guideQty");
    a.pending[i] = {
      raw: el.value.slice(0, 60),
      unit: el.getAttribute("aria-label") === "Counted kilograms" ? "kg" : "containers",
      note: $("note").value,
    };
    persist();
    conversion();
    el.removeAttribute("aria-invalid");
    $("guideNext").disabled = true;
    $("guideFeedback").textContent = "Unsaved edit. Save this observation before you continue.";
    const undo = document.querySelector('[data-act="undo"]');
    undo.hidden = false;
    undo.textContent = "Discard edit";
    const active = document.querySelector("[data-stop][aria-current] small");
    if (active) active.textContent = "Unsaved edit";
    document.querySelector(".route progress").value = done(a);
    document.querySelector(".route .fine").textContent = done(a) + " of " + a.scope.length + " verified";
  }
  function commit() {
    const el = $("guideQty");
    try {
      save(
        a,
        a.at,
        el.value,
        el.getAttribute("aria-label") === "Counted kilograms" ? "kg" : "containers",
        $("note").value,
      );
      persist();
      render();
      $("guideNext").focus({ preventScroll: true });
    } catch (e) {
      el.setAttribute("aria-invalid", "true");
      $("guideFeedback").textContent = e.message;
      el.focus();
    }
  }
  function toggleUnit(unit) {
    const i = a.at,
      el = $("guideQty"),
      old = el.getAttribute("aria-label") === "Counted kilograms" ? "kg" : "containers";
    if (old === unit) return;
    const qty = parseQty(el.value),
      converted = qty === null ? null : old === "kg" ? qty / stops[i].pack : qty * stops[i].pack;
    if (
      el.value !== "" &&
      (qty === null || converted > 999 || Math.abs(converted - number(converted)) > 1e-8)
    ) {
      $("guideFeedback").textContent =
        "This conversion needs more precision or a larger entry. Keep the current unit or clear the field to switch.";
      return;
    }
    a.pending[i] = { raw: converted === null ? "" : str(converted), unit, note: $("note").value };
    persist();
    render();
    $("guideQty").focus();
  }

  const states = {
    MATCH: "Match",
    DISCREPANCY: "Quantity differs",
    MISSING: "Missing",
    ADDED: "Found off record",
    EMPTY: "Checked empty",
    PENDING: "Not counted",
    COUNTED: "Counted",
  };
  function dos(x) {
    if (x.dos === null) return "No demand";
    // Never round a shortage up to the very threshold that triggered the alert.
    const displayed = x.dos.toFixed(2);
    if (x.dos > 0 && +displayed === 0) return "Under 0.01 days";
    if ([1, 1.5, 3].includes(+displayed) && x.dos < +displayed)
      return "Under " + (+displayed === 1 ? "1 day" : +displayed + " days");
    return displayed + " days";
  }
  const observed = () => a.scope.map((i) => row(a, i));
  const resolved = () => observed().filter((x) => x.ok);

  function reviewAccuracy() {
    if (!window.openAccuracy || !a || a.mode !== "Assisted" || !ready(a)) return;
    const seen = new Set([a.id]);
    const previous = [];
    for (const { audit } of archives()) {
      if (seen.has(audit.id) || audit.date >= a.date || audit.mode !== "Assisted" || !ready(audit))
        continue;
      seen.add(audit.id);
      previous.push(exportCount(audit));
    }
    window.openAccuracy({
      current: exportCount(a),
      previous,
      sample: !!beforeSample,
      returnHash: location.hash,
    });
  }

  function accuracyLink() {
    // A deep link to #sample renders before the accuracy script runs.
    const connected = !!$("accuracyApp");
    const explanation = beforeSample
      ? "Compare this count with the previous three Fridays to see which differences keep coming back."
      : "Compare the shelf with the record and look for repeat differences in earlier saved counts.";
    return `<div class="receipt-rule"><h3>Behind the Counter</h3>
 <p class="fine">${connected ? explanation : "Download the count CSV above, then import it in case 03 to check inventory accuracy."}</p>
 ${connected ? btn("accuracy", "Review accuracy ↗", "light wide") : '<a class="button light wide" href="../accuracy/index.html">Review accuracy ↗</a>'}</div>`;
  }

  function summary() {
    const rs = resolved(),
      h = health(a),
      priority = h[0],
      can = ready(a),
      blind = a.mode === "Blind";
    const mismatch = rs.filter((x) => x.diff !== null && x.diff !== 0).length;
    const totalDifference = number(rs.reduce((n, x) => n + (x.diff ?? 0), 0));
    const absoluteDifference = number(rs.reduce((n, x) => n + Math.abs(x.diff ?? 0), 0));
    const insight = blind
      ? "This walk records observations only. No expected quantities or differences were inferred."
      : mismatch
        ? "Net difference " +
          sign(totalDifference) +
          " · " +
          kg(absoluteDifference) +
          " in absolute differences. Each row compares the count with the record."
        : "All checked locations match the recorded quantities.";
    const headline = !can
      ? "Area check complete."
      : priority.dos === null
        ? "Check the demand plan."
        : priority.gap
          ? `${priority.s.name} is <em>${kg(priority.gap)} short</em> for Friday.`
          : "Opening stock covers the day.";
    return `<div id="guideSummary">
 <div class="workhead"><div><div class="eyebrow">${stamp(a)}</div><h1>${headline}</h1></div>${beforeSample ? (can && window.openOutlook ? btn("outlook", "Open dinner forecast ↗", "red") : "") : btn("snapshot", "Save snapshot", "light")}</div>
 <div class="pair"><section class="panel pad"><div class="eyebrow">${can ? "Opening brief" : "Area review"}</div>
 <p class="insight">${insight}</p>
 <div class="metrics"><span><b>${done(a)} / ${a.scope.length}</b>verified stops</span>
 ${blind ? "<span><b>Blind</b>no comparison</span>" : `<span><b>${mismatch}</b> correction${mismatch === 1 ? "" : "s"} to review</span>`}
 ${can ? `<span><b>${h.filter((x) => x.dos !== null && x.dos < 1).length}</b>below one day</span>` : ""}</div>
 ${rs
   .map(
     (x) => `<div class="result"><div><h3>${x.s.name}</h3><small>${where(x.i)}</small>
 <span>${blind ? "Verified" : kg(x.sys) + " on file →"} <b>${kg(x.kg)}</b> counted</span>
 ${x.r.note ? `<p class="fine">${esc(x.r.note)}</p>` : ""}</div>
 <div><strong class="${x.diff ? "red" : ""}">${blind ? states[x.status] : x.diff === 0 ? "Match" : sign(x.diff)}</strong><br><button class="link" data-stop="${x.i}" aria-label="Edit ${x.s.name}">Edit</button></div></div>`,
   )
   .join("")}
 <div class="actions">${tool("desk", "Explore the full workspace", "button")}${tool("review", "Review CSV", "button light")}</div>

 </section>
 <aside class="side"><div class="eyebrow">${can ? "First planning check" : "Scope matters"}</div>
 ${
   can
     ? `<h2>${priority.dos === null ? "No demand planned" : priority.s.name}<br><em>${priority.dos === null ? "Check the plan." : dos(priority)}</em></h2>
 <p>${priority.dos === null ? "Every demand input is zero. Confirm the plan before forecasting." : `${kg(priority.kg)} counted against ${kg(priority.rate)} of daily demand. ${priority.gap ? "<b>" + kg(priority.gap) + " short</b> by close without another delivery." : "All ingredients cover today’s planned use."}`}</p>
 ${a.dock.step === 3 ? `<p>Saturday’s delivery · ${kg(movement(a).received)} of mozzarella received against 8 kg ordered. The Friday opening stays unchanged.</p>` : priority.dos !== null && priority.i === 0 ? "<p>The 8 kg delivery is due Saturday at 8 AM, after Friday’s last order.</p>" : ""}
 ${tool("health", "Review inventory health", "link")}
 <div class="receipt-rule"><h3>Before the Dinner Rush</h3><p class="fine">${window.openOutlook ? "Carry this count and demand into the forecast. A delivery update keeps your planning edits. A new count or demand change starts a fresh scenario." : "Download this verified opening count. Choose <b>Import count CSV</b> in <a href='../forecast/index.html#start'>case 02</a> to forecast the week with these quantities and demand rates."}</p>
 ${window.openOutlook && !beforeSample ? btn("outlook", "Open dinner forecast ↗", "red wide") : ""}
 <button class="button ${window.openOutlook ? "light" : "red"} wide" id="guideCSV" data-act="export">Download count CSV</button></div>
 ${blind ? "" : accuracyLink()}
 <div class="receipt-rule"><h3>At the Back Door</h3><p class="fine">Start a separate Saturday receiving simulation with this opening count. Delivery edits stay here.</p>
 ${$("bay") ? btn("receiving","Choose a delivery ↗","light wide") : '<a class="button light wide" href="../receiving/index.html">Import your count in case 04 ↗</a>'}</div>`
     : `<h2>${a.scope.length} of 3 stops<br><em>in scope.</em></h2><p>You can investigate these observations now. The other locations remain unknown, so this review can’t seed a kitchen forecast.</p><div class="actions">${btn("extend", "Finish the full kitchen ↗", "red")}</div>`
 }
 </aside></div></div>${controls()}`;
  }
  function compare() {
    const arr = observed(),
      rs = resolved(),
      blind = a.mode === "Blind",
      n = rs.length;
    const previous = archives().filter(
      (d) => d.audit.id !== a.id && d.audit.mode === "Assisted" && ready(d.audit),
    );
    return `<div class="headrow"><div><h2>${blind ? "Verified observations" : "System vs. actual"}</h2><p class="fine">${blind ? "Blind counts have no reference balance." : "Only verified locations enter the comparison. Raw differences stay visible at any tolerance."}</p></div>
 ${blind ? "" : `<label class="fine">Review tolerance · containers<select id="tol">${[0, 0.25, 0.5, 1].map((v) => `<option value="${v}" ${yn(v === a.tolerance, "selected")}>${v ? "±" + v : "Exact"}</option>`).join("")}</select></label>`}</div>
 <div id="recoBody" class="panel pad"><div class="metrics"><span><b>${n} / ${a.scope.length}</b>checked stops</span>
 ${blind ? "" : `<span><b>${n ? rs.filter((x) => x.within).length + " / " + n : "—"}</b>within tolerance</span><span><b>${rs.filter((x) => x.diff < 0).length} / ${rs.filter((x) => x.diff > 0).length}</b>short / excess</span>`}
 <span><b>${rs.filter((x) => x.over).length}</b>over capacity</span></div>
 ${arr
   .map((x) => {
     const rec = x.diff
       ? previous.filter(({ audit }) => Math.sign(row(audit, x.i).diff) === Math.sign(x.diff)).length
       : 0;
     return `<div class="compareRow"><div><strong>${x.s.name}</strong><small>${where(x.i)}</small></div>
 ${blind ? "" : `<div>${kg(x.sys)}<small>System</small></div>`}
 <div>${kg(x.kg)}<small>Counted</small></div>
 <div class="${x.diff ? "red" : ""}">${blind || !x.ok ? "" : sign(x.diff)}<small>${a.pending[x.i] ? "Unsaved edit" : states[x.status]}</small></div>
 <button class="link" data-stop="${x.i}" aria-label="${x.ok ? "Edit" : "Count"} ${x.s.name}">${x.ok ? "Edit" : "Count"}</button>
 <div class="rowNotes">${x.ok ? `${formatTime(x.r.time)} · Limit ${x.s.limit} ${x.s.plural}${x.over ? " · <b>Over limit</b>" : ""}${x.r.rev > 1 ? " · Revision " + x.r.rev : ""}${x.r.note ? " · " + esc(x.r.note) : ""}` : ""}
 ${rec ? `<br>Same direction of difference in ${rec} earlier saved full count${rec === 1 ? "" : "s"}.` : ""}</div></div>`;
   })
   .join("")}</div>`;
  }
  function healthView() {
    const h = health(a);
    return `<div class="headrow"><div><h2>Days of stock</h2><p class="fine">Opening count ÷ daily use. Edit demand here to change both coverage and the dinner forecast.</p></div>${tool("alert", "Preview shortage note", "button light sm")}</div>
 <div id="dosBody" class="health">${h
   .map(
     (
       x,
     ) => `<article class="panel pad"><div class="eyebrow">${x.risk}</div><h3>${x.s.name}</h3><div class="big ${x.dos !== null && x.dos < 1.5 ? "red" : ""}">${dos(x)}</div>
 ${rule("At opening", kg(x.kg))}${rule("Daily demand", kg(x.rate))}${rule("Today’s gap", kg(x.gap))}${x.i === 0 ? (a.dock.step === 3 ? rule("Received Sat", kg(movement(a).received)) : rule("Due Sat, 8 AM", "8 kg")) : ""}
 <p class="fine">${where(x.i)}<br>${x.diff === null ? "No system comparison" : sign(x.diff) + " vs. record"}</p>
 <button class="link" data-demand="${x.i}">Edit daily demand</button></article>`,
   )
   .join("")}</div>
 <p class="fine">Under 1 day is critical, under 1.5 days calls for expediting, and under 3 days is a watch item. A zero demand rate has no coverage ratio. These are fictional planning rules.</p>`;
  }
  function deliverySnapshot() {
    return csv([
      [
        "Audit_ID",
        "Reference",
        "Ingredient",
        "Status",
        "Due",
        "Expected_kg",
        "Received_kg",
        "Opening_kg",
      ],
      [
        a.id,
        "DEMO-01",
        "Mozzarella",
        shipping[a.dock.step],
        "Saturday 8 AM",
        8,
        movement(a).received,
        row(a, 0).kg,
      ],
    ]);
  }
  function dock() {
    const d = a.dock,
      m = movement(a);
    return `<div class="headrow"><div><h2>Delivery review</h2><p class="fine">Simulate Saturday’s delivery separately from Friday’s opening count. No consumption is applied in this receiving exercise.</p></div></div>
 <div class="pair"><section class="panel pad"><div class="eyebrow">Delivery DEMO-01 · Saturday, 8 AM</div><h2>Mozzarella</h2>
 <div class="track">${shipping.map((label, i) => `<div class="${d.step === i ? "current" : i < d.step ? "past" : ""}">${label}</div>`).join("")}</div>
 ${rule("Expected shipment", "4 cases · 8 kg")}${rule("In transit", kg(m.inbound))}${rule("At the door or unloading", kg(m.outside))}${rule("Confirmed receipt", kg(m.received))}
 ${d.step === 2 ? `<label class="fine">Cases actually received<input id="received" type="number" min=".01" max="999" step=".01" value="${esc(d.pending ?? d.qty)}"></label>` : ""}
 ${d.step === 3 ? `<p class="feedback">${m.received === 8 ? "Received as expected." : sign(m.received - 8) + " against the expected 8 kg. Check the delivery paperwork."}</p>` : ""}
 <div class="actions">${d.step < 3 ? btn("advance", ["Mark at the door", "Begin unloading", "Confirm receipt"][d.step]) : ""}${d.step ? btn("reverse", d.step === 3 ? "Undo receipt" : "Previous stage", "light") : ""}</div>
 </section><aside class="side"><div class="eyebrow">Opening + confirmed receipts</div><h2>${kg(m.stock)}</h2>
 <p>${kg(row(a, 0).kg)} counted + ${kg(m.received)} received. A truck waiting outside adds nothing to available stock.</p>
 <p class="fine">The opening export always contains ${kg(row(a, 0).kg)}. The forecast uses Saturday 8 AM as the simulated receipt time. The opening count stays separate.</p>
 ${tool("dockcsv", "Download delivery CSV", "link")}</aside></div>`;
  }
  function workspace() {
    const ok = ready(a);
    if (!ok) activeTab = "compare";
    return `<div class="workhead"><div><div class="eyebrow">${stamp(a)}</div><h1>Opening review</h1></div>${btn("return", complete(a) ? "Back to brief" : "Continue count", "light")}</div>
 <div class="tabs">${[
   ["compare", "Location review"],
   ["health", "Inventory health"],
   ["dock", "Delivery review"],
 ]
   .map(
     ([tab, title]) =>
       `<button data-tab="${tab}" aria-pressed="${activeTab === tab}" ${yn(tab !== "compare" && !ok)}>${title}</button>`,
   )
   .join("")}</div>
 ${!ok ? `<div class="feedback">${full(a) ? "Verify all three stops to unlock coverage, delivery review and the opening CSV." : "Area checks cover selected locations only. Expand the walk to unlock planning."} ${full(a) ? "" : tool("extend", "Finish the full kitchen", "link")}</div>` : ""}
 ${{ compare, health: healthView, dock }[activeTab]()}
 <div class="actions">${ok ? btn("export", "Download count CSV", "red") : ""}${btn("review", "Review CSV", "light")}${complete(a) && !beforeSample ? btn("snapshot", "Save snapshot", "light") : ""}${btn("print", "Print location review", "light")}</div>
 <p class="fine">Review files are for investigation only. ${beforeSample ? "" : "A saved snapshot stays in this browser. "}A backup is a portable copy of your work.</p>${controls()}`;
  }
  function render() {
    if (screen === "brief" && !complete(a)) screen = "count";
    const banner = beforeSample
      ? `<div class="tools feedback" id="sampleNotice"><span><b>Sample count</b> · Edits here are temporary.</span>${tool("leaveSample", beforeSample.a ? "Return to my draft" : "Try the count yourself", "link")}</div>`
      : "";
    $("live").innerHTML =
      banner + (screen === "count" ? entry() : screen === "brief" ? summary() : workspace());
    if (screen === "count") conversion();
  }
  function download(name, content, type = "text/csv;charset=utf-8") {
    const ref = document.createElement("a");
    ref.href = URL.createObjectURL(new Blob([content], { type }));
    ref.download = name;
    document.body.append(ref);
    ref.click();
    ref.remove();
    setTimeout(() => URL.revokeObjectURL(ref.href), 5000);
  }
  function reviewPaper(blank) {
    const blind = a.mode === "Blind";
    const first = health(a)[0];
    const decision = !ready(a)
      ? "Only a complete kitchen count can start the forecast."
      : first.dos === null
        ? "Check the demand plan. All three daily rates are zero."
        : first.gap
          ? `First priority · Secure ${kg(first.gap)} of ${first.s.name.toLowerCase()} for Friday. The kitchen counted ${kg(first.kg)} against ${kg(first.rate)} planned for the day.`
          : "The opening stock covers Friday’s demand. Check the rest of the week in the forecast.";
    $("paper").innerHTML =
      `<div class="eyebrow">Last Slice Pizzeria · ${beforeSample ? "Sample count · " : ""}${stamp(a)}</div><h2>${blank ? "Opening worksheet" : "Location review"}</h2><p>Audit ${a.id} · Started ${a.startTime}</p>
 ${blank ? "" : `<p><b>${done(a)} of ${a.scope.length} stops verified.</b> ${decision}</p>`}
 ${observed()
   .map(
     (x) => `<section><h3>${where(x.i)} · ${x.s.name}</h3>
 <p>1 ${x.s.unit} = ${kg(x.s.pack)} ${blind ? "" : " · Expected " + kg(x.sys)}</p>
 <p>${blank ? "Observed __________________ kg &nbsp; Checked empty □" : x.ok ? "Counted " + kg(x.kg) + (blind ? "" : " · Difference " + sign(x.diff)) + " · " + formatTime(x.r.time) : "Not verified"}</p><p>Note ${blank ? "________________________________________________" : x.ok ? esc(x.r.note || "—") : "—"}</p></section>`,
   )
   .join("")}
 <p>Opening quantities only. Later receipts are reviewed separately.</p>`;
  }
  let worksheetRequested = false;
  function printPage(blank) {
    worksheetRequested = blank;
    try {
      reviewPaper(blank);
      window.print();
    } finally {
      worksheetRequested = false;
    }
  }
  window.addEventListener("beforeprint", () => {
    if (a && !$("live").hidden) reviewPaper(worksheetRequested);
    else $("paper").replaceChildren();
  });
  function shortageNote() {
    const rows = health(a).filter((x) => x.dos !== null && x.dos < 1.5);
    const text = [
      "Friday opening · Count logged " + a.date + " · " + a.id,
      "Review before service",
      ...rows.map(
        (x) =>
          x.s.name +
          " — " +
          kg(x.kg) +
          " counted at " +
          where(x.i) +
          ", " +
          kg(x.rate) +
          "/day. " +
          dos(x) +
          " of stock. " +
          (x.gap ? "Find " + kg(x.gap) + " for today." : "Verify the next arrival."),
      ),
    ].join("\n");
    dialog(
      "Shortage note",
      rows.length
        ? `<p>Critical and expedite items only. Review the note before sharing. Nothing is sent automatically.</p><textarea rows="8" readonly>${esc(text)}</textarea><div class="actions">${btn("saveNote", "Download note")}</div>`
        : "<p>No active ingredient is below 1.5 days of stock.</p>",
    );
  }

  function goStop(i) {
    if (a.scope.includes(i)) {
      a.at = i;
      inside("count");
    }
  }
  function nextPending() {
    return a.scope.find((i) => !checked(a, i)) ?? a.scope[0];
  }
  function run(action) {
    if (action === "leaveSample") {
      leaveSample();
      if (!a) {
        a = create(prefs.mode, prefs.scope);
        screen = "count";
      }
      return openWork();
    }
    if (action.startsWith("tour")) return tour(Number(action.slice(4)) || 0);
    if (action === "close") return panel.close();
    if (action === "all") {
      document.querySelectorAll("#settings input[type=checkbox]").forEach((el) => (el.checked = true));
      scopeHint();
      return;
    }
    if (action === "restore") {
      $("restoreFile").value = "";
      $("restoreFile").click();
      return;
    }
    if (action === "history") return historyDialog();
    if (!a) return;
    const i = a.at;
    switch (action) {
      case "restart":
        if (
          confirm(
            "Start a new count? This replaces the current draft. Saved snapshots stay in this browser.",
          )
        ) {
          a = null;
          screen = "count";
          activeTab = "compare";
          prefs = { mode: "Assisted", scope: [0, 1, 2] };
          persist();
          location.hash = "start";
          show();
        }
        break;
      case "snapshot":
        if (complete(a))
          dialog(
            "Save a snapshot?",
            `<p>Save this ${area(a).toLowerCase()} from ${a.date} in this browser? Saving again updates the same snapshot. Download a backup for a portable copy.</p><div class="actions">${btn("confirmSave", "Save in browser")}${btn("close", "Cancel", "light")}</div>`,
          );
        break;
      case "confirmSave":
        snapshot();
        break;
      case "backup":
        download(a.id + "-backup.json", JSON.stringify(a, null, 2), "application/json");
        break;
      case "printblank":
        printPage(true);
        break;
      case "print":
        printPage(false);
        break;
      case "prev":
        goStop(a.scope[a.scope.indexOf(i) - 1]);
        break;
      case "extend":
        a.scope = [0, 1, 2];
        goStop(nextPending());
        break;
      case "desk":
        inside("desk", "compare");
        break;
      case "health":
        inside("desk", "health");
        break;
      case "return":
        if (complete(a)) inside("brief");
        else goStop(nextPending());
        break;
      case "alert":
        shortageNote();
        break;
      case "saveNote":
        download("Last-Slice-shortage-note.txt", panel.querySelector("textarea").value, "text/plain");
        break;
      case "review":
        download(a.id + "-review.csv", exportCount(a, false));
        break;
      case "outlook":
        if (ready(a) && window.openOutlook)
          window.openOutlook(exportCount(a), a.dock.step > 0 ? deliverySnapshot() : undefined);
        break;
      case "receiving":
        if(ready(a)&&window.openReceiving) window.openReceiving(exportCount(a),location.hash);
        break;
      case "accuracy":
        reviewAccuracy();
        break;
      case "export":
        if (ready(a)) {
          download("Last Slice_KITCHEN_count_" + a.date + ".csv", exportCount(a));
          notify(
            a.mode === "Assisted"
              ? "Opening count downloaded. Import it in case 02, 03 or 04."
              : "Opening count downloaded. Import it in case 02 or 04.",
          );
        }
        break;
      case "undo":
        if (a.pending[i]) a.pending[i] = null;
        else if (confirm("Clear this saved observation and mark the stop as pending?")) a.data[i] = null;
        persist();
        render();
        break;
      case "empty":
      case "match":
        $("guideQty").value =
          action === "empty"
            ? "0"
            : str(
                stops[i].book *
                  ($("guideQty").getAttribute("aria-label") === "Counted kilograms" ? stops[i].pack : 1),
              );
        draft();
        commit();
        break;
      case "advance": {
        const q = a.dock.step === 2 ? parseQty($("received").value) : a.dock.qty;
        if (q === null || q === 0) return notify("Enter actual cases received, above 0 and up to 999.");
        if (
          a.dock.step === 2 &&
          !confirm(
            "Record " +
              q +
              " cases as received in the delivery exercise? Opening stock stays unchanged.",
          )
        )
          return;
        if (setDock(a, a.dock.step + 1, q)) {
          persist();
          render();
        }
        break;
      }
      case "reverse":
        if (setDock(a, a.dock.step === 3 ? 0 : a.dock.step - 1)) {
          persist();
          render();
        }
        break;
      case "dockcsv":
        download(a.id + "-delivery.csv", deliverySnapshot());
        break;
      case "defaultRate":
        a.demand[+$("rateForm").dataset.item] = stops[+$("rateForm").dataset.item].demand;
        panel.close();
        persist();
        render();
        break;
    }
  }
  $("guideStart").onclick = () => {
    if (!a) {
      a = create(prefs.mode, prefs.scope);
      screen = "count";
    }
    openWork();
  };
  $("setup").onclick = settings;
  $("close").onclick = () => panel.close();
  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (form.closest("#accuracyApp,#bay,#suppliersApp,#weeklyApp,#networkApp")) return;
    e.preventDefault();
    if (form.id === "guideForm") return commit();
    if (form.id === "settings") {
      const fields = new FormData(form),
        scope = fields.getAll("where").map(Number);
      if (!scope.length) return;
      prefs = { mode: fields.get("mode"), scope };
      panel.close();
      welcome();
      $("guideStart").focus();
      return;
    }
    if (form.id === "rateForm") {
      const val = parseQty($("rate").value);
      if (val === null) {
        $("rateError").textContent = "Use 0 to 999 kg with up to two decimals.";
        return;
      }
      a.demand[+form.dataset.item] = val;
      panel.close();
      persist();
      render();
    }
  });
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.id === "received" && a?.dock.step === 2) {
      a.dock.pending = el.value.slice(0, 60);
      persist();
    }
    if (el.id === "guideQty" || el.id === "note") draft();
    if (el.closest("#settings")) scopeHint();
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "tol") {
      a.tolerance = +e.target.value;
      persist();
      render();
      $("tol").focus({ preventScroll: true });
    }
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("#accuracyApp,#bay,#suppliersApp,#weeklyApp,#networkApp")) return;
    if (e.target.closest("[data-sample-brief]")) {
      e.preventDefault();
      location.hash = "sample";
      return;
    }
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.act) return run(d.act);
    if (d.restore !== undefined) {
      const r = archives()[+d.restore];
      if (r) openBackup(r.audit);
      return;
    }
    if (!a) return;
    if (d.demand !== undefined) {
      const i = +d.demand;
      dialog(
        stops[i].name,
        `<form id="rateForm" data-item="${i}" novalidate><label for="rate">Daily demand in kg</label><input type="number" id="rate" step=".01" min="0" max="999" value="${a.demand[i]}">
  <p class="fine">This change follows the opening CSV into the forecast. Zero means no planned use.</p><div class="red fine" id="rateError" role="alert"></div>
  <div class="actions"><button class="button red">Save demand</button>${btn("defaultRate", "Restore " + kg(stops[i].demand), "light")}</div></form>`,
      );
      return;
    }
    if (d.tab) {
      activeTab = d.tab;
      persist();
      render();
      document.querySelector('[data-tab="' + activeTab + '"]').focus({ preventScroll: true });
      return;
    }
    if (d.stop !== undefined) return goStop(+d.stop);
    if (d.unit) return toggleUnit(d.unit);
    if (d.step) {
      const el = $("guideQty");
      el.value = str(Math.min(999, Math.max(0, (parseQty(el.value) ?? 0) + Number(d.step))));
      draft();
      return;
    }
    if (b.id === "guideNext" && checked(a, a.at)) {
      if (complete(a)) inside("brief");
      else goStop(next(a, a.at));
    }
  });
  $("restoreFile").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 50000) throw Error();
      const restored = check(JSON.parse(await file.text()));
      panel.close();
      openBackup(restored);
    } catch {
      dialog(
        "Couldn’t restore this count",
        '<p>Choose a Last Slice v2 audit backup in JSON format. Your current draft is unchanged.</p><div class="actions">' +
          btn("restore", "Try again") +
          "</div>",
      );
    }
  };
  function updateSavings() {
    const b = Number($("before").value),
      z = Number($("after").value),
      result = $("savings");
    if (!Number.isFinite(b + z) || Math.min(b, z) < 1 || Math.max(b, z) > 1440) {
      result.textContent = "Enter 1 to 1,440 minutes.";
      return;
    }
    const d = number(b - z);
    result.innerHTML =
      d < 0
        ? str(-d) + " min longer per count"
        : str(d) +
          " min saved<small>" +
          Math.round((d / b) * 100) +
          "% less time per count · " +
          str(d * 4) +
          " hours/year</small>";
  }
  for (const id of ["before", "after"]) $(id).oninput = updateSavings;
  updateSavings();
  document.querySelector(".skip").onclick = (e) => {
    e.preventDefault();
    $("main").focus();
  };
  window.addEventListener("hashchange", show);
  show();
})();
