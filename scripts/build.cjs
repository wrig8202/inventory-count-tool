// Build seven independent case studies and a portable, connected landing page.
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "..");
const { version } = require("../package.json");
const embed = require("./build-pair.cjs");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const count = (name) => read("count/src/" + name).trim();
const forecast = (name) => read("forecast/src/" + name).trim();
const accuracy = (name) => read("accuracy/src/" + name).trim();
const story = (ext) => read("portfolio/story." + ext).trim();
const icons = (html) =>
  html
    .replaceAll("↗", "<i class=up-arrow aria-hidden=true></i>")
    .replaceAll("↓", "<i class=down-arrow aria-hidden=true></i>");
function inject(html, key, contents) {
  if (!html.includes(key)) throw new Error("Missing template marker " + key);
  return html.replace(key, () => contents);
}
function buildCase(template, parts, decorate = icons) {
  for (const [key, value] of Object.entries(parts)) template = inject(template, key, value);
  return decorate(inject(template, "<!--VERSION-->", version));
}
const countHTML = buildCase(count("page.html"), {
  "/*STYLES*/": count("base.css") + "\n" + count("style.css"),
  "<!--CASE-->": count("case.html"),
  "<!--PROCESS-->": count("process.html"),
  "/*MODEL*/": count("count.js"),
  "/*CLIENT*/": count("app.js"),
});
const csv = JSON.stringify(read("forecast/examples/opening-count.csv")).replaceAll("<", "\\u003c");
const client = inject(
  inject(forecast("app.js"), "/* REVIEW */", forecast("review.js")),
  '"BUILTIN_SAMPLE_CSV"',
  csv,
);
const forecastHTML = buildCase(forecast("page.html"), {
  "/*BASE*/": forecast("base.css"),
  "/*STYLE*/": ["style", "review", "stress", "history"].map((x) => forecast(x + ".css")).join("\n"),
  "<!--RECEIPT-->": forecast("receipt.html").replaceAll("stripeID", "stripeWelcome"),
  "/*MODEL*/": ["forecast", "dock", "coverage", "stress", "compare", "history"]
    .map((x) => forecast(x + ".js"))
    .join("\n"),
  "/*APP*/": client,
});
const dinner = inject(
  forecastHTML,
  "<!--RECEIPT-->",
  icons(forecast("receipt.html").replaceAll("stripeID", "stripeCase")),
);
const panel = accuracy("panel.html");
const accuracyCSS = accuracy("style.css");
const accuracyJS = ["import.js", "model.js", "app.js"].map(accuracy).join("\n;\n");
const accuracyHTML = buildCase(
  accuracy("page.html"),
  {
    "<!--APP-->": panel,
    "/*STYLES*/": count("base.css") + "\n" + accuracyCSS,
    "/*SCRIPTS*/": accuracyJS,
  },
  (html) => html,
);
const bay = (name) => read("receiving/src/" + name).trim();
const bayJS =
  bay("model.js") +
  "\n;\n" +
  inject(
    bay("app.js"),
    '"BUILTIN_OPENING"',
    JSON.stringify(read("count/examples/opening-assisted.csv")).replaceAll("<", "\\u003c"),
  );
