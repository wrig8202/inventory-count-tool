// Render the short owner story in the same document as the full simulations.
// Keep controls and styles isolated from the seven existing tools.
const path = require("node:path"),
  fs = require("node:fs");
const read = (x) => fs.readFileSync(path.resolve(__dirname, "..", x), "utf8");
const json = (v) => JSON.stringify(v).replaceAll("<", "\\u003c");
const artwork = (folder) => read(folder + "/src/panel.html").match(/<svg .*?<\/svg>/s)[0];
function opening(j) {
  const inside = [
    read("portfolio/shop.svg"),
    `<circle cx="190" cy="117" r="97" fill="#fff7dc" stroke="#263d32" stroke-width="3"/><circle cx="190" cy="117" r="83" fill="#ebaa67" stroke="#263d32" stroke-width="3"/><circle cx="190" cy="117" r="72" fill="#f8d68c" stroke="#b63e2b" stroke-width="4"/>
${Array.from({ length: 12 }, (_, j) => `<circle cx="190" cy="60" r="9" fill="#ae3a24" transform="rotate(${j * 30} 190 117)"/>`).join("")}<path d="M190 117V70M190 117L163 159" stroke="#263d32" stroke-width="7" stroke-linecap="round"/><circle cx="190" cy="117" r="9" fill="#263d32"/>`,
    `<path d="M29 66H352" stroke="#263d32" stroke-width="5"/>${[2, 4, 6, 8].map((x, k) => `<g transform="translate(${39 + k * 78} 0)"><path d="M0 49H67V${110 + x * 11}L58 ${104 + x * 11}L48 ${110 + x * 11}L39 ${104 + x * 11}L30 ${110 + x * 11}L20 ${104 + x * 11}L10 ${110 + x * 11}L0 ${104 + x * 11}Z" stroke="#263d32" stroke-width="2" fill="#fffdf2"/><rect x="25" y="38" width="17" height="25" rx="3" fill="#477253"/><text x="33" y="88" font-size="12" text-anchor="middle" fill="#263d32">FRI 0${k + 1}</text><text x="33" y="115" text-anchor="middle" font-size="20" fill="#a23423">−${x} kg</text></g>`).join("")}`,
  ];
  if (j === 0) return inside[0];
  return `<svg viewBox="0 0 380 230" xmlns="http://www.w3.org/2000/svg">${inside[j]}</svg>`;
}
module.exports = function addStory(html) {
  const source = read("portfolio/owner.html");
  const fragment =
    source.match(/<style>.*?<\/style>/s)[0] + source.split("<body>")[1].split("<noscript>")[0];
  const art = [
    opening(0),
    opening(1),
    opening(2),
    ...["receiving", "suppliers", "weekly", "network"].map(artwork),
  ];
  const script = source
    .split("<script>")[1]
    .split("</script>")[0]
    .replace("__SVG__", () => json(art));
  const insert = `<style>body.ownerMode>.shell,body.ownerMode>.skip,#ownerJourney[hidden]{display:none!important}body.ownerMode{background:#f7f3e9}#ownerJourney{display:block}</style>
 <div id="ownerJourney" hidden></div>
 <script>(()=>{const host=document.getElementById("ownerJourney"),root=host.attachShadow({mode:"open"});root.innerHTML=${json(fragment)};
${script}
 })()</script>`;
  return html.replace("</body>", () => insert + "</body>");
};
