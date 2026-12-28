(() => {
  "use strict";
  const M = SupplierModel,
    { money, clock, pct } = M,
    root = document.getElementById("suppliersApp");
  const by = (id) => root.querySelector("#sp" + id);
  const put = (id, t) => (by(id).textContent = t);
  const signed = (v) => (v > 0 ? "+" + v : v < 0 ? "−" + Math.abs(v) : "0");
  const plural = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
  const go = (id) => {
    by(id).focus({ preventScroll: true });
    by(id).scrollIntoView({ block: "start" });
  };
  let options = { ...M.defaults },
    shift = M.sample,
    source = "Sample",
    pending,
    rev = 0,
    pick = null,
    selected = [0, 11],
    report;
  function receipt() {
    put("Gate", clock(shift.gate));
    put("Ready", clock(shift.posted));
    put(
      "Source",
      (source === "Case 04" ? "Connected" : source) + " receipt · Ready at " + clock(shift.posted),
    );
    put(
      "Evidence",
      source === "Owner" ?
        `Your door choice · D-07 · ${shift.posted - shift.gate} minutes from gate to shelf. ${shift.missed ? shift.missed + " minutes without cheese at lunch." : "Cheese reached the shelf before you ran out."} The cost comparison uses the prep deadline below.` :
      `${shift.auditId} · D-07 · ${shift.posted - shift.gate} min from gate to posting. By then, the kitchen had logged ${shift.missed} minutes of shortages across all ingredients in Case 04. Each ingredient’s minutes count separately. The purchasing replay below is a separate scenario.`,
    );
    root.querySelector('[data-sp="sample"]').hidden = source === "Sample";
  }
  // Every history starts at zero on the same 0 to -8 kg scale.
  function balancePlot(v) {
    const xs = (j) => 35 + (315 * j) / v.weeks;
    const ys = (balance) => 12 - balance * 6.25;
    const seq = [0, ...v.rows.map((r) => r.balance)];
    const pts = seq.map((val, j) => xs(j) + "," + ys(val)).join(" ");
    return `<div class="spPlot"><div class="fine">Running balance · kg</div>
    <svg role="img" aria-label="${v.name}, cumulative received minus ordered in kilos from ${M.label(v.rows[0].j)} through Dec 19. Starts at zero, then ${seq.slice(1).join(", ")}." viewBox="0 0 360 90">
    ${[0, -4, -8].map((kg) => `<text x="0" y="${ys(kg) + 4}">${signed(kg)}</text><path stroke="#c6cdbf" d="M35 ${ys(kg)}H350" stroke-dasharray="${kg === 0 ? "0" : "3 3"}"/>`).join("")}
    <polyline fill="none" stroke="#31503c" stroke-width="2" points="${pts}"/>
    ${seq.map((kg, j) => `<circle fill="${j && kg < seq[j - 1] ? "#b63e2b" : "#31503c"}" cx="${xs(j)}" cy="${ys(kg)}" r="3.5"/>`).join("")}
    <text x="35" y="84">Start</text><text x="350" y="84" text-anchor="end">Dec 19</text>
    </svg></div>`;
  }
  function card(v) {
    return `<article>
    <div class="spRow"><h3>${v.name}</h3><span class="fine">${money(v.unit)}/kg</span></div>
    ${[
      ["On time", "onTime"],
      ["In full", "full"],
      ["On time, in full", "otif"],
    ]
      .map(([label, key]) => {
        const percent = pct(v[key], v.weeks);
        return `<div class="spMetric ${key === "otif" ? "spOTIF" : ""}"><div class="spRow"><span>${label} <small>${v[key]}/${v.weeks}</small></span><b>${percent}</b></div><div class="spTrack" aria-hidden="true"><div style="width:${percent}"></div></div></div>`;
      })
      .join("")}
    <div class="spRow spTotals"><span>${v.received} of ${v.ordered} kg received</span><strong>${signed(v.net)} kg net</strong></div>
    <div class="fine">${plural(v.counts, "short order")} · ${v.short} kg missing · ${v.longest > 1 ? v.longest + " short in a row" : v.counts === 0 ? "No shortages" : "No consecutive shortages"}</div>
    ${balancePlot(v)}
   </article>`;
  }
  function score() {
    const {
        vendors: [a, b],
      } = report,
      n = a.weeks;
    root
      .querySelectorAll('[data-sp="pick"]')
      .forEach((btn) => btn.setAttribute("aria-pressed", pick === +btn.dataset.i));
    const lead =
      a.onTime === b.onTime
        ? `Both vans were on time ${a.onTime} times.`
        : `${a.onTime > b.onTime ? a.name : b.name} led on punctuality, ${Math.max(a.onTime, b.onTime)} to ${Math.min(a.onTime, b.onTime)}.`;
    put(
      "Read",
      (pick === null ? "" : "You picked " + report.vendors[pick].name + ". ") +
        lead +
        ` Count only orders that arrived on time and in full (OTIF), and Bell Meadow leads ${b.otif} to ${a.otif}.`,
    );
    by("Score").innerHTML = card(a) + card(b);
    put(
      "Basis",
      `${M.label(12 - n)} – Dec 19, 2026 · ${n} comparable orders per dairy. Each order calls for 8 kg by 8:00 AM. OTIF requires both a timely gate scan and at least 8 kg on the same order.`,
    );
    const extra = a.net + a.short;
    put(
      "Balance",
      extra
        ? `Clover’s ${extra} extra kg on Oct 24 bring its net shortage down to ${-a.net} kg. But that surplus couldn’t help the cook on Oct 10. Add up the short orders individually and the kitchen was missing ${a.short} kg across ${a.counts} Saturdays.`
        : `Clover came up short on ${a.counts} of these ${n} Saturdays, including the last two. Bell Meadow missed ${b.short} kg across ${plural(b.counts, "order")}. Change the window to twelve Saturdays to see how one overdelivery affects the balance.`,
    );
  }
  function orders() {
    by("Orders").innerHTML =
      report.vendors
        .map(
          (v) => `<div class="spHistory">
    <b>${v.name}</b><div class="spDays" style="--cols:${v.weeks}">${v.rows
      .map((r) => {
        const text = r.onTime
          ? r.full
            ? r.delta
              ? "Extra"
              : "Full"
            : "Short"
          : r.full
            ? "Late"
            : "Late + short";
        return `<button data-sp="order" data-i="${v.i}" data-j="${r.j}" class="${r.otif ? (r.delta ? "spExtra" : "") : "spMiss"}" aria-label="${v.name}, ${M.label(r.j)}, ${r.onTime ? "on time" : "late"}, ${r.received} of 8 kg received, balance ${signed(r.balance)} kg">
      <span>${M.label(r.j)}</span><b>${signed(r.delta)} kg</b><span>${text}</span></button>`;
      })
      .join("")}</div></div>`,
        )
        .join("") +
      `<div class="fine">Each tile shows received minus ordered. Both balances start at zero for the selected period.</div>`;
    detail();
  }
  function detail() {
    const [i, j] = selected,
      v = report.vendors[i],
      r = v.rows.find((x) => x.j === j);
    root
      .querySelectorAll('[data-sp="order"]')
      .forEach((btn) => btn.setAttribute("aria-pressed", i === +btn.dataset.i && j === +btn.dataset.j));
    by("Detail").innerHTML =
      `<div class="spRow"><b>${v.name} · ${M.label(j)}</b><span class="spMono">${r.id} / ${r.onTime ? "On time" : "Late"} · ${r.full ? "In full" : "Short"}</span></div>
   <dl>${[
     ["Gate scan", clock(r.gate)],
     ["Ready", clock(r.posted)],
     ["Received", r.received + " of " + r.ordered + " kg"],
     ["This order", signed(r.delta) + " kg"],
     ["Running balance", signed(r.balance) + " kg"],
     ["Local pickup", r.backup + " kg"],
   ]
     .map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`)
     .join("")}</dl>
   <div class="fine">${r.posted > options.cutoff ? `The van’s load missed the ${clock(options.cutoff)} prep deadline. The kitchen needs all 8 kg locally.` : r.delta > 0 ? `Only 8 kg count toward this order. The extra ${r.delta} kg increase the balance but cannot repair a previous shortage.` : r.short ? `The kitchen needs another ${r.short} kg by ${clock(options.cutoff)}. A separate trip costs ${money(options.fee)} before buying the cheese.` : r.onTime ? "The kitchen has all four cases in time for prep." : "The van was late. All four cases were still ready in time for prep."} Modeled cost · ${money(r.charge)}.</div>`;
  }
  function advice() {
    const {
      vendors: [a, b],
      winner,
      tie,
      delta,
    } = report;
    const result =
      winner === null
        ? `A tie at ${money(a.total)} each.`
        : `${report.vendors[winner].name} costs ${money(Math.abs(delta))} less.`;
    const fewer = a.trips > b.trips ? b : a,
      more = fewer === b ? a : b;
    let threshold;
    if (tie === null)
      threshold = `Both dairies require ${plural(a.trips, "pickup")}. Changing the pickup fee alone cannot change the ranking.`;
    else if (tie < 0 || tie > 3000)
      threshold = `${report.vendors[winner].name} stays cheaper across the $0 to $30 pickup range.`;
    else
      threshold = `The break-even fee is ${Number.isInteger(tie) ? "" : "about "}${money(Math.round(tie))} per pickup. ${fewer.name} costs less above that point${tie <= 0 ? "." : ", " + more.name + " below it."}`;
    const pre =
      pick === null
        ? ""
        : winner === null
          ? "You chose " + report.vendors[pick].name + ". "
          : pick === winner
            ? "Your first choice holds up on cost. "
            : "Including local pickups changes the case for your first choice. ";
    const call =
      winner === 0
        ? "Try Clover for four Saturdays if a local pickup is dependable. Keep Bell Meadow as backup and reopen the decision after any repeat shortage."
        : "Try Bell Meadow for four Saturdays. Ask Clover to check case counts before dispatch. Revisit the decision with actual pickup costs and a fresh OTIF score.";
    const reason = `${pre}Clover needed ${plural(a.trips, "pickup")} for ${a.backup} kg. Bell Meadow needed ${plural(b.trips, "pickup")} for ${b.backup} kg. ${winner === null ? "Bell Meadow has the stronger OTIF record. " : ""}${call}`;
    return { result, threshold, reason };
  }
  function costs() {
    const s = options,
      { vendors } = report,
      latest = vendors[0].rows.at(-1);
    for (const k of ["Fee", "Spot"]) {
      const amount = money(s[k.toLowerCase()]);
      put(k + "Out", amount);
      by(k).setAttribute("aria-valuetext", amount);
    }
    put(
      "Prep",
      `Dec 19 · Dairy ready at ${clock(shift.posted)}. ${latest.used ? `Buy the missing ${latest.backup} kg locally.` : "The 6 kg became available too late for prep. Buy all 8 kg locally."} Changing prep leaves the 8 AM supplier promise intact.`,
    );
    by("Costs").innerHTML =
      `<thead><tr><th scope="col">${s.weeks} Saturdays</th>${vendors.map((v) => `<th scope="col">${v.name}</th>`).join("")}</tr></thead><tbody>${[
        ["Quoted total", (v) => money(v.deal)],
        ["Dairy kilos used", (v) => v.used + " kg"],
        ["Paid to dairy", (v) => money(v.used * v.unit)],
        ["Local purchase", (v) => v.backup + " kg"],
        ["Local cheese", (v) => money(v.backup * s.spot)],
        ["Pickup fees", (v) => v.trips + " × " + money(s.fee)],
        ["Modeled total", (v) => money(v.total)],
      ]
        .map(
          ([key, get]) =>
            `<tr><th scope="row">${key}</th>${vendors.map((v) => `<td>${get(v)}</td>`).join("")}</tr>`,
        )
        .join("")}</tbody>`;
    const { result, threshold, reason } = advice();
    put("Fast", result);
    by("Advice").innerHTML =
      `<div class="eyebrow">Sourcing recommendation · ${s.weeks}-week replay</div><h3>${result}</h3><p>Dec 19 · Cheese ready at ${clock(shift.posted)} · Prep deadline ${clock(s.cutoff)}.</p><p>${reason}</p><p>${threshold}</p>`;
  }
  function note() {
    const s = options,
      { result, threshold, reason } = advice();
    return [
      "LAST SLICE PIZZERIA / PURCHASING NOTE",
      "Fictional scenario · Mozzarella · 8 kg per Saturday",
      M.label(12 - s.weeks) + " – Dec 19, 2026 · " + s.weeks + " matched Saturdays per supplier",
      pick === null ? "No initial choice recorded." : "Initial choice · " + report.vendors[pick].name,
      "",
      result,
      reason,
      threshold,
      "",
      ...report.vendors.map((v) =>
        [
          v.name + " · " + money(v.unit) + "/kg",
          `Gate by 8 AM ${v.onTime}/${v.weeks} · In full ${v.full}/${v.weeks} · OTIF ${v.otif}/${v.weeks} (${pct(v.otif, v.weeks)})`,
          `${v.received} of ${v.ordered} kg received · ${signed(v.net)} kg net · ${v.short} kg missing on ${plural(v.counts, "order")}`,
          `${money(v.deal)} quoted · ${v.used} kg from dairy + ${v.backup} kg local + ${plural(v.trips, "pickup")} = ${money(v.total)} modeled`,
          "",
        ].join("\n"),
      ),
      `Assumptions · Ready by ${clock(s.cutoff)} · ${money(s.spot)}/kg locally + ${money(s.fee)}/trip`,
      by("Costs").nextElementSibling.textContent,
      `Clover DEMO-01 · ${source} · ${shift.auditId} · gate ${clock(shift.gate)} · ready ${clock(shift.posted)} · ${shift.received} of 8 kg.`,
      "Review after four Saturdays. Record gate time, case count, ready time, pickup expense and any unmet orders.",
    ].join("\n");
  }
  function save(name, type, data) {
    const a = document.createElement("a");
    a.download = "Last-Slice-05-" + name;
    a.href = URL.createObjectURL(new Blob([data], { type: type + ";charset=utf-8" }));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  function render() {
    report = M.compare(options, shift);
    receipt();
    score();
    orders();
    costs();
    for (const id of ["Weeks", "Fee", "Spot", "Cutoff"])
      by(id).value = String(options[id.toLowerCase()]);
  }
  function cancel(message = "") {
    ++rev;
    pending = null;
    by("Pending").hidden = true;
    put("Message", message);
  }
  function replace(row, kind) {
    shift = row;
    source = kind;
    selected = [0, 11];
    cancel(kind + " receipt loaded. Dec 19 appears once in Clover’s history.");
    render();
  }
  by("File").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    by("Import").open = true;
    cancel("Reading shift log…");
    const current = rev;
    try {
      if (f.size > 16384) throw Error("Use a Case 04 shift log up to 16 KB.");
      const raw = await f.text();
      if (current !== rev) return;
      pending = SupplierLog.parse(raw);
      put(
        "Message",
        `${pending.auditId} · 6 of 8 kg · Gate ${clock(pending.gate)} · Ready ${clock(pending.posted)}. Replace the Dec 19 receipt?`,
      );
      by("Pending").hidden = false;
      root.querySelector('[data-sp="apply"]').focus();
    } catch (err) {
      if (current === rev) cancel(err.message + " Your current receipt is unchanged.");
    }
  });
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sp]");
    if (!b) return;
    const { sp, i, j } = b.dataset;
    switch (sp) {
      case "pick":
        pick = +i;
        score();
        costs();
        go("Compare");
        break;
      case "score":
        go("Compare");
        break;
      case "price-now":
      case "next":
        if (window.innerWidth <= 840) {
          by("Fee").focus({ preventScroll: true });
          by("Fast").scrollIntoView({ block: "start" });
        } else go("Buy");
        break;
      case "top":
        go("Hero");
        break;
      case "order":
        selected = [+i, +j];
        detail();
        if (window.innerWidth <= 840 && e.detail > 0) by("Detail").scrollIntoView({ block: "nearest" });
        break;
      case "history": {
        const active = by("Orders").querySelector('[aria-pressed="true"]');
        active.focus({ preventScroll: true });
        active.scrollIntoView({ block: "center" });
        break;
      }
      case "import":
        by("Import").open = true;
        root.querySelector('[data-sp="file"]').focus();
        by("Import").scrollIntoView();
        break;
      case "file":
        by("File").click();
        break;
      case "cancel":
        cancel("Current receipt kept.");
        break;
      case "apply":
        if (pending) replace(pending, "Imported");
        by("Import").querySelector("summary").focus();
        break;
      case "sample":
        replace(M.sample, "Sample");
        break;
      case "reset":
        options = { ...M.defaults };
        selected = [0, 11];
        render();
        break;
      case "csv":
        save("orders.csv", "text/csv", M.csv(report));
        break;
      case "note":
        save("purchasing-note.txt", "text/plain", note());
        break;
    }
  });
  by("Weeks").addEventListener("change", (e) => {
    options.weeks = +e.target.value;
    if (selected[1] < 12 - options.weeks) selected = [0, 11];
    render();
  });
  for (const k of ["Fee", "Spot", "Cutoff"])
    by(k).addEventListener("input", (e) => {
      options[k.toLowerCase()] = +e.target.value;
      report = M.compare(options, shift);
      detail();
      costs();
    });
  // Keep a story comparison on its own browser history entry. Never copy
  // a shift log, an imported receipt or personal input to a shareable URL.
  function remember() {
    if (location.hash !== "#suppliers" || !window.storyDoor || !report) return;
    const dairyTrial = source === "Owner" || source === "Sample"
      ? { gate: shift.gate, posted: shift.posted, sample: source === "Sample", pick, options }
      : null;
    history.replaceState({ ...history.state, dairyTrial }, "");
  }
  function restore() {
    const saved = history.state?.dairyTrial;
    if (!saved || !window.storyDoor || ![null, 0, 1].includes(saved.pick)) return;
    const { gate, posted, sample, options: settings } = saved;
    if (![705, 735].includes(gate) || ![720, 750].includes(posted)) return;
    const receipt = sample ? M.sample : window.storyDoor.receipt(posted === 720 ? 0 : 1, gate - 705);
    if (receipt.gate !== gate || receipt.posted !== posted) return;
    const { weeks, cutoff, fee, spot } = settings || {};
    const savedOptions = { weeks, cutoff, fee, spot };
    try {
      M.compare(savedOptions, receipt);
    } catch {
      return;
    }
    shift = receipt;
    source = sample ? "Sample" : "Owner";
    options = savedOptions;
    pick = saved.pick;
  }
  root.addEventListener("change", remember);
  root.addEventListener("click", (event) => {
    if (event.target.closest('[data-sp="pick"],[data-sp="reset"],[data-sp="sample"],[data-sp="apply"]')) remember();
  });
  window.storySupplier = {
    trial() {
      return report ? { ...options, pick, shift, source, pending: !!pending } : null;
    },
    use(choice, fee, receipt) {
      pick = choice;
      options = { ...M.defaults, fee };
      replace(receipt, receipt === M.sample ? "Sample" : "Owner");
      by("Import").open = false;
      remember();
      go(choice === null ? "Hero" : "Compare");
    },
  };
  window.activateSuppliers = () => {
    if (!report) {
      restore();
      render();
    }
    remember();
  };
  window.openSuppliers = (raw) => {
    try {
      replace(SupplierLog.parse(raw), "Case 04");
      by("Import").open = false;
    } catch (err) {
      window.activateSuppliers();
      cancel(err.message + " Current receipt kept.");
      by("Import").open = true;
    }
    location.hash = "suppliers";
  };
  if (document.body.dataset.standalone === "suppliers") {
    root.hidden = false;
    window.activateSuppliers();
  }
})();
