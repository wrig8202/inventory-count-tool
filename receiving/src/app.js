(() => {
  "use strict";
  const R = Receiving,
    K = Kitchen,
    L = R.loads,
    C = R.clock;
  const original = "BUILTIN_OPENING";
  const root = document.getElementById("bay"),
    $ = (id) => document.getElementById("bay" + id);
  const format = (x) => K.fmt(x) + " kg",
    signed = (x) => (x > 0 ? "+" : "") + format(x);
  const button = (act, label, style = "") =>
    `<button class="button ${style}" data-b="${act}">${label}</button>`;
  const actLink = (act, label) => `<button class="bText" data-b="${act}">${label}</button>`;
  const go = (el) => {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "start" });
  };
  let replay = null,
    timer = null;
  let s = R.create(original),
    raw = original,
    selection = null,
    back = "",
    pending = null,
    job = 0;
  function reset(data, hash = "") {
    const fresh = R.create(data);
    s = fresh;
    raw = data;
    selection = null;
    back = hash;
    pending = null;
    job++;
    $("Notice").textContent = "";
    $("Plan").hidden = true;
    $("Back").hidden = !hash;
    if (hash) $("Back").href = hash;
    render();
  }
  function download(name, text) {
    const href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
  function drawPlan() {
    if (selection === null || s.stage !== "plan") {
      $("Plan").hidden = true;
      return;
    }
    const plans = [R.compare(s, 0), R.compare(s, 1)],
      rec = R.counsel(s),
      best = plans[rec];
    const deadline = R.kitchen(s, [], R.start)[0].deadline;
    const tied = plans[0].mins === plans[1].mins;
    const title = tied
      ? "Same lunch risk. <em>Use the door.</em>"
      : rec === 0
        ? "The wait buys <em>" + (plans[1].mins - plans[0].mins) + " minutes.</em>"
        : "Flour goes <em>first.</em>";
    const end = Math.max(
        ...plans.map((p) => p.order[2].end),
        deadline && deadline <= 840 ? deadline : 0,
      ),
      pct = (m) => (100 * (m - R.start)) / (end - R.start);
    const guide = deadline && deadline >= R.start && deadline <= end;
    $("Plan").hidden = false;
    $("Plan").innerHTML =
      `<div class="bRow"><div class="eyebrow">01 / Compare the two queues</div>${actLink("intro", "Change first choice")}</div>
 <h2>${title}</h2><p>${tied ? "Both schedules leave the same number of minutes uncovered. Give the waiting driver the door." : `${L[rec].item} first has the smaller lunch gap. ${deadline !== null ? "Without a receipt, Saturday’s first mozzarella shortage starts at " + C(deadline) + "." : ""}`} ${best.mins ? "Both schedules leave a gap. Ask the kitchen about a local pickup now." : ""}</p>
 <div class="bRow bDelay"><strong>Dairy arrival</strong><div role="group" aria-label="Dairy ETA">${[0, 15, 30, 45, 60].map((v) => `<button data-b="delay" data-n="${v}" aria-pressed="${v === s.delay}">${C(705 + v)}</button>`).join("")}</div></div>
 <div class="bSchedules">
 ${plans
   .map(
     (
       plan,
       i,
     ) => `<div class="bQueue"><div><b>${i ? "Flour" : "Dairy"} first</b><small>${selection === i ? "Your choice" : "Alternative"}</small></div>
 <div class="bLane" aria-label="${plan.order.map((r) => L[r.i].item + " " + C(r.begin) + " to " + C(r.end)).join(", ")}">
 ${plan.order.map((r) => `<span class="bVan${r.i}" style="left:${pct(r.begin)}%;width:${pct(r.end) - pct(r.begin)}%" title="${L[r.i].item} · ${C(r.begin)} – ${C(r.end)}">${L[r.i].id}</span>`).join("")}
 ${guide ? `<i style="left:${pct(deadline)}%"></i>` : ""}</div>
 <div><b class="${plan.mins ? "bRed" : ""}">${plan.mins ? plan.mins + " min gap" : "Lunch covered"}</b><small>Dairy ready ${C(plan.cheese)}</small></div></div>`,
   )
   .join("")}
 </div><p class="fine">${C(R.start)} to ${C(end)} · D-07 dairy · F-12 flour · R-08 sauce · Stripes show idle time.${guide ? " The red line marks the mozzarella shortage at " + C(deadline) + "." : ""} The sauce van goes last after its ID check. Gaps sum missed minutes across ingredients at lunch.</p>
 <div class="actions">${button("run", "Run " + (selection ? "flour" : "dairy") + " first", "red")}${button("switch", "Choose " + (selection ? "dairy" : "flour") + " instead", "light")}</div>`;
  }
  function action(s) {
    const i = s.queue[0],
      l = L[i],
      at = R.eta(s, 0);
    if (s.stage === "plan")
      return [
        "Who gets the door?",
        "Compare the two sequences against lunch demand.",
        button("flour", "Flour first", "light") + button("dairy", "Dairy first"),
      ];
    if (s.stage === "done")
      return [
        "Door clear",
        "All three receipts are posted. Flag the short dairy delivery for follow-up.",
        button("log", "Save shift log") + button("reset", "Try another order", "light"),
      ];
    if (s.stage === "wait")
      return [
        "Door reserved for D-07",
        `The driver is ${at - s.now} minutes away. Advancing to the gate scan adds no stock.`,
        button("arrive", "Advance to " + C(at)),
      ];
    if (s.stage === "hold")
      return [
        "Hold R-08",
        "The van ID differs from the manifest. Check the dispatch correction before opening the door.",
        button("verify", "Check vehicle ID"),
      ];
    if (s.stage === "ready")
      return [
        "Bring " + l.id + " to the door",
        l.supplier + " · " + l.item + " · " + l.duration + " minutes to unload.",
        button("start", "Start unloading"),
      ];
    if (s.stage === "unload")
      return [
        l.id + " is unloading",
        "No stock has been credited. Finish the unload and check the physical tally.",
        button("finish", "Finish at " + C(s.now + l.duration)),
      ];
    return [
      "Count " + l.id + " before posting",
      l.ref + " lists " + format(l.expected) + ". Each " + l.unit + " weighs " + format(l.pack) + ".",
      `<div class="bTally"><b>On the mat</b> ${Array.from({ length: l.actual / l.pack }, (_, j) => `<span>${l.unit} ${j + 1}</span>`).join("")}</div><form id="bayCount"><label>Packages counted <input aria-label="Packages counted" type="number" min="0" max="99" step="1" required></label><button class="button">Confirm receipt</button></form><div id="bayError" role="alert"></div>`,
    ];
  }
  function board() {
    const rows = R.kitchen(s),
      statuses = L.map((_, i) => R.stage(s, i)),
      outside = L.map((_, i) => i).filter((i) => ["ID check", "On site"].includes(statuses[i]));
    const incoming = L.map((_, i) => i).filter((i) => statuses[i] === "In transit"),
      busy = statuses.findIndex((x) => ["Unloading", "Count ready"].includes(x));
    const hot = rows
      .map((r, i) => ({ ...r, i }))
      .filter((r) => r.hot)
      .sort((a, b) => a.dos - b.dos);
    const [title, detail, controls] = action(s);
    const labels = [
      "Dairy gets the door",
      "Gate scan received",
      "Unload in progress",
      "Three cases counted",
      "Dairy posted short",
      "Flour unloading",
      "Four bags counted",
      "Flour posted",
      "Vehicle ID corrected",
      "Sauce unloading",
      "Four tubs counted",
      "All receipts posted",
    ];
    if (replay)
      $("Frame").textContent = replay.index + 1 + " / " + labels.length + " · " + labels[replay.index];
    const manifest = (i) =>
      `<div class="bLoad"><div><b>${L[i].id} · ${statuses[i] === "ID check" ? "Check ID" : L[i].item}</b><small>${statuses[i] === "ID check" ? "Manifest R-03" : L[i].ref + " · " + format(L[i].expected) + " ordered"}</small></div><div>${statuses[i] === "ID check" ? (replay ? "On hold" : actLink("verify", "Verify")) : statuses[i] === "In transit" ? "ETA " + C(R.eta(s, i)) : C(R.eta(s, i))}<small>${statuses[i] === "On site" ? s.now - R.eta(s, i) + " min waiting" : statuses[i]}</small></div></div>`;
    const focus = hot
      .map((r) => {
        const i = r.i,
          l = L[i],
          st = statuses[i];
        let msg =
          st === "In transit"
            ? "Next in · " + l.id + " at " + C(R.eta(s, i))
            : st === "ID check"
              ? "Verify R-08 before assigning stock"
              : st === "Received"
                ? "Receipt posted · check next supply"
                : st === "On site"
                  ? "On site · " + l.id
                  : st + " · " + l.id;
        return `<div><b>${l.item} · ${r.dos.toFixed(2)} days</b><span>${msg}</span><small>${format(r.stock)} usable · ${format(r.demand)} daily${r.deadline !== null && r.deadline >= s.now ? " · Gap at " + C(r.deadline) : ""}</small></div>`;
      })
      .join("");
    const counts = [incoming.length, outside.length, Number(busy >= 0), s.posted.length];
    const posted = s.posted.find((r) => r.i === 0);
    const supplierReview = window.openSuppliers
      ? button("suppliers", "Review Clover Dairy in Case 05")
      : '<a class="button" href="../suppliers/index.html">Open Case 05</a><span class="fine">Save the shift log CSV and import it in Case 05 to review this delivery.</span>';
    const totalMiss = rows.reduce((a, r) => a + r.missed, 0);
    const complete = s.stage === "done";
    const scenario = complete ? s.events.find((e) => e.what === "First choice").i : null;
    const other = complete ? R.compare(s, 1 - scenario) : null;
    const finalGap = complete ? R.kitchen(s, s.posted, 840).reduce((a, r) => a + r.missed, 0) : null;
    $("Display").innerHTML =
      `<div class="bTop"><div><b>Last Slice</b> &nbsp; / &nbsp; DOOR 01</div><div>SIMULATED SAT &nbsp; <b>${C(s.now)}</b></div></div>
 <div class="bHot ${hot.length ? "" : "bOK"}"><strong>${hot.length ? "HOT · " + hot.length : "COVERED"}</strong>${focus || "<div><b>No ingredient below one day of demand.</b><span>Continue the receiving checks.</span></div>"}</div>
 <div class="bPipe">${counts.map((n, i) => `<div><b>${n}</b>${["In transit", "Waiting", "At door", "Received"][i]}</div>`).join("")}</div>
 <div class="bPanels"><article><h3>Next inbound</h3>${incoming.map(manifest).join("") || "<p>No vans in transit.</p>"}<h4>At the door</h4>${busy >= 0 ? manifest(busy) : `<p>${s.stage === "wait" ? "Reserved · D-07" : "Door clear"}</p>`}</article>
 <article><h3>Kitchen coverage</h3>${rows.map((r, i) => `<div class="bLoad"><div><b>${L[i].item}</b><small>${format(r.stock)} usable</small></div><b class="${r.hot ? "bRed" : ""}">${r.dos === null ? "No demand" : r.dos.toFixed(2) + " d"}</b></div>`).join("")}</article>
 <article><h3>Vans on site</h3>${outside.map(manifest).join("") || "<p>Yard clear.</p>"}<h4>Reported outside</h4><p>${
   outside
     .filter((i) => i !== 2 || s.verified)
     .map((i) => L[i].item + " " + format(L[i].expected))
     .join(" · ") || "No verified loads"
 }${s.verified ? "" : " · Partial, 1 ID unresolved"}</p></article></div>
 <div class="bAction"><div><div class="eyebrow">${s.stage === "done" ? "Shift handoff" : "Receiver’s next move"}</div><h3>${title}</h3><p>${detail}</p></div><div class="bControls">${replay ? "<b>Sample · " + labels[replay.index] + "</b>" : controls}</div></div>
 <div class="bFoot"><span>${s.count.auditId} · HOT below 1 day · Modeled stock</span><span>${totalMiss} min of unmet demand so far · ${s.posted.length} of 3 posted</span></div>
 ${
   s.posted.length && !replay
     ? `<div class="bReceipt">${
         complete
           ? `<h3>What did your choice protect?</h3><p>With the actual quantities received, your schedule leaves <b>${finalGap} minutes</b> of ingredient shortages at lunch. The alternative would leave <b>${R.kitchen(
               s,
               other.order.map((r) => ({ ...r, kg: L[r.i].actual })),
               840,
             ).reduce(
               (a, r) => a + r.missed,
               0,
             )} minutes</b> at the same ETA. A later delivery can’t recover an order already missed.</p>`
           : ""
       }<h3>Receiving log</h3>${s.posted.map((r) => `<div class="bLoad"><div><b>${C(r.end)} · ${L[r.i].item}</b><small>${L[r.i].ref} · ${format(L[r.i].expected)} ordered</small></div><div><b>${format(r.kg)} received</b><small class="${r.kg !== L[r.i].expected ? "bRed" : ""}">${r.kg === L[r.i].expected ? "Matched" : signed(r.kg - L[r.i].expected) + " · Follow up"}</small></div></div>`).join("")}
 ${posted ? `<p><b>${rows[0].missed ? rows[0].missed + " minutes without mozzarella so far." : "No mozzarella gap so far."}</b> The driver brought three cases against four ordered. Was this the only time Clover Dairy fell short?</p><div class="actions">${supplierReview}</div>` : ""}
 <div class="bLinks">${actLink("log", "Shift log CSV")}${posted ? actLink("delivery", "Case 02 receipt CSV") + actLink("opening", "Matching opening CSV") : ""}</div>
 ${posted ? '<p class="fine">The Case 02 file carries quantity and the original 8 AM due time. Use the shift log for actual receipt times and service impact.</p>' : ""}</div>`
     : ""
 }`;
  }
  function render() {
    $("Back").hidden = !back;
    if (back) $("Back").href = back;
    $("Source").textContent =
      (raw === original ? "Fictional case" : "Case 01 · " + s.count.auditId) +
      " · Simulated shift · About 3 minutes";
    $("ETA").textContent = C(R.eta(s, 0));
    const morning = R.kitchen(s, [], R.start);
    const risk = morning
      .map((r, i) => ({ ...r, i }))
      .filter((r) => r.deadline !== null)
      .sort((a, b) => a.deadline - b.deadline)[0];
    $("Call").textContent = risk
      ? "First gap without deliveries · " + L[risk.i].item + " at " + C(risk.deadline)
      : "Kitchen covered through dinner";
    $("Question").textContent =
      s.stage === "plan" ? "Which van gets the door first?" : "Your shift is underway.";
    $("Intro").querySelector(".actions").hidden = s.stage !== "plan";
    drawPlan();
    board();
  }
  function dialog(title, detail, html) {
    $("Prompt").innerHTML = `<h3 id="bayTitle">${title}</h3><p></p><div class="actions">${html}</div>`;
    $("Prompt").querySelector("p").textContent = detail;
    $("Modal").showModal();
  }
  // A TV replay holds an independent sequence of snapshots. It cannot post to the working shift.
  function beginReplay() {
    ++job;
    const steps = [
      ["choose", 0],
      ["arrive"],
      ["start"],
      ["finish"],
      ["confirm", 3],
      ["start"],
      ["finish"],
      ["confirm", 4],
      ["verify", "R-08"],
      ["start"],
      ["finish"],
      ["confirm", 4],
    ];
    let sample = R.create(original);
    const frames = steps.map(([op, value]) => (sample = R.step(sample, op, value)));
    replay = { saved: s, frames, index: 0, tally: $("Count")?.querySelector("input").value };
    s = frames[0];
    $("Playback").hidden = false;
    root.classList.add("watching");
    tv(true);
    board();
    play(true);
    $("Playback").querySelector("button").focus();
  }
  function advance() {
    if (!replay) return;
    replay.index = (replay.index + 1) % replay.frames.length;
    s = replay.frames[replay.index];
    board();
  }
  function play(on) {
    clearInterval(timer);
    timer = on ? setInterval(advance, 5000) : null;
    $("Playback").querySelector("button").textContent = on ? "Pause" : "Play";
  }
  function endReplay() {
    if (!replay) return;
    play(false);
    const tally = replay.tally;
    s = replay.saved;
    replay = null;
    $("Playback").hidden = true;
    root.classList.remove("watching");
    board();
    if (tally && $("Count")) $("Count").querySelector("input").value = tally;
  }
  function tv(on) {
    if (!on) endReplay();
    root.classList.toggle("wall", on);
    document.body.classList.toggle("bayTV", on);
    $("TV").textContent = on ? "Exit TV view" : "TV view";
    if (on) $("Board").scrollTop = 0;
    else if (!root.hidden) go($("Board"));
  }
  function progress(act, n) {
    const draft = $("Count")?.querySelector("input").value;
    s = R.step(s, act, n);
    render();
    const el = $("Display").querySelector(".bControls input,.bControls button");
    if (act === "verify" && draft && $("Count")) $("Count").querySelector("input").value = draft;
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "nearest" });
    }
  }
  root.addEventListener("submit", (e) => {
    if (e.target.id !== "bayCount") return;
    e.preventDefault();
    try {
      progress("confirm", e.target.querySelector("input").valueAsNumber);
    } catch (err) {
      $("Error").textContent = err.message;
    }
  });
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-b]");
    if (!b) return;
    const a = b.dataset.b;
    switch (a) {
      case "watch":
        beginReplay();
        break;
      case "pause":
        play(!timer);
        break;
      case "forward":
        play(false);
        advance();
        break;
      case "stop":
        tv(false);
        $("Watch").focus({ preventScroll: true });
        break;
      case "intro":
        go($("Intro"));
        break;
      case "board":
        go($("Board"));
        break;
      case "flour":
      case "dairy":
      case "switch":
        if (root.classList.contains("wall")) tv(false);
        selection = a === "switch" ? 1 - selection : Number(a === "flour");
        drawPlan();
        go($("Plan"));
        break;
      case "delay":
        s = R.step(s, "delay", +b.dataset.n);
        render();
        $("Plan").querySelector("[aria-pressed=true]").focus({ preventScroll: true });
        break;
      case "run":
        s = R.step(s, "choose", selection);
        render();
        go($("Board"));
        break;
      case "verify":
        dialog(
          "Check the van ID",
          "The gate scanned R-08. Order PO-301 lists R-03. Dispatch confirms a van swap and issues a corrected manifest for R-08 with four tubs of sauce. Which ID matches the scan?",
          button("wrong", "R-03", "light") + button("match", "R-08"),
        );
        break;
      case "wrong":
        $("Prompt").querySelector("p").textContent =
          "R-03 is the original van. The gate and corrected manifest both show R-08. The load stays on hold.";
        break;
      case "match":
        $("Modal").close();
        progress("verify", "R-08");
        break;
      case "tv":
        tv(!root.classList.contains("wall"));
        break;
      case "cancel":
        $("Modal").close();
        pending = null;
        break;
      case "reset":
        dialog(
          "Restart the shift?",
          "This clears the receiving log and returns to 11:30 AM. The opening count stays unchanged.",
          button("restart", "Restart shift", "red") +
            (raw !== original ? button("sample", "Restore sample", "light") : ""),
        );
        break;
      case "restart":
      case "sample":
        $("Modal").close();
        if (root.classList.contains("wall")) tv(false);
        if (a === "restart") reset(raw, back);
        else reset(original);
        go($("Intro"));
        break;
      case "import":
        $("Input").click();
        break;
      case "use":
        $("Modal").close();
        reset(pending);
        go($("Intro"));
        break;
      case "suppliers":
        if (!replay && s.posted.some((r) => r.i === 0) && window.openSuppliers)
          window.openSuppliers(R.log(s));
        break;
      case "log":
        download("Last-Slice-Saturday-log.csv", R.log(s));
        break;
      case "delivery":
        download("Last-Slice-DEMO-01.csv", R.delivery(s));
        break;
      case "opening":
        download("Last-Slice-Friday-opening.csv", raw);
        break;
      default:
        progress(a);
    }
  });
  $("Input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const current = ++job;
    try {
      if (file.size > 524288) throw Error("Use one Case 01 v2 count under 512 KB.");
      const text = await file.text();
      if (current !== job || root.hidden) return;
      if (replay || $("Modal").open) return;
      const c = R.create(text).count;
      pending = text;
      dialog(
        "Start a new simulation?",
        c.auditId +
          " · " +
          c.values.map((r, i) => L[i].item + " " + format(r.stock)).join(" · ") +
          ". This replaces the current shift and log. The Friday rush, pickup and Saturday deliveries stay fictional. Use demo data only.",
        button("use", "Use this count"),
      );
    } catch (err) {
      dialog("Shift unchanged", err.message, "");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("Modal").open && root.classList.contains("wall")) tv(false);
  });
  window.addEventListener("hashchange", () => {
    if (root.hidden) {
      if (root.classList.contains("wall")) tv(false);
      $("Modal").close();
    }
  });
  window.openReceiving = (data, hash) => {
    if (
      data !== raw &&
      s.events.length &&
      !confirm(
        "Replace the current receiving shift with this opening count? Export the shift log first if needed.",
      )
    )
      return;
    if (data !== raw) reset(data, hash);
    else back = hash;
    location.hash = "receiving";
  };
  // Reuse the door model without changing a live unloading shift.
  window.storyDoor = {
    receipt(first, delay) {
      const plan = R.step(R.create(original), "delay", delay);
      const load = L[0], gate = R.eta(plan, 0);
      const posted = R.schedule(plan, first).find((r) => r.i === 0).end;
      const missed = R.kitchen(plan, [], posted)[0].missed;
      return { auditId: "LS-Story-04", gate, posted, ordered: load.expected, received: load.actual, missed };
    },
    trial() {
      if (raw !== original) return { label: "imported shift" };
      if (s.stage !== "plan" || s.events.length) return { label: "shift in progress" };
      if (selection === null) return null;
      return { first: selection, delay: s.delay, label: (selection ? "flour" : "dairy") + " first · " + C(R.eta(s, 0)) };
    },
    use(first, delay) {
      if (root.classList.contains("wall")) tv(false);
      reset(original);
      selection = first;
      s = R.step(s, "delay", delay);
      render();
      go($("Plan"));
    },
  };
  window.activateReceiving = () => {
    render();
  };
  if (document.body.dataset.standalone === "receiving") {
    root.hidden = false;
    render();
  }
})();
