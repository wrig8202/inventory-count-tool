// This hook executes in the forecast's own scope. A delivery update is a
// change to one order, not a new count or a reason to discard a shift plan.
function connectForecast(initial) {
  const tell = (data) => parent.postMessage(data, "*");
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
  window.addEventListener("message", (event) => {
    if (event.source !== parent || !event.data) return;
    if (event.data.type === "import-count") {
      if (!dialog.open) document.querySelector("#start [data-csv]").click();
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
      if (["case", "simulate"].includes(initial.route)) navigate(initial.route);
    }
    tell("forecast-ready");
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
  const open = () => {
    panel.showModal();
    document.body.style.overflow = "hidden";
    close.focus();
  };
  close.onclick = () => panel.close();
  panel.onclose = () => (document.body.style.overflow = "");
  const resume = document.createElement("button");
  resume.className = "button light small";
  resume.textContent = "Resume dinner forecast";
  resume.hidden = true;
  resume.onclick = open;
  document.querySelector("#case .actions")?.append(resume);
  window.addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow) return;
    if (e.data === "other-count") active = undefined;
    if (e.data === "forecast-ready") ready = true;
    if (e.data === "overview") {
      panel.close();
      location.hash = "overview";
      return;
    }
    if (e.data === "count-story" || e.data === "count-home") {
      panel.close();
      if (e.data === "count-story") {
        resume.hidden = false;
        location.hash = "case";
      }
    }
  });
  const manual = document.createElement("button");
  manual.textContent = "Import an existing count CSV";
  manual.onclick = () => window.openOutlook(null);
  document.querySelector("#start .tools").prepend(manual);
  window.openOutlook = (raw, delivery) => {
    // Opening a picker is reversible. Replace the current session only
    // after the user accepts a different count in the forecast itself.
    if (raw === null && ready) {
      open();
      frame.contentWindow.postMessage({ type: "import-count" }, "*");
      return;
    }
    if (raw !== active || !ready) {
      const initial = JSON.stringify({ raw, delivery, route: window.requestedForecastView }).replaceAll(
        "<",
        "\\u003c",
      );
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
    }
    activeDelivery = delivery;
    open();
  };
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
#returnCount{background:none;border:1px solid #b9c6b8;border-radius:4px;color:white;padding:5px 10px;font-weight:bold}
#forecastFrame{border:0;flex:1 1 auto;min-height:0;width:100%;background:var(--paper)}
@media(max-width:490px){#forecastPanel header{font-size:11px}#forecastPanel header b{display:none}}
</style>
<dialog id="forecastPanel" aria-label="Dinner forecast"><header><button id="returnCount">Back to opening count</button><span><b>Last Slice / </b>Before the Dinner Rush</span></header><iframe title="Before the Dinner Rush" id="forecastFrame"></iframe></dialog>
<script>(${bridge.toString()})(${embedded},${JSON.stringify(connectForecast.toString()).replaceAll("<", "\\u003c")});</script>`;

  return addon;
}
module.exports = embed;
