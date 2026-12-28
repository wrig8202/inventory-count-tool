// This hook executes in the forecast's own scope. A delivery update is a
// change to one order, not a new count or a reason to discard a shift plan.
function connectForecast(initial) {
  const tell = (data) => parent.postMessage(data, "*");
  // Send only the pickup and whether a separate trial is open, never imported rows.
  const reportTrial = () => {
    const base = defaults();
    const kg = plan.changes[0].extra;
    base.changes[0].extra = kg;
    tell({ type: "forecast-trial", kg, custom: !!dockRecord ||
      JSON.stringify(plan) !== JSON.stringify(base) || JSON.stringify(check) !== JSON.stringify(Coverage.defaults()) });
  };
  document.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest("a[data-count-view]");
      if (!link) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (dialog.open) dialog.close();
      tell(link.dataset.countView);
    },
    true,
  );
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented && !dialog.open) {
      event.preventDefault();
      tell("close-forecast");
    }
  });
  window.addEventListener("message", (event) => {
    if (event.source !== parent || !event.data) return;
    if (event.data.type === "import-count") {
      if (!dialog.open) document.querySelector("#start [data-csv]").click();
      return;
    }
    if (event.data.type === "show-screen" && ["brief", "case", "simulate"].includes(event.data.route)) {
      navigate(event.data.route);
      return;
    }
    if (event.data.type !== "delivery-update") return;
    const doc = event.data.delivery ? Dock.read(event.data.delivery, count) : null;
    fileJob++;
    navigate("brief");
    setDockRecord(doc);
    toast("First delivery updated. Your other forecast changes are intact.");
  });
  window.addEventListener("load", () => {
    for (const id of ["apply", "useSample"])
      document.getElementById(id).addEventListener("click", () => tell("other-count"));
    if (initial.raw === null) {
      document.querySelector("#start [data-csv]").click();
    } else {
      resetData(readCount(initial.raw), initial.delivery);
      if (initial.pickup === 2) {
        plan.changes[0].extra = initial.pickup;
        navigate("brief");
      }
      if (["case", "simulate"].includes(initial.route)) navigate(initial.route);
    }
    tell("forecast-ready");
    reportTrial();
    reportScenario = reportTrial;
  });
}
function bridge(template, connect) {
  let active,
    activeDelivery,
    objectUrl,
    ready = false;
  const panel = document.getElementById("forecastPanel");
  let frame = document.getElementById("forecastFrame");
  const close = document.getElementById("returnCount");
  const routes = { "#forecast": "brief", "#forecast-case": "case", "#forecast-simulate": "simulate" };
  window.isForecastRoute = (hash) => Object.hasOwn(routes, hash);
  let pending,
    origin,
    session = 0;
  const open = () => {
    if (!panel.open) panel.showModal();
    document.body.style.overflow = "hidden";
    close.focus();
  };
  const dismiss = () => {
    if (!panel.open) return;
    if (origin) history.back();
    else location.replace("#owner-2");
  };
  close.onclick = dismiss;
  panel.querySelector('[href="#owner-2"]').onclick = (event) => {
    if (origin && origin !== "#owner-2") return;
    event.preventDefault();
    dismiss();
  };
  panel.oncancel = (event) => {
    event.preventDefault();
    dismiss();
  };
  const resume = document.createElement("button");
  resume.className = "button light small";
  resume.textContent = "Resume dinner forecast";
  resume.hidden = true;
  resume.onclick = () => {
    pending = { resume: true };
    location.hash = "forecast";
  };
  document.querySelector("#case .actions")?.append(resume);
  window.addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow) return;
    if (e.data === "close-forecast") dismiss();
    if (e.data === "other-count") active = undefined;
    if (e.data === "forecast-ready") ready = true;
    if (e.data?.type === "forecast-trial") {
      trial = { kg: e.data.kg, custom: e.data.custom || active !== example };
      window.dispatchEvent(new Event("forecast-trial"));
    }
    if (e.data === "overview") {
      location.hash = "overview";
      return;
    }
    if (e.data === "count-story" || e.data === "count-home") {
      if (e.data === "count-story") {
        resume.hidden = false;
        location.hash = "case";
      } else location.hash = "start";
    }
  });
  const manual = document.createElement("button");
  manual.textContent = "Import an existing count CSV";
  manual.onclick = () => window.openOutlook(null);
  document.querySelector("#start .tools").prepend(manual);
  // A bookmark always reopens the fictional data. Real counts and receipts stay in memory.
  window.openOutlook = (raw, delivery) => {
    pending = { raw, delivery };
    location.hash = "forecast";
  };
  let trial, example;
  window.storyForecast = {
    trial: () => trial,
    open(pickup) {
      pending = pickup === null ? { resume: true } : { pickup };
      location.hash = "forecast";
    },
  };
  window.routeForecast = (event, sample) => {
    example = sample;
    if (!window.isForecastRoute(location.hash)) {
      pending = undefined;
      if (panel.open) {
        panel.close();
        document.body.style.overflow = "";
      }
      return false;
    }
    document.title = "Before the Dinner Rush · Last Slice · Olivia N. Wright";
    const previous = event && new URL(event.oldURL).hash;
    // Store routing hints only. A direct arrival (including reload) has no safe back target.
    origin =
      event && history.state?.forecastSession
        ? history.state.forecastOrigin
        : !event || window.isForecastRoute(previous)
          ? null
          : ["#walk", "#sample", "#owner-2"].includes(previous)
            ? previous
            : "other";
    close.textContent = origin === "#walk" || origin === "#sample" ? "Back to count" : "Close";
    const data = pending;
    pending = undefined;
    // Browser forward can resume the exact frame if the session is still in memory.
    const pickup = data?.pickup ?? (!event ? history.state?.storyPickup : undefined);
    if (pickup === 0 || pickup === 2) {
      present(sample, undefined, "brief", pickup);
    } else if (data?.resume || (!data && ready && session && history.state?.forecastSession === session)) {
      open();
    } else {
      if (data) present(data.raw, data.delivery);
      else present(sample, undefined, routes[location.hash]);
    }
    // A reload can reconstruct either of the two story examples. Keep all
    // custom forecasts, files and other trial inputs out of browser history.
    const resumed = data?.resume && !trial?.custom && [0, 2].includes(trial?.kg);
    const storyPickup = resumed ? trial.kg : pickup;
    history.replaceState({ ...history.state, forecastSession: session, forecastOrigin: origin, storyPickup }, "");
    return true;
  };
  function present(raw, delivery, route, pickup) {
    // Opening a picker is reversible. Replace the current session only
    // after the user accepts a different count in the forecast itself.
    if (raw === null && ready) {
      open();
      frame.contentWindow.postMessage({ type: "import-count" }, "*");
      return;
    }
    if (pickup !== undefined || raw !== active || !ready) {
      session++;
      trial = null;
      const initial = JSON.stringify({ raw, delivery, route, pickup }).replaceAll("<", "\\u003c");
      const markup = template.replace("/* PAIR_IMPORT */", () => "(" + connect + ")(" + initial + ");");
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(new Blob([markup], { type: "text/html;charset=utf-8" }));
      const fresh = frame.cloneNode(false);
      fresh.src = objectUrl;
      ready = false;
      frame.replaceWith(fresh);
      frame = fresh;
      active = raw;
    } else if (delivery !== activeDelivery) {
      frame.contentWindow.postMessage({ type: "delivery-update", delivery }, "*");
    } else if (route) {
      frame.contentWindow.postMessage({ type: "show-screen", route }, "*");
    }
    activeDelivery = delivery;
    open();
  }
}

