# Last Slice Pizzeria

**Inventory reconciliation and supply planning** · An interactive case study by [Olivia N. Wright](https://oliviawright.me)

[**Try the connected demo →**](https://wrig8202.github.io/inventory-count-tool/) · [Count the kitchen yourself](https://wrig8202.github.io/inventory-count-tool/#start) · [Test a busier dinner](https://wrig8202.github.io/inventory-count-tool/forecast/#simulate)

[![On Friday the recorded balance predicts 6 kg of mozzarella left at close. The physical count predicts a shortage at 7 PM and 2 kg of unmet demand.](portfolio/friday.svg)](https://wrig8202.github.io/inventory-count-tool/)

The kitchen has a kilo more inventory than the records show. Can it get through dinner? **It depends on which ingredient is missing.**

I built Last Slice around a question I had while working in manufacturing. Could another planner spot a shortage between physical counts without repeating the walk or calling me? I recreated that decision in a fictional pizzeria so you can follow the same observation from a cooler shelf to a shift plan.

## Try It in Two Minutes

1. **Switch the opening balance.** On the [landing page](https://wrig8202.github.io/inventory-count-tool/), toggle between **On file** and **Counted**. Friday demand stays at 6 kg. Changing the opening balance from 12 kg to 4 kg moves the kitchen from a comfortable surplus to a 7 PM shortage.
2. **Follow the count.** Choose **Review the count**, then **Open dinner forecast**. The 8 kg inventory discrepancy and the 2 kg service shortage answer different questions. One tells the team what to investigate. The other tells the shift lead how much cheese to pick up.
3. **Challenge the plan.** One 2 kg case by 4 PM covers a normal Friday. Try a 30% dinner rush and a six-hour delivery delay. Even two cases leave 1.2 kg of demand uncovered at Saturday lunch.

## Explore the Two Case Studies

| Case study | Decision | Go deeper |
| --- | --- | --- |
| [**01 · Before the First Order**](https://wrig8202.github.io/inventory-count-tool/count/) | Where did the inventory discrepancy occur? Verify each location, count blind or with system guidance, and reconcile units. | [Counting rules](count/README.md) · [Model](count/src/count.js) |
| [**02 · Before the Dinner Rush**](https://wrig8202.github.io/inventory-count-tool/forecast/) | When will stock run out? Test pickups, supplier delays and demand changes, then export a seven-day shift plan. | [Forecast assumptions](forecast/README.md) · [Model](forecast/src/forecast.js) · [Python check](forecast/analysis/friday-check.ipynb) |

The connected demo passes a completed count directly to the forecast. To use the tools separately, download the opening CSV from the count and select **Import count CSV** in the forecast. You can also try a [sample opening CSV](forecast/examples/opening-count-v2.csv). Earlier count exports remain supported.

## What I Designed

- **A count the next shift can trace.** Each observation keeps its location, unit, time and audit ID. An empty shelf is a verified zero. A skipped shelf is still unknown.
- **A forecast that distinguishes a promise from a receipt.** A scheduled delivery can affect a projection. Only a confirmed receipt changes observed stock. A late truck cannot erase an earlier shortage.
- **A way to check the decision.** The shift export carries the original audit ID. A separate Python notebook reproduces the Friday calculation independently of the JavaScript model.

I designed the workflow, defined the inventory and forecasting rules, and tested the handoff. I used AI assistance for implementation and testing. All quantities and service outcomes are simulated. In a live operation, I would track warning time, missed shortages and repeat counts across comparable shifts.

## Run Locally

Open [index.html](index.html) from a downloaded copy of this repository. The connected experience works offline as a single file, without an account, server or build step. The two standalone entry points are [count/index.html](count/index.html) and [forecast/index.html](forecast/index.html).

Use fictional data. The browser stores count drafts and snapshots locally. Export the shift plan before refreshing the forecast. Older walkthrough entries are shown for reference when available, and the new count starts with fresh observations.

## Build and Verify

Edit the [landing page](portfolio/), [count source](count/src/) or [forecast source](forecast/src/), then regenerate the three HTML files with Node.js 20 or newer. The [build scripts](scripts/) embed the models and interface in each page. The original `demo.html` and `project-writeup.html` links still open the count and its design notes.

```sh
npm run build
npm test
```

For the full browser suite, install the development dependency and Chromium.

```sh
npm install
npx playwright install chromium
npm run verify
```

`npm run verify` checks that the generated pages match their sources, runs the model tests and exercises browser workflows at mobile and desktop widths. Set `BROWSER_EXECUTABLE` to use an existing Chromium installation. The [end-to-end tests](tests/) cover the shared audit ID, draft isolation, legacy links and publishing under a GitHub Pages project path.

[Portfolio](https://oliviawright.me) · [GitHub](https://github.com/wrig8202)
