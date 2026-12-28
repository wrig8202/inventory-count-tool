// Run with Playwright to regenerate the social card after a change to shop.svg.
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const dir = path.resolve(__dirname, "../portfolio");
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, offline: true });
    await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Last Slice</title>
      <style>
      *{box-sizing:border-box}body{margin:0;background:#f7f3e9;color:#263d32;padding:46px 60px;font-family:Arial,sans-serif}
      header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #263d32;padding-bottom:20px}
      strong{font:bold 42px/1 Georgia,serif;letter-spacing:-2px}span{font-size:19px;text-transform:uppercase;letter-spacing:3px;font-weight:bold}
      main{height:431px;display:flex;align-items:center;justify-content:space-between}
      h1{font:normal 92px/.95 Georgia,serif;letter-spacing:-5px;margin:0;width:650px}
      em{color:#a23423}p{margin:24px 0 0;font:normal 40px/1.13 Georgia,serif;letter-spacing:-1.5px}
      svg{width:455px;max-height:415px;flex-shrink:0}
      footer{height:22px;background:repeating-linear-gradient(90deg,#263d32 0 23px,transparent 23px 46px)}
      </style>
      <header><strong>Last Slice Pizzeria</strong><span>By Olivia N. Wright</span></header>
      <main><div><h1>You own <br><em>a pizza shop.</em></h1><p>It’s Friday. Can you save dinner?</p></div>
      ${readFileSync(path.join(dir, "shop.svg"), "utf8")}</main>
      <footer></footer></html>`);
    await page.screenshot({ path: path.join(dir, "last-slice.png") });
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
