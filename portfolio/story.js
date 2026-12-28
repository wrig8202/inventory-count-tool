/* The overview runs the same count export, importer and projection as the full walk. */
(() => {
  "use strict";
  const doc = document;
  const pick = (s) => doc.querySelector(s);
  const example = Audit.create();
  Audit.stops.forEach((s, i) => Audit.save(example, i, String(s.seen), "containers", ""));
  const record = Kitchen.readCount(Audit.exportCount(example)).values[0];
  function showResult(field) {
    const f = Kitchen.project(0, record[field], Kitchen.defaults(), false, record.demand);
    const r = f.rows[0];
    for (const button of doc.querySelectorAll("#basisButtons button"))
      button.setAttribute("aria-pressed", field === button.dataset.basis);
    const outcome = r.gap ? Kitchen.clock(r.first) : "Covered";
    const desc = r.gap
      ? Kitchen.fmt(r.gap) + " kg short by close"
      : Kitchen.fmt(r.close) + " kg left at close";
    pick("#storyResult").innerHTML =
      `<div class="receipt-total"><span>${r.gap ? "First shortage" : "Friday service"}</span><strong class="${r.gap ? "flag" : ""}">${outcome}</strong></div>`;
    const x = (t) => 26 + ((t - 8) / 13) * 304,
      y = (n) => 108 - n * 7.4;
    const points = f.points.filter((p) => p.t <= 21);
    const path = "M" + points.map((p) => x(p.t) + "," + y(p.kg)).join("L");
    const label = `${record[field]} kg at 8 AM. ${r.afterLunch} kg after lunch. ${outcome}. ${desc}.`;
    pick("#storyPlot").innerHTML = `<svg viewBox="0 0 354 138" role="img" aria-label="${label}">
    <path d="${path}L330 108H26Z" fill="#e6eddf"/>
    ${[0, 4, 8, 12].map((n) => `<path d="M26 ${y(n)}H330" stroke="#bcc9bb" stroke-dasharray="3 3"/><text x="17" text-anchor="end" y="${y(n) + 4}" font-size="12" fill="#435343">${n}</text>`).join("")}
    <path d="${path}" fill="none" stroke="#263d32" stroke-width="2.7"/>
    ${r.gap ? `<rect x="${x(r.first)}" y="13" width="${330 - x(r.first)}" height="95" fill="#f8e6dd"/><path d="M${x(r.first)} 108H330" stroke="#b63e2b" stroke-width="4"/><circle cx="${x(r.first)}" cy="108" r="4" fill="#b63e2b"/>` : ""}
    ${[8, 14, 17, 19, 21].map((t) => `<text font-size="11.5" fill="${r.first === t ? "#a32d1c" : "#435343"}" y="128" x="${x(t)}" text-anchor="middle">${Kitchen.clock(t).replace(":00", "")}</text>`).join("")}
    </svg><div class="receipt-line"><span>Stock in kg</span><b style="color:${r.gap ? "var(--red)" : "var(--ink)"}">${desc}</b></div>`;
  }
  let route = null;
  function switchPage() {
    const accuracy = !pick("#accuracyApp").hidden;
    const receiving = !pick("#bay").hidden;
    const suppliers = !pick("#suppliersApp").hidden;
    const weekly = !pick("#weeklyApp").hidden;
    const network = !pick("#networkApp").hidden;
    const inCase = accuracy || receiving || suppliers || weekly || network;
    const story = !inCase && (!location.hash || location.hash === "#overview");
    doc.body.classList.toggle("showStory", story);
    doc.body.classList.toggle("showAccuracy", inCase);
    pick("#story").hidden = !story;
    for (const [key, active] of Object.entries({ accuracy, receiving, suppliers, weekly, network })) {
      const link = pick(`#seriesNav [href="#${key}"]`);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (network) {
      doc.title = "Beyond the First Location · Last Slice · Olivia N. Wright";
      window.activateNetwork();
    } else if (weekly) {
      doc.title = "The Friday Effect · Last Slice · Olivia N. Wright";
      window.activateWeekly();
    } else if (suppliers) {
      doc.title = "The Missing Ingredient · Last Slice · Olivia N. Wright";
      window.activateSuppliers();
    } else if (receiving) {
      doc.title = "At the Back Door · Last Slice · Olivia N. Wright";
      window.activateReceiving();
    } else if (accuracy) {
      doc.title = "Behind the Counter · Last Slice · Olivia N. Wright";
      window.activateAccuracy();
    } else if (story) {
      pick("#start").hidden = true;
      doc.title = "Last Slice Pizzeria · Supply planning by Olivia N. Wright";
      showResult("stock");
    } else doc.title = "Before the First Order · Last Slice · Olivia N. Wright";
    if (location.hash === "#sample" && route) {
      window.requestedForecastView = route;
      route = null;
      pick('#live [data-act="outlook"]').click();
      delete window.requestedForecastView;
    }
  }
  doc.addEventListener("click", (e) => {
    const basis = e.target.closest("[data-basis]");
    if (basis) showResult(basis.dataset.basis);
    const jump = e.target.closest("[data-jump-forecast]");
    if (jump) {
      route = jump.dataset.jumpForecast || "brief";
      location.hash = "sample";
    }
  });
  window.addEventListener("hashchange", switchPage);
  window.addEventListener("hashchange", () => {
    if (location.hash !== "#sample" && location.hash !== "#walk" && pick("#forecastPanel").open)
      pick("#forecastPanel").close();
  });
  switchPage();
})();
