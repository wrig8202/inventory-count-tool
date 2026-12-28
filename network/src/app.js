(() => {
  "use strict";
  const M = NetworkModel,
    root = document.getElementById("networkApp");
  const get = (id) => root.querySelector("#nw" + id),
    button = (cmd) => root.querySelector('[data-nw="' + cmd + '"]');
  const set = (id, x) => (get(id).textContent = x),
    html = (id, x) => (get(id).innerHTML = x);
  const { sites, stages, dollars } = M;
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const plural = (n, noun) => n.toLocaleString("en-US") + " " + noun + (n === 1 ? "" : "s");
  const signed = (v) => (v === 0 ? "0" : v > 0 ? "+" + v : "−" + Math.abs(v));
  const jump = (id) => {
    const x = get(id);
    x.focus({ preventScroll: true });
    x.scrollIntoView({ block: "start" });
  };
  const percent = (v, den) => Math.round((100 * v) / den) + "%";
  let t = 0,
    band = 100,
    verified = false,
    ready = false,
    first = null;
  const books = {},
    backups = {};
  const rows = () => (books[band] ??= M.horizon(band, verified));
  const selected = () => rows()[t];
  function update(plan) {
    const row = selected();
    row.current = M.score(row.c, plan);
    delete backups[band];
    render();
  }
  function openMonth(index) {
    t = index;
    render();
    jump("Desk");
  }
  function shopHTML(s, i, c, p) {
    const top = Math.max(...p.assigned, 200);
    const desc = s.unknown
      ? "Supply pending"
      : s.gap
        ? plural(s.gap, "order") + " over capacity"
        : s.spare
          ? plural(s.spare, "slot") + " left"
          : "At capacity";
    return `<article class="nwShop ${s.unknown ? "nwHold" : s.gap ? "nwRisk" : ""}">
  <div class="nwRow"><h3>${sites[i]}</h3><b>${desc}</b></div>
  <div class="nwRatio"><strong>${s.assigned}</strong><span> / ${s.limit} ${s.unknown ? "known " : ""}slots</span><b>${s.unknown ? "Unverified" : percent(s.assigned, s.limit) + " load"}</b></div>
  <div class="nwStages">${s.limits
    .map(
      (limit, k) => `<div class="nwStage ${limit === s.limit ? "nwBind" : ""}"><span>${stages[k]}</span>
   <div class="nwTrack ${limit == null ? "nwBlank" : ""}" aria-hidden="true">${limit == null ? "" : `<div style="width:${(100 * limit) / top}%"></div>`}<i style="left:${(100 * s.assigned) / top}%"></i></div>
   <b>${limit ?? "?"}</b></div>`,
    )
    .join("")}</div>
  <div class="nwLimit">${s.unknown ? "Known limit" : "Bottleneck"} · <b>${s.binds.join(" + ")}</b></div>
  <div class="fine">${c.orders[i]} original orders · ${c.locked[i]} must stay · ${c.free[i]} can move</div>
  </article>`;
  }
  function status(c, plan) {
    const s = get("Status");
    s.classList.toggle("nwOK", plan.covered);
    s.classList.toggle("nwPending", c.pending);
    let headline, explanation;
    if (c.pending) {
      headline = "Supply confirmation pending.";
      explanation = `Known stages allow up to ${plan.capacity} pizzas. Riverside’s missing mozzarella quantity prevents a firm commitment. Read the supplier reply to finish the check.`;
    } else if (plan.covered) {
      headline = `All ${c.total} orders covered.`;
      const spare = plan.shops.map((x) => x.spare);
      explanation = `Old Town can take ${spare[0]} more and Riverside can take ${spare[1]} more, if those customers can be served there.`;
      if (t === 0 && band === 100 && plan.p.move === 60 && !plan.p.prep)
        explanation =
          "Both shops have ten slots left. Moving 50 deliveries instead would save $10, but all 20 open slots would then be at Riverside.";
      if (t === 0 && band === 100 && plan.p.move === 50 && !plan.p.prep)
        explanation =
          "Old Town is full. All 20 free slots are at Riverside. Accept those extra orders only if Riverside can serve them.";
    } else {
      headline = plural(plan.gap, "order") + " at risk.";
      const lost = plan.shops
        .map((s, i) => (s.gap ? `${sites[i]} is ${s.gap} short` : null))
        .filter(Boolean)
        .join(" and ");
      const spare = plan.shops.findIndex((s) => s.spare > 0);
      explanation = `${lost}. ${spare < 0 ? "Neither kitchen has room to take more orders." : `${sites[spare]} has ${plan.shops[spare].spare} free slots. Only eligible deliveries can cross town.`}`;
    }
    html(
      "Status",
      `<div class="nwMicro">${c.label} · ${c.total} orders · ${plan.capacity} ${c.pending ? "known " : ""}slots</div><h3>${headline}</h3><p>${explanation}</p>`,
    );
  }
  function controls(c, r) {
    const { move, oven, prep } = r.p;
    const slider = get("Move");
    slider.min = -c.free[1];
    slider.max = c.free[0];
    slider.value = move;
    slider.setAttribute("aria-valuetext", M.route(move));
    slider.style.setProperty("--zero", (100 * c.free[1]) / (c.free[0] + c.free[1]) + "%");
    button("minus").disabled = move <= -c.free[1];
    button("plus").disabled = move >= c.free[0];
    set("Flow", M.route(move));
    set("Left", `← ${c.free[1]} to Old Town`);
    set("Right", `${c.free[0]} to Riverside →`);
    set(
      "Eligible",
      "Only deliveries inside both service areas can move. Each costs $1 to reroute. Pickups stay local.",
    );
    get("Oven").checked = oven;
    get("Prep").checked = prep;
    get("Oven").disabled = !c.canOven;
    get("Prep").disabled = !c.canPrep;
    set(
      "OvenRule",
      c.canOven
        ? "Adds 30 oven slots. The boxing team can handle 180."
        : "Available from Apr 2027 · 30 extra oven slots.",
    );
    set(
      "PrepRule",
      c.canPrep
        ? "Adds 30 prep slots. The boxing team can handle 180."
        : "The new mixer already includes this increase.",
    );
    set(
      "Total",
      c.pending
        ? "Pending supply"
        : r.covered
          ? `${r.served} covered`
          : `${r.served} served · ${r.gap} short`,
    );
    set("Fee", dollars(r.fee));
  }
  function advice(c, current, best) {
    let title = "Confirm the cheese delivery.",
      title2 = "Decision on hold";
    if (best) {
      const extra = current.gap - best.gap,
        diff = current.fee - best.fee;
      title2 = "Recommended plan · " + dollars(best.fee) + " added";
      if (extra > 0) title = `Cover ${extra} more ${extra === 1 ? "order" : "orders"}.`;
      else if (diff > 0) title = `Save ${dollars(diff)} with the same coverage.`;
      else if (best.gap > 0)
        title = `${plural(best.gap, "order")} still ${best.gap === 1 ? "needs" : "need"} another time.`;
      else title = "Your plan covers the rush at the lowest cost.";
    }
    set("AdviceLabel", title2);
    set("AdviceH", title);
    set("Advice", M.advise(c, best));
    const same = best && ["move", "prep", "oven"].every((k) => best.p[k] === current.p[k]);
    const b = button("best");
    b.disabled = !best || same;
    b.textContent = !best ? "Awaiting reply" : same ? "Plan applied" : "Use this plan";
    const even = M.balanced(c);
    button("even").textContent =
      Math.abs(c.orders[0] - c.orders[1] - 2 * even.move) > 1
        ? "Split as evenly as allowed"
        : "Try an even split";
  }
  function audit(c, base, r) {
    const row = (key, a, b) => `<tr><th scope="row">${key}</th><td>${a}</td><td>${b}</td></tr>`;
    const both = (key, fn) => row(key, ...[0, 1].map(fn));
    const increase = r.capacity - base.capacity;
    html(
      "Audit",
      `<table aria-label="Kitchen allocation and capacity calculation">
    <thead><tr><th scope="col">${c.label}</th><th scope="col">Old Town</th><th scope="col">Riverside</th></tr></thead><tbody>
    ${row("Original orders", ...c.orders)}
    ${row("Net transfer", signed(-r.p.move), signed(r.p.move))}
    ${row("Assigned orders", ...r.assigned)}
    ${both("Original limit", (i) => base.shops[i].limit)}
    ${both("Extra stage slots", (i) => (i === 0 ? (r.p.oven ? "+30" : "0") : r.p.prep ? "+30" : "0"))}
    ${both("Usable gain", (i) => signed(r.shops[i].limit - base.shops[i].limit))}
    ${both("Cheese supply", (i) => (r.shops[i].limits[3] === null ? "Pending" : r.shops[i].limits[3] / 5 + " kg"))}
    ${both("Final limit", (i) => (r.shops[i].unknown ? "Up to " + r.shops[i].limit : r.shops[i].limit))}
    ${both("Rerouting cost", (i) => dollars(Math.max(0, (i ? -1 : 1) * r.p.move)))}
    ${row("Extra capacity cost", dollars(r.p.oven ? 85 : 0), dollars(r.p.prep ? 60 : 0))}
    </tbody></table>
    <p><b>Order check</b> · ${r.assigned[0]} + ${r.assigned[1]} = ${c.total}. The two transfers net to ${r.net}.</p>
    <p><b>Capacity check</b> · ${base.capacity} original slots + ${increase} usable slots = ${r.capacity}${c.pending ? " before the supplier check" : ""}. ${(r.p.oven || r.p.prep) && increase < 30 * (+r.p.oven + +r.p.prep) ? "A different stage limits the gain from the extra shift." : ""}</p>`,
    );
  }
  function totals() {
    const all = rows(),
      ok = all.filter((x) => x.best),
      pending = all.length - ok.length;
    return {
      ok,
      pending,
      gap: sum(ok, (x) => x.current.gap),
      cost: sum(ok, (x) => x.current.fee),
      full: sum(ok, (x) => Number(x.current.covered)),
      minimum: sum(ok, (x) => x.best.gap),
      bestCost: sum(ok, (x) => x.best.fee),
    };
  }
  function drawMonths() {
    const { ok, pending, gap, cost, full, minimum, bestCost } = totals();
    const stat = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
    html(
      "Summary",
      stat(full + " / " + ok.length, "Fridays fully covered") +
        stat(gap, "Uncovered orders") +
        stat(dollars(cost), "Added cost") +
        stat(pending, "Pending supply"),
    );
    for (const b of get("Timeline").querySelectorAll("button")) {
      const j = +b.dataset.n,
        { c, current: r } = rows()[j];
      const label = c.pending ? "pending" : r.gap ? r.gap + " uncovered" : "covered";
      b.setAttribute("aria-pressed", j === t);
      b.setAttribute("aria-label", `M${j} · ${c.label}, ${label}`);
      b.className = c.pending ? "nwHold" : r.gap ? "nwRisk" : "nwClear";
      b.querySelector("b").textContent = c.pending ? "?" : r.gap || "✓";
    }
    const pendingText = pending
      ? " June 2027 stays out of the totals until you read the supplier reply."
      : "";
    set(
      "Forecast",
      `Across ${ok.length} checked Fridays, the best available plans leave ${plural(minimum, "order")} uncovered at ${dollars(bestCost)} in added cost.${pendingText}`,
    );
    const pickup = rows()[5],
      boxing = rows()[17];
    const largest = Math.max(...ok.map((x) => x.best.gap));
    set(
      "Pickup",
      `The promotion keeps ${pickup.c.locked[0]} orders at Old Town. Even with the spare oven, the team can box ${pickup.best.shops[0].limit}. ` +
        (pickup.best.gap
          ? `Offer ${pickup.best.gap} customers a later pickup or a different shop.`
          : `Reroute ${pickup.best.p.move} deliveries and every pickup fits.`),
    );
    set(
      "Box",
      `Together, the teams can box ${boxing.best.capacity} pizzas for ${boxing.c.total} orders. ` +
        (boxing.best.gap
          ? `The gap of ${boxing.best.gap}${boxing.best.gap === largest ? " is the largest in the plan" : " remains"}. Test a longer pickup window or add boxing capacity.`
          : `That leaves ${boxing.best.capacity - boxing.c.total} slots across both kitchens. Try higher demand to find the limit.`),
    );
    button("undo").hidden = !backups[band];
    button("exception").disabled = rows().every((x) => x.current.covered);
    const matched =
      gap === minimum &&
      cost === bestCost &&
      ok.every((x) => Math.abs(x.current.p.move) === Math.abs(x.best.p.move));
    button("all").disabled = matched;
    button("all").textContent = matched ? "Recommendations applied" : "Apply recommendations";
    set(
      "Batch",
      backups[band]
        ? "Batch applied. Undo restores the previous plans for this demand setting until your next edit."
        : `Apply to all checked Fridays at ${band}% demand. You can undo this batch. Other demand settings keep their own plans.`,
    );
    const { c } = selected();
    set(
      "ExportScope",
      `The note explains ${c.label}. The CSV includes both kitchens across all 19 Fridays at ${band}% demand. Changes last until refresh.`,
    );
  }
  function render() {
    const { c, base, current: r, best } = selected();
    get("Month").value = t;
    get("Band").value = band;
    get("Range").value = band;
    set("Change", M.event(c));
    button("reply").hidden = !c.pending;
    status(c, r);
    html("Shops", r.shops.map((s, i) => shopHTML(s, i, c, r)).join(""));
    controls(c, r);
    advice(c, r, best);
    audit(c, base, r);
    drawMonths();
    root
      .querySelectorAll('[data-nw="start"]')
      .forEach((b) => selectedFlag(b, t === 0 && band === 100 && +b.dataset.n === first));
  }
  function selectedFlag(b, state) {
    b.setAttribute("aria-pressed", String(state));
  }
  function note() {
    const { c, base, current: r, best } = selected();
    const { ok, pending, gap, cost, minimum, bestCost } = totals();
    return [
      "LAST SLICE PIZZERIA / CAPACITY DECISION",
      "Fictional exercise · " + c.label + " · Peak Friday 5–8 PM · " + band + "% demand",
      "",
      M.event(c),
      "",
      `Current allocation · ${c.total} orders · ${dollars(r.fee)} incremental cost`,
      M.describe(r),
      ...r.shops.map(
        (s, i) =>
          `${sites[i]} · ${c.orders[i]} originally assigned, ${c.locked[i]} locked, ${signed(s.assigned - c.orders[i])} net moved, ${s.assigned} now assigned. ${s.unknown ? "Upper bound" : "Capacity"} ${s.limit}. ${s.binds.join(" + ")} limits the known stages. ${s.unknown ? "Confirm ingredient supply." : s.gap + " uncovered."}`,
      ),
      `Order balance · ${r.assigned[0]} + ${r.assigned[1]} = ${c.total}, net change ${r.net}.`,
      `Added cost · ${dollars(Math.abs(r.p.move))} deliveries + ${dollars(r.p.oven ? 85 : 0)} spare oven + ${dollars(r.p.prep ? 60 : 0)} prep.`,
      c.pending
        ? "Decision pending. Confirm supply before accepting these orders."
        : `Without changes, ${base.gap} orders are at risk. Your plan leaves ${r.gap} uncovered.`,
      "",
      "Recommended next step",
      M.advise(c, best),
      best
        ? `Added cost ${dollars(best.fee)}. Confirm delivery eligibility and staffing before promising the time.`
        : "No verified recommendation yet.",
      "",
      `19-month view · ${ok.length} checked peak Fridays · ${pending} pending`,
      `Your plans leave ${gap} orders uncovered at ${dollars(cost)}. The lowest-cost plans for maximum service leave ${minimum} uncovered at ${dollars(bestCost)}.`,
      "Each month represents one service, one pizza per order. Excludes pending months from totals. No changes sent to a kitchen.",
    ].join("\n");
  }
  function download(name, text) {
    const link = document.createElement("a");
    link.download = "Last-Slice-07-" + name;
    const url = URL.createObjectURL(
      new Blob([text], { type: (name.endsWith(".csv") ? "text/csv" : "text/plain") + ";charset=utf-8" }),
    );
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function edit(p) {
    if (t === 0 && band === 100) first = null;
    update(p);
  }
  function evidence() {
    verified = true;
    for (const book of Object.values(books)) {
      const c = M.context(4, book[4].c.band, true);
      book[4] = { c, base: M.score(c), current: M.score(c, book[4].current.p), best: M.solve(c) };
    }
    render();
    get("Event").focus();
  }
  function applyAll(undo) {
    if (undo && !backups[band]) return;
    if (!undo) backups[band] = rows().map((row) => ({ ...row.current.p }));
    rows().forEach(({ c, best }, i) => {
      const p = undo ? backups[band][i] : best?.p;
      if (p) rows()[i].current = M.score(c, p);
    });
    if (undo) delete backups[band];
    if (band === 100) first = null;
    render();
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-nw]");
    if (!b) return;
    const n = +b.dataset.n,
      { c, current, best } = selected(),
      p = current.p;
    switch (b.dataset.nw) {
      case "start": {
        t = 0;
        band = 100;
        first = n;
        const opening = selected();
        update(n === 1 ? M.balanced(opening.c) : n === 2 ? opening.best.p : M.zero());
        jump("Desk");
        break;
      }
      case "period":
        openMonth(n);
        break;
      case "desk":
        jump("Desk");
        break;
      case "horizon":
        jump("Horizon");
        break;
      case "top":
        jump("Hero");
        break;
      case "reply":
        evidence();
        break;
      case "local":
        edit({ ...p, move: 0 });
        break;
      case "minus":
        edit({ ...p, move: p.move - 1 });
        break;
      case "plus":
        edit({ ...p, move: p.move + 1 });
        break;
      case "best":
        if (best) {edit(best.p); get("AdviceH").tabIndex=-1; get("AdviceH").focus();}
        break;
      case "even":
        edit({ ...p, move: M.balanced(c).move });
        break;
      case "reset":
        edit(M.zero());
        break;
      case "all":
        applyAll(false);
        button("undo").focus();
        break;
      case "undo":
        applyAll(true);
        button("all").focus();
        break;
      case "exception": {
        for (let k = 1; k <= 19; k++) {
          const j = (t + k) % 19;
          if (!rows()[j].current.covered) {
            openMonth(j);
            break;
          }
        }
        break;
      }
      case "csv":
        download("plan-" + band + ".csv", M.csv(rows()));
        break;
      case "note":
        download("decision-" + M.month(t) + ".txt", note());
        break;
    }
  });
  get("Month").addEventListener("change", (e) => {
    t = +e.target.value;
    render();
  });
  for (const id of ["Band", "Range"])
    get(id).addEventListener("change", (e) => {
      band = +e.target.value;
      render();
    });
  get("Move").addEventListener("input", (e) => edit({ ...selected().current.p, move: +e.target.value }));
  for (const id of ["Oven", "Prep"])
    get(id).addEventListener("change", (e) =>
      edit({ ...selected().current.p, [id.toLowerCase()]: e.target.checked }),
    );
  window.storyCapacityTrial = () => {
    if (!ready) return null;
    const { move, oven, prep } = selected().current.p;
    return { move, oven, prep, t, band, month: selected().c.label };
  };
  window.activateNetwork = () => {
    if (ready) return;
    get("Event").tabIndex = -1;
    html(
      "Month",
      rows()
        .map(({ c }) => `<option value="${c.t}">${c.label} · M${c.t}</option>`)
        .join(""),
    );
    html(
      "Timeline",
      [2027, 2028]
        .map(
          (year) =>
            `<div class="nwYear"><h3>${year}</h3><div>${rows()
              .filter(({ c }) => c.label.endsWith(String(year)))
              .map(
                ({ c }) =>
                  `<button data-nw="period" data-n="${c.t}"><span>${c.label.slice(0, 3)}</span><b></b><small>M${c.t}</small></button>`,
              )
              .join("")}</div></div>`,
        )
        .join(""),
    );
    render();
    ready = true;
  };
  if (document.body.dataset.standalone === "network") {
    root.hidden = false;
    window.activateNetwork();
  }
})();
