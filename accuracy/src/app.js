/* A guided case and an independent report share the same calculation engine. */
(() => {
  "use strict";
  const M = AccuracyModel,
    root = document.getElementById("accuracyApp");
  const $ = (id) => root.querySelector("#ac" + id);
  const find = (act) => root.querySelector('[data-ac="' + act + '"]');
  const standalone = document.body.dataset.standalone === "accuracy";
  const html = (x) =>
    String(x)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const day = (date, form = "short") =>
    new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      ...(form === "full"
        ? { weekday: "short", year: "numeric" }
        : form === "weekday"
          ? { weekday: "short" }
          : {}),
    });
  const num = (x) => x.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const sign = (x) => (x < 0 ? "−" : x > 0 ? "+" : "") + num(Math.abs(x));
  const pct = (n) =>
    n === null
      ? "—"
      : n > 0 && n < 0.05
        ? "&lt;0.1%"
        : n < 100 && n >= 99.95
          ? "&gt;99.9%"
          : n.toFixed(1) + "%";
  const plural = (n, s) => n + " " + s + (n === 1 ? "" : "s");
  const sample = M.resolve(M.prepare([M.exampleCSV()]));
  const trace = M.trace(sample);
  const last = sample.days.at(-1);
  const sourceTitle = {
    example: "Fictional case",
    guided: "Case 01 sample with fictional history",
    csv: "Imported CSVs",
    count: "Case 01 count history",
  };
  let dataset = sample,
    source = "example",
    ix = sample.days.length - 1,
    stop = -1,
    staged = null,
    from = "",
    pending = false,
    initialized = false,
    loadId = 0;
  const guided = () => source === "example" || source === "guided";
  const go = (el) => {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "start" });
  };
  const download = (name, data, type = "text/csv") => {
    const href = URL.createObjectURL(new Blob([data], { type: type + ";charset=utf-8" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  };
  // This opening slip always describes the latest complete count, even while browsing the past.
  function hero() {
    const { days } = dataset,
      { date, stats: s, rows, repeats } = M.inspect(days, days.length - 1);
    $("Brief").hidden = !guided();
    $("User").hidden = guided();
    $("Story").hidden = true;
    $("Tickets").hidden = true;
    $("Return").hidden = !from;
    if (from) $("Return").href = from;
    $("Origin").textContent =
      sourceTitle[source] +
      " · " +
      plural(days.length, "opening") +
      " · " +
      (guided() ? "About 3 minutes" : "This tab only");
    if (!guided()) {
      $("User").innerHTML =
        `<p class="lead">${day(date, "full")} · ${s.matches} of ${s.total} stops match. ${s.gross ? "The differences add up to " + num(s.gross) + " kg across the kitchen." : "All observed weights agree with the records."}</p>
        <p>${days.length === 1 ? "One opening sets the baseline. Import earlier openings together with this count to check for repeats." : repeats ? plural(repeats, "repeat finding") + " in the latest opening. Check the earlier dates in the ledger." : "No repeat findings in the latest opening."}</p>
        <div class="actions"><button class="button" data-ac="report">Review this count</button><button class="button light" data-ac="reset">Try the fictional case</button></div>`;
    } else $("User").replaceChildren();
    const max = Math.max(1, ...rows.map((r) => Math.abs(r.delta)));
    $("Slip").innerHTML = `<div class="receipt"><div class="receipt-name">Last Slice</div>
      <div class="receipt-sub">PIZZERIA &nbsp; / &nbsp; ${day(date, "full").toUpperCase()}</div>
      <div class="ac-totals"><div><strong>${pct(s.pct)}</strong>Agreement by weight</div><div>
        <strong>${s.matches} of ${s.total}<svg viewBox="0 0 148 72" aria-hidden="true"><path d="M126 11C102 -2 4 6 5 39 C6 78 144 65 142 31 C140 11 88 1 41 12 M116 9C65 -2 6 19 9 39"/></svg></strong>Exact matches</div></div>
      <div class="receipt-rule"><div class="ac-rline fine"><span>Opening count</span><span>Difference</span></div>
        ${rows
          .map(
            (
              r,
            ) => `<div class="ac-rline"><span>${r.ingredient}</span><span class="ac-bar" aria-hidden="true"><i style="${r.delta < 0 ? "right" : "left"}:50%;width:${(Math.abs(r.delta) / max) * 48}%;background:${r.delta < 0 ? "var(--red)" : "var(--ink)"}"></i></span>
        <b class="${r.delta < 0 ? "ac-red" : ""}">${sign(r.delta)} kg</b></div>`,
          )
          .join("")}</div>
      <div class="receipt-rule ac-bottom"><div>Net difference<b>${sign(s.net)} kg</b></div><div>Total gap<b>${num(s.gross)} kg</b></div></div></div>`;
  }
  let leadChoice = null;
  window.storyCountTrial = () => {
    if (!initialized) return null;
    if (!guided() || staged) return { imported: true };
    if ($("Story").hidden) return null;
    return { lead: leadChoice, transfer: !$("Tickets").hidden && find("what-if").getAttribute("aria-pressed") === "true" };
  };
  function lead(cheese) {
    if (!guided()) return;
    leadChoice = Number(cheese);
    $("Story").hidden = false;
    $("Tickets").hidden = true;
    const checks = dataset.days
      .map((d) => ({ date: d.date, ...d.rows[cheese ? 0 : 2] }))
      .filter((d) => d.actual !== d.book);
    $("Lead").innerHTML =
      `<div><div class="eyebrow">01 / ${cheese ? "Walk-in cooler" : "Prep counter"}</div>
      <h2>${cheese ? "Four Fridays.<br><em>Four shortages.</em>" : "Nine kilos with<br><em>no record.</em>"}</h2>
      <p>${cheese ? "Mozzarella came up short every Friday. On the other 18 mornings, the count matched exactly. What happens in this cooler before the Friday count?" : "Three tubs of sauce are sitting on the counter. Check the batch log and recount them before correcting the balance. This is the only time in 22 openings that sauce was found against a zero balance."}</p>
      ${cheese ? "" : "<p>The other two sauce gaps were shortages. A different ingredient shows the same problem every week.</p>"}
      <div class="actions"><button class="button red" data-ac="${cheese ? "tickets" : "cheese"}">${cheese ? "Check the prep tickets" : "Follow the mozzarella"}</button><button class="ac-text" data-ac="${cheese ? "sauce" : "ledger"}">${cheese ? "Compare sauce" : "Check the ledger"}</button></div></div>
      <div class="ac-evidence"><h3>${cheese ? "Mozzarella" : "Tomato sauce"} discrepancies</h3>
      <p class="fine">Counted weight − recorded weight · kg</p>
      ${checks.map((r) => `<div class="ac-line"><span>${day(r.date, "weekday")}</span><span class="ac-track"><i class="${r.actual > r.book ? "is-over" : ""}" style="width:${(Math.abs(r.actual - r.book) / 9) * 100}%"></i></span><b>${sign(r.actual - r.book)} kg</b></div>`).join("")}
      <div class="receipt-rule fine">${cheese ? "Four of four Fridays short · All 18 other days matched" : "Two shortages · One off-book finding · 19 matches"}</div></div>`;
    go($("Lead"));
  }
  function showTickets() {
    const t = trace.at(-1);
    $("Docket").innerHTML =
      `<div class="ac-between"><b>PREP TRANSFER</b><b>${t.id}</b></div><div class="receipt-rule">${day(t.date, "full")} &nbsp; / &nbsp; Mozzarella &nbsp; / &nbsp; ${t.kg} kg</div>
    <div class="ac-clock"><div><b>${t.moved}</b>Left cooler</div><div><b>08:00</b>Count</div><div><b>${t.posted}</b>Posted</div></div>`;
    $("Tickets").hidden = false;
    compare(false);
    go($("Tickets"));
  }
  function compare(sim) {
    find("as-is").setAttribute("aria-pressed", String(!sim));
    find("what-if").setAttribute("aria-pressed", String(sim));
    const t = trace.at(-1);
    const original = trace.reduce((sum, r) => sum + Math.abs(r.delta), 0);
    const remaining = sim ? trace.reduce((sum, r) => sum + Math.abs(r.residual), 0) : original;
    $("What").textContent = sim
      ? "Posting delays could explain " + (original - remaining) + " of " + original + " kg"
      : "Total count gaps across four Fridays";
    $("Remaining").textContent = remaining + " kg open";
    $("Bar").style.width = (100 * remaining) / original + "%";
    $("TicketTable").innerHTML =
      `<table class="ac-table ac-ticket"><caption class="sr-only">Fictional transfers with observed times and ${sim ? "adjusted" : "original"} cooler balances in kg</caption>
      <thead><tr><th>Friday</th><th>Moved</th><th>Posted</th><th>Moved kg</th><th>${sim ? "Revised" : "On file"} kg</th><th>Count kg</th><th>Gap kg</th></tr></thead>
      <tbody>${trace
        .map(
          (r) => `<tr><th>${day(r.date)}<small>${r.id}</small></th>
      <td data-l="Moved">${r.moved}</td><td data-l="Posted">${r.posted}</td><td data-l="Moved kg">${r.kg}</td>
      <td data-l="${sim ? "Revised" : "On file"} kg">${sim ? r.expected : r.book}</td><td data-l="Count kg">${r.actual}</td>
      <td data-l="Gap kg"><b class="${(sim ? r.residual : r.delta) ? "ac-red" : ""}">${sign(sim ? r.residual : r.delta)}</b></td></tr>`,
        )
        .join("")}</tbody></table>
      <p class="fine">Moved and posted show the original ticket times. ${sim ? "Revised kg subtracts each transfer before the count. The original ledger is unchanged." : "On file is the recorded 8 AM balance. The gaps are separate observations. They don’t establish how much cheese was wasted."}</p>`;
    $("Result").innerHTML = sim
      ? `<b>${trace.filter((r) => !r.residual).length} of 4 Fridays reconcile.</b> On Dec 18, taking ${t.kg} kg from ${t.book} kg leaves ${t.expected} kg on file. The counter saw ${t.actual} kg. Timing alone can’t explain the other ${Math.abs(t.residual)} kg.`
      : `<b>All four postings came after 8 AM.</b> Select “Post at transfer” to test how much of each gap the timing could explain.`;
    $("Next").hidden = !sim;
  }
  function saveNote() {
    const t = trace.at(-1);
    download(
      "Last-Slice-Friday-handoff.txt",
      [
        "LAST SLICE PIZZERIA / FICTIONAL SHIFT HANDOFF",
        day(last.date, "full") + " / 8 AM / " + dataset.days.at(-1).id,
        "Walk-in cooler / Shelf A / Mozzarella",
        "",
        "Keep the observed 4 kg for planning. The opening balance was 12 kg.",
        "Ticket " + t.id + " shows 6 kg moved at " + t.moved + " and posted at " + t.posted + ".",
        "Posting at transfer would leave 6 kg on file and 2 kg still unexplained.",
        "This timing test does not change any source records.",
        "",
        "Shift lead — recount the cooler and verify the destination and batch log before adjusting stock.",
        "Prep lead — post transfers as they happen. Check the next three Friday openings for a zero gap and document exceptions.",
        "Separately, verify the three tubs of sauce against the batch log.",
        "",
        "Friday | ticket | moved | posted | transfer kg | actual gap kg | modeled gap kg",
        ...trace.map((r) => [r.date, r.id, r.moved, r.posted, r.kg, r.delta, r.residual].join(" | ")),
      ].join("\r\n"),
      "text/plain",
    );
  }

  function setup() {
    const { days, excluded, duplicates, otherVersions } = dataset;
    $("Review").open = false;
    $("Report").querySelector(".ac-info").open = false;
    ix = days.length - 1;
    stop = -1;
    staged = null;
    $("Stage").hidden = true;
    $("Stage").replaceChildren();
    hero();
    $("Stop").value = "-1";
    $("Date").innerHTML = days
      .map((d, i) => `<option value="${i}">${day(d.date, "full")}</option>`)
      .reverse()
      .join("");
    $("Report").querySelector('[data-ac="reset"]').hidden = guided();
    $("Source").textContent =
      sourceTitle[source] +
      " · " +
      plural(days.length, "opening") +
      " · " +
      plural(excluded.length, "excluded count") +
      " · Select a day to inspect the original records.";
    $("ReviewTitle").textContent =
      "Count eligibility · " + days.length + " included, " + excluded.length + " excluded";
    $("Quality").innerHTML =
      `<p>${plural(duplicates, "duplicate export")} ignored · ${plural(otherVersions, "alternate version")} set aside</p>` +
      (excluded.length
        ? `<ul>${excluded.map((x) => `<li><b>${html(x.id)}</b> · ${html(x.reason)}</li>`).join("")}</ul>`
        : "");
    report();
  }
  function calendar() {
    // Lay out up to four true calendar weeks. Chronological gaps stay empty.
    const { days } = dataset;
    const week = 86400000 * 7;
    const monday = (date) => {
      const time = Date.parse(date);
      return time - ((new Date(time).getUTCDay() + 6) % 7) * 86400000;
    };
    const end =
      monday(days.at(-1).date) -
      Math.floor((monday(days.at(-1).date) - monday(days[ix].date)) / (4 * week)) * 4 * week;
    const start = end - 3 * week;
    const visible = days
      .map((d, i) => ({ ...d, i }))
      .filter((d) => Date.parse(d.date) >= start && Date.parse(d.date) < end + week);
    const begin = visible[0].i,
      finish = visible.at(-1).i;
    const trend = M.trend(days, finish, stop, visible.length);
    const firstWeek = monday(visible[0].date),
      lastWeek = monday(visible.at(-1).date);
    let cells = "";
    for (let w = firstWeek; w <= lastWeek; w += week) {
      for (let j = 0; j < 7; j++) {
        const date = new Date(w + j * 86400000).toISOString().slice(0, 10);
        const d = trend.find((d) => d.date === date);
        if (!d) {
          cells += '<span class="ac-blank" aria-hidden="true"></span>';
          continue;
        }
        const label =
          day(date, "full") +
          " · " +
          (d.pct === null ? "No weight" : pct(d.pct) + " agreement") +
          " · " +
          num(d.gross) +
          " kg total gap";
        cells += `<button data-ac="day" data-i="${d.ix}" title="${label}" aria-label="${label}" aria-pressed="${ix === d.ix}" class="${d.gross ? "ac-gap" : d.pct === null ? "ac-empty" : ""}"><b>${Number(date.slice(-2))}</b><span>${d.pct === null ? "—" : d.pct === 100 ? "100%" : d.pct === 0 ? "0%" : pct(d.pct)}</span></button>`;
      }
    }
    $("Calendar").innerHTML =
      `<div class="ac-between"><span>${day(days[begin].date)}${finish !== begin ? " – " + day(days[finish].date) : ""}</span>
      ${begin > 0 ? `<button class="ac-text" data-ac="day" data-i="${begin - 1}">Earlier</button>` : ""}
      ${finish < days.length - 1 ? `<button class="ac-text" data-ac="day" data-i="${finish + 1}">Later</button>` : ""}</div>
      <div class="ac-daily">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => "<b>" + x + "</b>").join("")}${cells}</div>
      <div class="ac-legend"><span>Exact</span><span>Gap</span><span>No weight</span></div>`;
  }
  function report() {
    const { days } = dataset;
    const r = M.inspect(days, ix, stop),
      s = r.stats;
    $("Date").value = String(ix);
    $("Stop").value = String(stop);
    find("prev").disabled = ix === 0;
    find("next").disabled = ix === days.length - 1;
    const diff =
      r.before && r.before.pct !== null && s.pct !== null ? +(s.pct - r.before.pct).toFixed(1) : null;
    const metric = (title, note, detail) =>
      `<div><span>${title}</span><b>${note}</b><small>${detail}</small></div>`;
    $("Metrics").innerHTML =
      metric(
        "Weight agreement",
        pct(s.pct),
        s.pct === null
          ? "No weight to score"
          : diff === null
            ? "No prior score"
            : sign(diff) + " pts vs " + day(days[ix - 1].date),
      ) +
      metric("Exact matches", s.matches + " of " + s.total, plural(r.repeats, "repeat finding")) +
      metric(
        "Net difference",
        sign(s.net) + " kg",
        num(s.actual) + " counted − " + num(s.book) + " on file",
      ) +
      metric("Total gap", num(s.gross) + " kg", "Sum of absolute differences");
    $("Context").hidden = !guided() || ix !== days.length - 1;
    if (!$("Context").hidden) {
      $("Interpret").textContent = [
        "Flour accounts for 100 of the 104 kg in agreement. How accurate is the cooler on its own?",
        "Only 4 of the 12 kg on file were in the cooler. Look down the Friday column for earlier gaps.",
        "All 100 kg of flour matched. This one shelf accounts for most of the kitchen’s weight.",
        "All 9 kg of sauce were off book. The two earlier sauce gaps were shortages.",
      ][stop + 1];
      find("isolate").textContent = stop < 0 ? "Isolate the cooler" : "Show the whole kitchen";
    }
    calendar();
    $("DayTitle").textContent =
      day(r.date, "weekday") + " · " + (stop < 0 ? "Whole kitchen" : M.names[stop]);
    const findings = r.rows.filter((row) => row.delta !== 0);
    $("Rows").innerHTML = `<p class="fine">Audit ${html(r.id)}</p><table class="ac-table ac-stops">
      <caption class="sr-only">Opening measurements in kilograms for ${day(r.date, "full")}</caption>
      <thead><tr><th>Stop</th><th>File kg</th><th>Count kg</th><th>Gap kg</th></tr></thead>
      <tbody>${r.rows
        .map(
          (
            x,
          ) => `<tr><th>${x.ingredient}<small>${x.where}</small></th><td>${num(x.book)}</td><td>${num(x.actual)}</td>
      <td><b class="${x.delta ? "ac-red" : ""}">${sign(x.delta)}</b><small>${x.type}</small></td></tr>`,
        )
        .join("")}</tbody></table>
      <div class="ac-findings">${
        findings.length
          ? findings
              .map(
                (
                  x,
                ) => `<p><b>${x.ingredient} · ${x.repeat ? "Repeat" : "First " + (x.type === "Off book" ? "off-book" : x.type.toLowerCase()) + " finding"}</b>
        ${x.repeat ? "<br>Same finding on " + x.earlier.map((date) => `<button class="ac-text" data-ac="day" data-i="${days.findIndex((d) => d.date === date)}">${day(date)}${date.slice(0, 4) !== r.date.slice(0, 4) ? ", " + date.slice(0, 4) : ""}</button>`).join(", ") : ""}</p>`,
              )
              .join("")
          : "<p>Every selected stop matches.</p>"
      }</div>`;
    if (ix === 0)
      $("Rows").insertAdjacentHTML(
        "beforeend",
        '<p class="fine">This is the first opening in this history. No prior comparison is available.</p>',
      );
    $("Math").innerHTML =
      `<p><b>${s.base ? num(s.shared) + " kg in agreement ÷ " + num(s.base) + " kg compared = " + pct(s.pct) : "There is no weight to compare."}</b> ${guided() && ix === days.length - 1 && stop < 0 ? "Flour supplies 100 of the 104 kg in agreement. That one heavy shelf carries most of the score." : ""}</p>`;
  }
  function changeDay(index, focus = false) {
    if (!dataset.days[index]) return;
    ix = index;
    report();
    if (focus) root.querySelector('.ac-daily [aria-pressed="true"]').focus({ preventScroll: true });
  }
  function errorState(message) {
    staged = null;
    $("Stage").innerHTML =
      `<p role="alert"><b>Report unchanged.</b> ${html(message)}</p><button class="ac-text" data-ac="cancel">Dismiss</button>`;
    $("Stage").hidden = false;
  }
  function stage(data, origin) {
    const { groups, excluded, duplicates } = data;
    staged = { data, origin };
    const choices = groups.filter(([, v]) => v.length > 1);
    $("Stage").hidden = false;
    $("Stage").innerHTML =
      `<h3>${groups.length ? "Review the new history" : "No eligible opening counts"}</h3>
      <p>${plural(groups.length, "eligible date")} · ${excluded.length} excluded · ${plural(duplicates, "duplicate")} ignored</p>
      ${excluded.length ? "<ul>" + excluded.map((x) => `<li>${html(x.id)} · ${html(x.reason)}</li>`).join("") + "</ul>" : ""}
      ${choices.length ? "<p>Choose one opening per date. Check the audit ID and counted quantities in kg.</p>" : ""}
      ${choices
        .map(
          ([date, options]) => `<label>${day(date, "full")} · Cheese / Flour / Sauce
        <select data-date="${date}" aria-label="Choose an audit for ${date}"><option value="">Select one count</option>
          ${options.map((a) => `<option value="${html(a.id)}">${html(a.id)} · ${a.rows.map((r) => num(r.actual)).join(" / ")}</option>`).join("")}</select></label>`,
        )
        .join("")}
      <div role="alert"></div>
      ${groups.length ? "<p>This replaces the current report in this tab. Source files and saved counts stay unchanged.</p>" : ""}
      <div class="actions">${groups.length ? '<button class="button" data-ac="apply">Use these counts</button>' : ""}<button class="button light" data-ac="cancel">Cancel</button></div>`;
  }
  function apply() {
    if (!staged) return;
    const choices = Object.fromEntries(
      [...$("Stage").querySelectorAll("select")].map((el) => [el.dataset.date, el.value]),
    );
    let result;
    try {
      result = M.resolve(staged.data, choices);
    } catch (e) {
      $("Stage").querySelector('[role="alert"]').textContent = e.message;
      return;
    }
    dataset = result;
    source = staged.origin;
    if (source === "csv") from = "";
    setup();
    go($("Report"));
  }
  $("Input").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    const job = ++loadId;
    try {
      if (files.length > 100 || files.reduce((n, f) => n + f.size, 0) > 2097152)
        throw Error("Select up to 100 CSVs totaling 2 MB.");
      const raw = await Promise.all(files.map((f) => f.text()));
      if (job !== loadId) return;
      const data = M.prepare(raw);
      if (data.groups.length > 1000) throw Error("Choose a history of up to 1,000 openings.");
      stage(data, "csv");
    } catch (e) {
      if (job !== loadId) return;
      errorState(e.message);
    }
    if (!root.hidden) go($("Stage"));
  });
  $("Stop").addEventListener("change", (e) => {
    stop = Number(e.target.value);
    report();
  });
  $("Date").addEventListener("change", (e) => changeDay(Number(e.target.value)));
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ac]");
    if (!b) return;
    const act = b.dataset.ac;
    switch (act) {
      case "cheese":
      case "sauce":
        lead(act === "cheese");
        break;
      case "tickets":
        if (guided()) showTickets();
        break;
      case "as-is":
      case "what-if":
        if (guided()) compare(act === "what-if");
        break;
      case "note":
        if (guided()) saveNote();
        break;
      case "top":
        go($("Hero"));
        break;
      case "report":
        go($("Report"));
        break;
      case "ledger":
        stop = -1;
        changeDay(dataset.days.length - 1);
        go($("Report"));
        break;
      case "isolate":
        stop = stop < 0 ? 0 : -1;
        report();
        break;
      case "day":
        changeDay(Number(b.dataset.i), true);
        break;
      case "next":
        changeDay(ix + 1);
        break;
      case "prev":
        changeDay(ix - 1);
        break;
      case "files":
        $("Input").click();
        break;
      case "apply":
        apply();
        break;
      case "cancel":
        ++loadId;
        staged = null;
        $("Stage").hidden = true;
        $("Stage").replaceChildren();
        go($("Report"));
        break;
      case "reset":
        ++loadId;
        dataset = sample;
        source = "example";
        from = "";
        setup();
        go($("Hero"));
        break;
      case "example":
        download("Last-Slice-opening-history.csv", M.exampleCSV());
        break;
      case "export":
        download(
          "Last-Slice-accuracy-" + dataset.days[ix].date + ".csv",
          M.detailCSV(dataset.days, ix, stop),
        );
        break;
    }
  });
  window.openAccuracy = ({ current, previous = [], sample: isSample, returnHash }) => {
    ++loadId;
    if (!initialized) {
      setup();
      initialized = true;
    }
    from = ["#sample", "#walk"].includes(returnHash) ? returnHash : "";
    $("Return").hidden = !from;
    if (from) $("Return").href = from;
    try {
      const input = M.resolve(M.prepare([current]));
      const d = input.days[0];
      if (!d) throw Error(input.excluded[0]?.reason || "Finish the opening first.");
      if (isSample && d.date === last.date && JSON.stringify(d.rows) === JSON.stringify(last.rows)) {
        dataset = { ...sample, days: [...sample.days.slice(0, -1), d] };
        source = "guided";
        setup();
      } else {
        const data = M.prepare([current, ...(isSample ? [] : previous)]);
        if (data.groups.some(([, v]) => v.length > 1)) stage(data, "count");
        else {
          dataset = M.resolve(data);
          source = "count";
          setup();
        }
      }
    } catch (e) {
      errorState(e.message);
    }
    pending = !$("Stage").hidden;
    if (location.hash === "#accuracy") window.activateAccuracy();
    else location.hash = "accuracy";
  };
  window.activateAccuracy = () => {
    if (!initialized) {
      setup();
      initialized = true;
    }
    if (!standalone) $("Series").href = "#overview";
    if (pending) {
      pending = false;
      go($("Stage"));
    }
  };
  if (standalone) {
    root.hidden = false;
    window.activateAccuracy();
  }
})();
