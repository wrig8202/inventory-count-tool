(() => {
  "use strict";
  const root = document.getElementById("weeklyApp"),
    get = (id) => document.getElementById("wk" + id);
  const M = WeeklyModel,
    R = WeeklyReceipts,
    { label, days, sum } = M;
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const sign = (x) => (x == null ? "—" : x > 0 ? "+" + x : x < 0 ? "−" + -x : "0");
  const kg = (x) => (x == null ? "Unknown" : x + " kg");
  const desc = (w) => label(M.date(w * 7)) + "–" + Number(M.date(7 * w + 6).slice(-2));
  const set = (id, s) => (get(id).textContent = s);
  const html = (id, s) => (get(id).innerHTML = s);
  const selected = (a, b) => a.setAttribute("aria-pressed", String(b));
  let c = M.compare(),
    r = M.replay(c),
    f = 5,
    guess = null,
    active = 0,
    week = 1,
    item = 0,
    ready = false;
  const go = (id) => {
    const e = get(id);
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: "start" });
  };
  const predictions = ["More pizzas", "A delivery moved", "A short shipment"];
  // The opening question compares the same Friday in both ingredient plans.
  // Changing a delivery date in the trial never changes either use forecast.
  const cheese = M.compare(1, 0),
    flour = M.compare(1, 1);
  const prepCheck = `Friday’s planned mozzarella use stayed at ${kg(cheese.now.need[5])}. Planned flour use rose from ${kg(flour.old.need[5])} to ${kg(flour.now.need[5])}. Ask the prep lead what changed before mixing more dough.`;
  const firstWeekCheese = () => c.w === 1 && c.i === 0;
  function verdict() {
    const { kind, demand, shift, net, allocation, old, now } = c;
    if (kind === "Timing") {
      const from = c.deltas.findIndex((n) => n < 0);
      return [
        `${names[from]}’s delivery moved to <em>Friday.</em>`,
        firstWeekCheese()
          ? `You moved ${shift} kg from ${names[from]} to Friday. The week’s order stayed at ${kg(sum(old.orders))}. ${prepCheck}`
          : `The buyer moved ${shift} kg from ${names[from]} to Friday. The weekly order stayed at ${sum(old.orders)} kg, and so did planned use. The risk is running out before Friday.`,
      ];
    }
    if (kind === "Supplier split")
      return [
        "Same quantity. <em>Different supplier.</em>",
        `Friday’s ${sum(allocation)} kg moved from Red Row to Orchard Foods. Both the daily order and the kitchen’s demand stayed the same. Counting only one supplier would suggest a change the kitchen never made.`,
      ];
    if (!demand)
      return [
        "A bigger order. <em>One missing file.</em>",
        `Friday’s order grew by ${net} kg. The Jan 6 demand plan for flour is missing for this week. Check the prep plan with the kitchen before attributing the increase to higher demand.`,
      ];
    return [
      "The prep plan <em>grew, too.</em>",
      `Friday’s order rose by ${net} kg, and expected use rose by ${sum(demand)} kg on the same day. The new plan supports the increase. It cannot tell us how many pizzas customers actually bought.`,
    ];
  }
  function dayRows(rows) {
    return rows
      .map(
        ([name, vals, mode]) =>
          `<tr class="${mode || ""}"><th scope="row">${name}</th>${[...(vals || Array(7).fill(null)), vals ? sum(vals) : null].map((v, k) => `<td class="${k === f ? "wkFocus " : ""}${mode && v !== 0 && v != null ? (v > 0 ? "wkUp" : "wkDown") : ""}">${v == null ? "—" : mode ? sign(v) : v}</td>`).join("")}</tr>`,
      )
      .join("");
  }
  function daily() {
    const { old, now, item, deltas, supplierChange } = c;
    const day = names[f];
    for (const el of get("Orders").querySelectorAll("[data-wk=day]")) selected(el, +el.dataset.n === f);
    for (const row of get("Orders").querySelectorAll("tbody tr"))
      Array.from(row.cells).forEach((el, i) => el.classList.toggle("wkFocus", i === f + 1));
    const changes = item.suppliers
      .map(
        (name, k) =>
          `<div class="wkRow"><span>${name}</span><b>${old.lots[k][f]} → ${now.lots[k][f]} kg</b><strong>${sign(supplierChange[k][f])} kg</strong></div>`,
      )
      .join("");
    html(
      "Detail",
      `<div><div class="eyebrow">${day} / ${label(now.dates[f])}</div><h3>${now.orders[f]} kg ordered · ${sign(deltas[f])} kg change</h3><p class="fine">${c.demand ? `Planned use · ${old.need[f]} → ${now.need[f]} kg` : "Planned use · Revised plan missing"}</p></div><div class="wkList">${changes}</div>`,
    );
  }
  function compare() {
    const { old, now, demand, deltas } = c;
    const [headline, story] = verdict();
    const main = firstWeekCheese();
    const response =
      main && guess !== null
        ? [
            "An order alone can’t tell you how many pizzas you’ll sell.",
            "You spotted the shift.",
            "A past shortage might have influenced the buyer. The orders alone can’t establish that.",
          ][guess] + " "
        : "";
    html(
      "Finding",
      `<div class="eyebrow">${c.kind} / ${c.item.name} · ${desc(c.w)}</div><h2>${headline}</h2><p class="wkIntro">${response}${story}</p>`,
    );
    const head = days
      .map(
        (d, j) =>
          `<th scope="col"><button data-wk="day" data-n="${j}" aria-label="Inspect ${names[j]}, ${label(old.dates[j])}">${d}<span>${old.dates[j].slice(-2)}</span></button></th>`,
      )
      .join("");
    html(
      "Orders",
      `<table aria-label="Order and consumption plans by delivery date in kilograms"><thead><tr><th scope="col">Filed</th>${head}<th scope="col">Week</th></tr></thead><tbody>${dayRows(
        [
          ["Dec 30", old.orders],
          ["Jan 6", now.orders],
          ["Order Δ", deltas, "wkDiff"],
          ["Use · Dec 30", old.need],
          ["Use · Jan 6", now.need],
          ["Use Δ", demand, "wkDiff"],
        ],
      )}</tbody></table>`,
    );
    daily();
    set(
      "Hint",
      main
        ? "Select Flour to check the prep plan, or test the mozzarella schedule to see if you can make it to Friday."
        : c.i === 1 && c.w === 2
          ? "A dash means the forecast is unavailable. The receipt history is still available."
          : "Use the ingredient and week menus to compare other explanations.",
    );
  }
  function plot() {
    const box = get("Chart"),
      width = box.clientWidth < 530 ? 334 : 720,
      height = width === 334 ? 212 : 226;
    const series = [r.latest.close, r.proposal.close],
      v = series.flat();
    const unit = Math.max(1, Math.ceil((Math.max(0, ...v) - Math.min(...v, 0)) / 4));
    const lo = Math.min(0, Math.floor(Math.min(...v) / unit) * unit);
    const hi = Math.max(unit, Math.ceil(Math.max(...v) / unit) * unit);
    const x = (j) => 39 + (j * (width - 64)) / 6,
      y = (q) => 15 + ((hi - q) * (height - 49)) / (hi - lo);
    const ticks = [];
    for (let k = lo; k <= hi; k += unit) ticks.push(k);
    const path = (a) => a.map((q, j) => [x(j), y(q)].join(",")).join(" ");
    const chart = `<svg role="img" viewBox="0 0 ${width} ${height}" aria-label="Revised balances in kilograms from Sunday to Saturday, ${series[0].join(", ")}. Trial balances, ${series[1].join(", ")}.">
   <rect x="34" y="${y(0)}" width="${width - 48}" height="${y(lo) - y(0)}" fill="#f9e5db"/>
   ${ticks.map((k) => `<path d="M34 ${y(k)}H${width - 14}" stroke="${k ? "#d5dccf" : "#687b68"}" stroke-width="${k ? 1 : 1.7}"/><text x="26" y="${y(k) + 4}" text-anchor="end">${k < 0 ? "−" + Math.abs(k) : k}</text>`).join("")}
   ${days.map((d, j) => `<text x="${x(j)}" y="${height - 9}" text-anchor="middle">${d}</text>`).join("")}
   <polyline points="${path(series[0])}" fill="none" stroke="#b63e2b" stroke-width="${r.moved ? 2.6 : 0}" stroke-dasharray="5 4"/>
   <polyline points="${path(series[1])}" fill="none" stroke="#263d32" stroke-width="3"/>
   ${series[0].map((q, j) => (r.moved && q !== series[1][j] ? `<rect x="${x(j) - 4}" y="${y(q) - 4}" width="8" height="8" fill="#b63e2b"/>` : "")).join("")}
   ${series[1].map((q, j) => `<circle cx="${x(j)}" cy="${y(q)}" r="4.7" fill="${q < 0 ? "#b63e2b" : "#263d32"}" stroke="#fffef9" stroke-width="1.5"/>`).join("")}
   </svg>`;
    box.innerHTML = `<div class="wkLegend"><span>${r.moved ? "Trial" : "Jan 6 plan and trial coincide"}</span>${r.moved ? "<span>Jan 6 plan</span>" : ""}</div>${chart}<p class="fine">Balances below zero show uncovered demand. The model carries the gap forward to show what later stock could cover. It assumes each scheduled delivery is ready before that day’s prep.</p>`;
  }
  function impactText() {
    if (!r.proposal)
      return ["Coverage unknown.", "Get the missing demand plan before revising the delivery schedule."];
    const trial = r.proposal;
    const earliest =
      r.minimum === null
        ? "Even moving all of Friday’s order leaves a gap. Check for earlier stock or an additional delivery."
        : r.minimum
          ? `Move at least ${r.minimum} kg (${r.minimum / c.item.pack} ${r.minimum === c.item.pack ? "pack" : "packs"}) back to Tuesday to cover the week.`
          : "With this opening stock, the Jan 6 order already covers the week.";
    const result = trial.unmet
      ? `${trial.unmet} kg short at the lowest point. The first gap is ${names[trial.first]}.`
      : "All seven days covered.";
    const advice =
      !trial.unmet && r.moved === r.minimum && r.minimum > 0
        ? `That’s the smallest move that works. Confirm ${r.trial[2]} kg for Tuesday and keep the weekly order at ${sum(r.trial)} kg.`
        : earliest;
    return [result, advice];
  }
  function replay() {
    const possible = !!r.proposal;
    get("Sandbox").hidden = !possible;
    set(
      "Scenario",
      possible
        ? `${c.item.name} · ${desc(c.w)}. Move whole ${c.item.pack} kg packs from Friday to Tuesday without buying more. Test a different opening count to see how much the answer depends on what’s already in the kitchen.`
        : "The revised flour forecast is missing. A daily coverage projection would require guessing how much flour the kitchen plans to use. Choose another ingredient or check the receipts.",
    );
    if (!possible) return;
    const slider = get("Move"),
      stock = get("Stock");
    slider.max = c.now.orders[5];
    slider.step = c.item.pack;
    slider.value = r.moved;
    stock.max = c.item.opening * 3;
    stock.value = r.opening;
    set("MoveValue", kg(r.moved));
    set("Packs", kg(c.now.orders[5]) + " available");
    set("StockValue", kg(r.opening));
    set("MaxStock", kg(stock.max));
    slider.setAttribute("aria-valuetext", kg(r.moved));
    stock.setAttribute("aria-valuetext", kg(r.opening));
    const [title, body] = impactText();
    const safe = !r.proposal.unmet;
    get("Impact").classList.toggle("wkClear", safe);
    html(
      "Impact",
      `<div class="wkKicker">${r.moved ? "Trial" : "Revised order"} · ${sum(r.trial)} kg this week</div><h3>${title}</h3><p>${body}</p>${safe && firstWeekCheese() ? `<p>${prepCheck}</p>` : ""}<div class="wkRow"><b>Tue · ${kg(r.trial[2])}</b><b>Fri · ${kg(r.trial[5])}</b></div>`,
    );
    const btn = root.querySelector('[data-wk="minimum"]');
    btn.disabled = r.minimum === null || r.minimum === r.moved;
    btn.textContent =
      r.minimum === null
        ? "No move covers the gap"
        : r.minimum === 0
          ? "Keep the filed timing"
          : r.minimum === r.moved
            ? "Smallest fix applied"
            : "Try the smallest fix";
    const row = (n, arr) =>
      `<tr><th scope="row">${n}</th>${arr.map((v) => `<td class="${v < 0 ? "wkDown" : ""}">${v}</td>`).join("")}</tr>`;
    html(
      "Numbers",
      `<p class="fine">Start with ${r.opening} kg. Add each day’s deliveries and subtract that day’s planned use. The Dec 30 schedule is also tested against the revised demand.</p><table aria-label="Daily inventory arithmetic in kilograms"><thead><tr><th scope="col">kg</th>${days.map((d) => `<th scope="col">${d}</th>`).join("")}</tr></thead><tbody>${row("Jan 6 order", c.now.orders)}${row("Trial order", r.trial)}${row("Use", c.now.need)}${row("Dec 30 close", r.original.close)}${row("Jan 6 close", r.latest.close)}${row("Trial close", r.proposal.close)}</tbody></table>`,
    );
    if (active === 1) plot();
  }
  function logStory(data) {
    if (data.delta === null)
      return `${7 - data.covered} day of receipts is missing. Verify the record before scoring the supplier. The weekly result stays open.`;
    if (week === 1 && item === 0)
      return "Friday’s 8 kg plus 6 kg scanned at 06:55 Saturday give Friday 14 of 16 kg. The 07:00 scan starts Saturday. This 2 kg shortage occurred after the Jan 6 revision and cannot explain it.";
    if (week === 1 && item === 1)
      return "The weekly total matches. The crew received none of Friday’s 50 kg until Saturday morning. The weekly total hides a full day’s delay.";
    if (week === 2 && item === 0)
      return "The Jan 6 order called for a 16 kg Friday delivery. The Jan 13 filing reduced that to 12 kg. The dairy delivered all 12 kg. Comparing against the older order would invent a 4 kg shortage.";
    if (data.delta < 0)
      return "The receipts confirm a shortage. Check the affected order with the supplier. A short receipt alone cannot establish why a later order changed.";
    return "All seven days are documented. Received quantities match the order on file for each operating day.";
  }
  const varianceClass = (v) => (v === null ? "wkUnknown" : v > 0 ? "wkUp" : v < 0 ? "wkDown" : "");
  function matrix() {
    const weeks = [0, 1, 2, 3];
    const heads = weeks
      .map(
        (w) =>
          `<th scope="col"><button data-wk="week" data-n="${w}" aria-pressed="${w === week}">Jan<span>${desc(w).slice(4).replace(/^0/, "")}</span></button></th>`,
      )
      .join("");
    const rows = M.items
      .map(
        ({ name }, i) =>
          `<tr><th scope="row">${name}</th>${weeks
            .map((w) => {
              const t = R.week(w, i);
              return `<td><button data-wk="cell" class="${varianceClass(t.delta)}" data-n="${w}" data-i="${i}" aria-label="${name}, ${desc(w)}, ${t.delta === null ? "incomplete" : sign(t.delta) + " kg"}" aria-pressed="${w === week && i === item}">${sign(t.delta)}<span>${t.covered}/7 days</span></button></td>`;
            })
            .join("")}</tr>`,
      )
      .join("");
    html(
      "Grid",
      `<table aria-label="January receipt variance by full delivery week in kilograms"><thead><tr><th scope="col">Week</th>${heads}</tr></thead><tbody>${rows}</tbody></table>`,
    );
  }
  function log() {
    const data = R.week(week, item);
    for (const b of get("Grid").querySelectorAll("button"))
      selected(b, +b.dataset.n === week && (b.dataset.i === undefined || item === +b.dataset.i));
    const rows = data.days
      .map((q, j) => {
        const scans = q.events
          .map(
            ({ time, kg }) =>
              `<span>${days[new Date(time.slice(0, 10) + "T12:00Z").getUTCDay()]} ${time.slice(11)} · ${kg} kg</span>`,
          )
          .join("");
        return `<tr><th scope="row">${days[j]} ${q.date.slice(-2)}</th><td>${q.ordered}</td><td>${q.received ?? "—"}</td><td class="${varianceClass(q.delta)}">${sign(q.delta)}</td><td>${scans || (q.received === null ? "Missing" : "No receipt")}</td></tr>`;
      })
      .join("");
    html(
      "Log",
      `<div class="wkRow wkHead"><h3>${M.items[item].name} · ${desc(week)}</h3><b class="wkKicker">Filed ${label(M.period(week).issue)} · ${data.covered}/7 days</b></div><p class="wkAnnotation">${logStory(data)}</p><table aria-label="Daily receipts in kilograms"><thead><tr><th scope="col">Day</th><th scope="col">Filed</th><th scope="col">In</th><th scope="col">Δ kg</th><th scope="col">Scan · local</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Week</th><td>${data.ordered}</td><td>${data.received ?? "—"}</td><td>${sign(data.delta)}</td><td>${data.delta === null ? "Open" : "Verified"}</td></tr></tfoot></table>`,
    );
  }
  function note() {
    const d = R.week(week, item);
    return [
      "LAST SLICE PIZZERIA / THE FRIDAY EFFECT",
      "Fictional weekly review · January 2027",
      "",
      "Opening question · Jan 15 mozzarella",
      guess === null
        ? "No initial explanation selected."
        : "Initial explanation · " + predictions[guess],
      `An ${cheese.shift} kg delivery moved from Tuesday to Friday. Both filings called for ${kg(sum(cheese.old.orders))} of mozzarella for the same week.`,
      prepCheck,
      "",
      `Order comparison · ${c.item.name} / ${desc(c.w)}`,
      `Dec 30 vs Jan 6 · ${sum(c.old.orders)} → ${sum(c.now.orders)} kg · ${c.kind}`,
      // Keep the cross-ingredient evidence with the opening question once.
      ...(firstWeekCheese() ? [] : [verdict()[1]]),
      ...c.item.suppliers.map((name, k) => `${name} · ${sum(c.old.lots[k])} → ${sum(c.now.lots[k])} kg`),
      "",
      "Prep trial · Changes only the schedule in this replay",
      r.proposal
        ? `Opening ${r.opening} kg · Move ${r.moved} kg from Friday to Tuesday. Tuesday ${r.trial[2]} kg and Friday ${r.trial[5]} kg. Weekly volume ${sum(r.trial)} kg.`
        : "Trial unavailable.",
      ...impactText(),
      "",
      `Receipt check · ${M.items[item].name} / ${desc(week)} · Filed ${label(M.period(week).issue)}`,
      `${d.ordered} kg filed · ${kg(d.received)} received · ${d.covered}/7 days documented.`,
      logStory(d),
      "Operating days start at 07:00 local. Missing quantities remain unknown. No purchase order was changed.",
    ].join("\n");
  }
  function scope() {
    if (c.i === item && c.w === week) {
      set(
        "NoteScope",
        `${c.item.name} · ${desc(c.w)}. The note records your comparison, trial and receipt check. Downloads stay on this device.`,
      );
      return;
    }
    set(
      "NoteScope",
      `The note combines the ${desc(c.w)} ${c.item.name.toLowerCase()} comparison and trial with the ${desc(week)} ${M.items[item].name.toLowerCase()} receipt review. Downloads stay on this device.`,
    );
  }
  function tab(n, scroll = true) {
    active = n;
    get("Filters").hidden = n === 2;
    ["Compare", "Sim", "Actuals"].forEach((key, j) => (get(key).hidden = j !== n));
    for (const b of root.querySelectorAll('[data-wk="tab"]')) selected(b, +b.dataset.n === n);
    if (n === 1) replay();
    if (scroll) go("Desk");
  }
  function start() {
    f = 5;
    week = +get("Week").value;
    item = +get("Item").value;
    c = M.compare(week, item);
    r = M.replay(c);
    compare();
    log();
    replay();
    scope();
  }
  function save(file, data) {
    const a = document.createElement("a");
    a.download = "Last-Slice-06-" + file;
    a.href = URL.createObjectURL(
      new Blob([data], {
        type: file.endsWith(".csv") ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8",
      }),
    );
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-wk]");
    if (!btn) return;
    const n = +btn.dataset.n;
    switch (btn.dataset.wk) {
      case "guess":
        guess = n;
        get("Item").value = 0;
        get("Week").value = 1;
        for (const b of root.querySelectorAll('[data-wk="guess"]')) selected(b, +b.dataset.n === n);
        start();
        tab(0);
        break;
      case "sources":
        get("FilesDetail").open = true;
        get("FilesDetail").querySelector("summary").focus();
        get("FilesDetail").scrollIntoView();
        break;
      case "top":
        go("Hero");
        break;
      case "explore":
      case "back":
        tab(0);
        break;
      case "tab":
        tab(n);
        break;
      case "simulate":
        tab(1);
        break;
      case "actual":
        week = c.w;
        item = c.i;
        log();
        scope();
        tab(2);
        break;
      case "day":
        f = n;
        daily();
        if (window.innerWidth < 700 && e.detail) get("Detail").scrollIntoView({ block: "nearest" });
        break;
      case "reset":
        r = M.replay(c);
        replay();
        break;
      case "minimum":
        if (r.minimum !== null) {
          r = M.replay(c, r.minimum, r.opening);
          replay();
          get("Impact").tabIndex=-1;
          get("Impact").focus();
        }
        break;
      case "cell":
        item = +btn.dataset.i;
        week = n;
        log();
        scope();
        if (window.innerWidth < 700 && e.detail)
          get("Log").querySelector(".wkAnnotation").scrollIntoView({ block: "nearest" });
        break;
      case "week":
        week = n;
        log();
        scope();
        if (window.innerWidth < 700 && e.detail)
          get("Log").querySelector(".wkAnnotation").scrollIntoView({ block: "nearest" });
        break;
      case "plan":
        save("comparison.csv", M.exportPlan(c, r));
        break;
      case "csv":
        save("receipts.csv", R.csv());
        break;
      case "archive":
        save("filings.csv", M.archive());
        break;
      case "note":
        save("review.txt", note());
        break;
    }
  });
  for (const k of ["Week", "Item"]) get(k).addEventListener("change", start);
  for (const k of ["Stock", "Move"])
    get(k).addEventListener("input", () => {
      r = M.replay(c, +get("Move").value, +get("Stock").value);
      replay();
    });
  window.addEventListener("resize", () => {
    if (!root.hidden && active === 1 && r.proposal) plot();
  });
  window.storyOrderTrial = () => ready ? {
    guess, week: c.w, item: c.i, opening: r.opening, moved: r.moved,
    label: c.item.name.toLowerCase() + " · " + desc(c.w)
  } : null;
  window.activateWeekly = () => {
    if (!ready) {
      matrix();
      start();
      tab(0, false);
      ready = true;
    } else if (active === 1 && r.proposal) plot();
  };
  if (document.body.dataset.standalone === "weekly") {
    root.hidden = false;
    window.activateWeekly();
  }
})();
