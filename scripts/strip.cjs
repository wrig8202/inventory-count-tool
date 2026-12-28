"use strict";

// The owner can step out to inspect a full tool and return to the same decision.
function mountOwnerStrip(standalone) {
  const strip = document.getElementById("ownerStrip");
  if (!strip || (window !== window.top && location.protocol === "blob:")) return;
  const routes = new Map([
    ["case", 1],
    ["start", 1],
    ["process", 1],
    ["sample", 1],
    ["walk", 1],
    ["accuracy", 3],
    ["receiving", 4],
    ["suppliers", 5],
    ["weekly", 6],
    ["network", 7],
  ]);
  const base = standalone ? "../index.html#" : "#";
  const back = strip.querySelector("#ownerPrev");
  const here = strip.querySelector("#ownerHere");
  const next = strip.querySelector("#ownerNext");
  function update() {
    const step = standalone || routes.get(location.hash.slice(1));
    strip.hidden = !step;
    if (!step) return;
    strip.dataset.step = String(step);
    back.href = base + (step === 1 ? "overview" : "owner-" + (step - 1));
    back.setAttribute("aria-label", step === 1 ? "Back to the overview" : "Back to decision " + (step - 1));
    here.href = base + "owner-" + step;
    here.setAttribute("aria-label", "Your story as the owner, return to decision " + step + " of 7");
    here.querySelector("b").textContent = step + " / 7";
    next.href = base + (step === 7 ? "owner-end" : "owner-" + (step + 1));
    next.querySelector("span").textContent = step === 7 ? "Finish" : "Next";
    next.querySelector("span + span").hidden = step === 7;
    next.setAttribute(
      "aria-label",
      step === 7 ? "Finish your story" : "Next decision, " + (step + 1) + " of 7",
    );
  }
  update();
  if (!standalone) window.addEventListener("hashchange", update);
  // Preserve scroll clearance for keyboard navigation and the tools' section jumps.
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (strip.offsetHeight)
        document.documentElement.style.setProperty("--owner-strip-height", strip.offsetHeight + "px");
    }).observe(strip);
  }
}

const styles = `
html:has(#ownerStrip:not([hidden])) { scroll-padding-top:calc(var(--owner-strip-height,48px) + 6px) }
#ownerStrip {
  display:grid;
  position:sticky;
  top:0;
  z-index:60;
  grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);
  align-items:stretch;
  padding-inline:5px;
  background:#263d32;
  color:#fffdf4;
  border-radius:0 0 7px 7px;
  font:600 14px/1.3 var(--sans,Arial,sans-serif);
}
#ownerStrip [hidden], #ownerStrip[hidden], body.bayTV #ownerStrip { display:none!important }
#ownerStrip a {
  display:flex;align-items:center;justify-content:center;
  min-height:48px;padding:4px 14px;gap:7px;
  text-decoration:none;color:inherit;touch-action:manipulation;
}
#ownerStrip a:hover { text-decoration:underline;text-underline-offset:4px }
#ownerStrip a:focus-visible { outline:3px solid #ffdf91;outline-offset:-4px;border-radius:5px }
#ownerPrev { justify-self:start }
#ownerStrip #ownerNext { justify-self:end;color:#ffe29e }
#ownerStrip #ownerNext span+span { margin-inline-start:-.24em }
#ownerStrip svg { flex-shrink:0;width:17px;height:17px }
#ownerStrip #ownerHere { gap:10px }
#ownerStrip #ownerHere svg { width:21px;height:21px;color:#ffe29e }
#ownerStrip b {
  font:600 12px/1.5 var(--sans,Arial,sans-serif);
  font-variant-numeric:tabular-nums;white-space:nowrap;
  border-left:1px dashed #abb8a2;padding-left:10px;color:#ffe29e;
}
@media (max-width:600px) {
  #ownerStrip { grid-template-columns:auto 1fr auto;padding-inline:1px;font-size:13px }
  #ownerStrip a { min-height:46px;padding:4px 8px;gap:5px }
  #ownerStrip svg { width:15px;height:15px }
  #ownerStrip #ownerHere { gap:6px }
  #ownerStrip #ownerHere svg { display:none }
  #ownerStrip b { padding-left:6px }
}
@media (max-width:380px) {
  #ownerStrip #ownerNext span+span { display:none }
  #ownerStrip a { padding-inline:6px }
}
@media (max-width:297px) {
  #ownerStrip b { display:none }
  #ownerStrip a { padding-inline:3px }
}
@media (max-height:360px) {
  #ownerStrip { position:static }
  html:has(#ownerStrip:not([hidden])) { scroll-padding-top:0 }
}
@media print { #ownerStrip { display:none!important } }
`;

const arrow = (right) =>
  `<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${right ? "M2 10H18M11 3L18 10L11 17" : "M18 10H2M9 3L2 10L9 17"}"/></svg>`;
const strip = `<nav id="ownerStrip" aria-label="Your decisions as the owner" hidden>
<a id="ownerPrev">${arrow(false)}Back</a>
<a id="ownerHere"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="M4 6Q12 1 20 6L12 22ZM3 6L2 3Q12-2 22 3L21 6Q12 2 3 6Z"/><circle cx="10" cy="9" r="1.1"/><circle cx="14.8" cy="10" r=".9"/><circle cx="12" cy="15" r=".85"/></svg>Your story<b></b></a>
<a id="ownerNext"><span>Next</span><span>decision</span>${arrow(true)}</a>
</nav>`;

module.exports = function ownerStrip(html, n = 0) {
  if (!Number.isInteger(n) || n < 0 || n > 7)
    throw new TypeError("Use 0 for the series or 1–7 for one case.");
  if (html.includes('id="ownerStrip"')) return html;
  if (!["</header>", "</head>", "</body>"].every((t) => html.includes(t)))
    throw new Error("Incomplete page template");
  return html
    .replace("</head>", () => "<style>" + styles + "</style></head>")
    .replace("</header>", () => "</header>\n" + strip)
    .replace("</body>", () => "<script>(" + mountOwnerStrip.toString() + ")(" + n + ");</script>\n</body>");
};