// The iframe is a local blob. Route its navigation inside this page, including
// dynamically inserted count links. Never copy count data into a URL.
function embed(dinner) {
  const localDinner = dinner
    .replace(
      /href="\.\.\/count\/index\.html(#start)?"(?: target="_blank")?(?: rel="noopener")?/g,
      (_, demo) => 'href="#count" data-count-view="' + (demo ? "count-home" : "count-story") + '"',
    )
    .replaceAll('href="../index.html"', 'href="#overview" data-count-view="overview"');
  const embedded = JSON.stringify(localDinner).replaceAll("<", "\\u003c");
  const addon = `
<style>
#forecastPanel{border:0;border-radius:0;padding:0;margin:0;width:100vw;max-width:100vw;height:100vh;height:100dvh;max-height:100dvh}
#forecastPanel[open]{display:flex;flex-direction:column}
#forecastPanel header{background:var(--ink);color:white;display:flex;justify-content:space-between;padding:8px max(16px,calc((100vw - 1096px) / 2));align-items:center;gap:8px;font-size:12px}
#forecastPanel header a,#returnCount{display:inline-flex;align-items:center;justify-content:center;min-height:42px;font:600 14px/1.25 var(--sans);color:white;padding:5px 10px;text-decoration:none}
#returnCount{background:none;border:1px solid #b9c6b8;border-radius:4px}
#forecastPanel header a:hover{text-decoration:underline}
#forecastPanel header a:focus-visible,#returnCount:focus-visible{outline:2px solid white;outline-offset:1px}
#forecastFrame{border:0;flex:1 1 auto;min-height:0;width:100%;background:var(--paper)}
@media(max-width:680px){#forecastPanel header{padding:4px 10px;gap:5px}#forecastPanel header span{display:none}#forecastPanel header a,#returnCount{font-size:13px;padding:4px 6px}}
</style>
<dialog id="forecastPanel" aria-label="Dinner forecast"><header><button id="returnCount">Close</button><span>Last Slice / Before the Dinner Rush</span><a href="#owner-2">← Decision 02</a><a href="#owner-3" aria-label="Next decision · 03">Next · 03 →</a></header><iframe title="Before the Dinner Rush" id="forecastFrame"></iframe></dialog>
<script>(${bridge.toString()})(${embedded},${JSON.stringify(connectForecast.toString()).replaceAll("<", "\\u003c")});</script>`;

  return addon;
}
module.exports = embed;
