// Build the two independent case studies and a portable, connected landing page.
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "..");
const { version } = require("../package.json");
const embed = require("./build-pair.cjs");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const count = (name) => read("count/src/" + name).trim();
const forecast = (name) => read("forecast/src/" + name).trim();
const story = (ext) => read("portfolio/story." + ext).trim();
const icons = (html) =>
  html
    .replaceAll("↗", "<i class=up-arrow aria-hidden=true></i>")
    .replaceAll("↓", "<i class=down-arrow aria-hidden=true></i>");
function inject(html, key, contents) {
  if (!html.includes(key)) throw new Error("Missing template marker " + key);
  return html.replace(key, () => contents);
}
function buildCase(template, parts) {
  for (const [key, value] of Object.entries(parts)) template = inject(template, key, value);
  return icons(inject(template, "<!--VERSION-->", version));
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
const nav = `<nav id="seriesNav" aria-label="Case studies"><a href="#case">01 · Count</a><button data-jump-forecast="case">02 · Forecast</button><a href="https://oliviawright.me" target="_blank" rel="noopener">Portfolio ↗</a></nav>`;
const integrated = countHTML
  .replace(
    /<title>.*?<\/title>/,
    "<title>Last Slice Pizzeria | Inventory and Supply Planning · Olivia N. Wright</title>",
  )
  .replace(
    /<meta name="description".*?>/,
    '<meta name="description" content="Follow a physical inventory count into a shortage forecast and a shift plan. Two interactive supply chain case studies by Olivia N. Wright.">',
  )
  .replace('data-home="case"', 'data-home="start"')
  .replace("</head>", () => "<style>" + story("css") + "</style></head>")
  .replace('<a class="identity" href="#case">', '<a class="identity" href="#overview">')
  .replace('<nav class="nav-links"', () => icons(nav) + '<nav class="nav-links"')
  .replaceAll('href="../index.html"', 'href="#overview"')
  .replace('<div id="case" hidden>', () => icons(story("html")) + '<div id="case" hidden>')
  .replace("<script>", () => embed(dinner) + "\n<script>")
  .replace(
    "</body>",
    () =>
      "<script>" + forecast("forecast.js") + "</script>\n<script>" + story("js") + "</script></body>",
  );
for (const [file, html] of Object.entries({
  "index.html": integrated,
  "count/index.html": countHTML,
  "forecast/index.html": dinner,
})) {
  const dest = path.join(root, file);
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(dest) || fs.readFileSync(dest, "utf8") !== html)
      throw Error("Run npm run build to refresh " + file);
  } else fs.writeFileSync(dest, html);
  console.log(file, Buffer.byteLength(html), "bytes");
}