const bayHTML = buildCase(
  bay("page.html"),
  {
    "<!--APP-->": bay("panel.html"),
    "/*STYLES*/": count("base.css") + "\n" + bay("style.css"),
    "/*SCRIPTS*/": forecast("forecast.js") + "\n;\n" + bayJS,
  },
  (html) => html,
);
const suppliers = (name) => read("suppliers/src/" + name).trim();
const supplierPanel = suppliers("panel.html");
const supplierCSS = suppliers("style.css");
const supplierJS = ["log.js", "model.js", "app.js"].map(suppliers).join("\n;\n");
const supplierHTML = buildCase(
  suppliers("page.html"),
  {
    "<!--APP-->": supplierPanel,
    "/*STYLES*/": count("base.css") + "\n" + supplierCSS,
    "/*SCRIPTS*/": supplierJS,
  },
  (html) => html,
);
const weekly = (name) => read("weekly/src/" + name).trim();
const weeklyPanel = weekly("panel.html");
const weeklyCSS = weekly("style.css");
const weeklyJS = ["model.js", "receipts.js", "app.js"].map(weekly).join("\n;\n");
const weeklyHTML = buildCase(
  weekly("page.html"),
  {
    "<!--APP-->": weeklyPanel,
    "/*STYLES*/": count("base.css") + "\n" + weeklyCSS,
    "/*SCRIPTS*/": weeklyJS,
  },
  (html) => html,
);
const network = (name) => read("network/src/" + name).trim();
const networkPanel = network("panel.html");
const networkCSS = network("style.css");
const networkJS = ["model.js", "app.js"].map(network).join("\n;\n");
const networkHTML = buildCase(
  network("page.html"),
  {
    "<!--APP-->": networkPanel,
    "/*STYLES*/": count("base.css") + "\n" + networkCSS,
    "/*SCRIPTS*/": networkJS,
  },
  (html) => html,
);
const number = (n) => `<span class="ordinal">0${n}<span> · </span></span>`;
const nav = `<nav id="seriesNav" aria-label="Case studies">
  <a href="#case">${number(1)}Count</a>
  <button data-jump-forecast="case">${number(2)}Forecast</button>
  <a href="#accuracy">${number(3)}Accuracy</a>
  <a href="#receiving">${number(4)}Receiving</a>
  <a href="#suppliers">${number(5)}Suppliers</a>
  <a href="#weekly">${number(6)}Weekly</a>
  <a href="#network">${number(7)}Capacity</a>
  <a href="https://oliviawright.me" target="_blank" rel="noopener">Portfolio ↗</a>
</nav>`;
const integrated = countHTML
  .replace(
    /<title>.*?<\/title>/,
    "<title>Last Slice Pizzeria | Inventory and Supply Planning · Olivia N. Wright</title>",
  )
  .replace(
    /<meta name="description".*?>/,
    '<meta name="description" content="Explore seven interactive supply chain case studies by Olivia N. Wright, from counting the shelves at Last Slice Pizzeria to planning dinner across two kitchens.">',
  )
  .replace('data-home="case"', 'data-home="start"')
  .replace(
    "</head>",
    () =>
      "<style>" +
      [story("css"), accuracyCSS, bay("style.css"), supplierCSS, weeklyCSS, networkCSS].join("\n") +
      "</style></head>",
  )
  .replace('<a class="identity" href="#case">', '<a class="identity" href="#overview">')
  .replace('<nav class="nav-links"', () => icons(nav) + '<nav class="nav-links"')
  .replace(
    '<div id="case" hidden>',
    () =>
      [
        networkPanel.replaceAll('href="../weekly/index.html"', 'href="#weekly"'),
        weeklyPanel
          .replaceAll('href="../suppliers/index.html"', 'href="#suppliers"')
          .replaceAll('href="../network/index.html"', 'href="#network"'),
        supplierPanel
          .replaceAll('href="../receiving/index.html"', 'href="#receiving"')
          .replaceAll('href="../weekly/index.html"', 'href="#weekly"'),
        bay("panel.html"),
        panel,
        icons(story("html")),
        '<div id="case" hidden>',
      ].join("\n"),
  )
  .replaceAll('href="../index.html"', 'href="#overview"')
  .replace("<script>", () => embed(dinner) + "\n<script>")
  .replace(
    "</body>",
    () =>
      [forecast("forecast.js"), accuracyJS, bayJS, supplierJS, weeklyJS, networkJS, story("js")]
        .map((js) => "<script>" + js + "</script>")
        .join("\n") + "</body>",
  );
for (const [file, html] of Object.entries({
  "index.html": integrated,
  "count/index.html": countHTML,
  "forecast/index.html": dinner,
  "accuracy/index.html": accuracyHTML,
  "receiving/index.html": bayHTML,
  "suppliers/index.html": supplierHTML,
  "weekly/index.html": weeklyHTML,
  "network/index.html": networkHTML,
})) {
  const dest = path.join(root, file);
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(dest) || fs.readFileSync(dest, "utf8") !== html)
      throw Error("Run npm run build to refresh " + file);
  } else fs.writeFileSync(dest, html);
  console.log(file, Buffer.byteLength(html), "bytes");
}
