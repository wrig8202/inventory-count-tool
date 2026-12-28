# Last Slice Pizzeria

**From an opening inventory count to a two-kitchen capacity plan** · An interactive series by [Olivia N. Wright](https://oliviawright.me)

[**Try the connected demo →**](https://wrig8202.github.io/inventory-count-tool/) · [Count the kitchen yourself](https://wrig8202.github.io/inventory-count-tool/#start) · [Test a busier dinner](https://wrig8202.github.io/inventory-count-tool/forecast/#simulate)

[![On Friday the recorded balance predicts 6 kg of mozzarella left at close. The physical count predicts a shortage at 7 PM and 2 kg of unmet demand.](portfolio/friday.svg)](https://wrig8202.github.io/inventory-count-tool/)

The kitchen has a kilo more inventory than the records show. Can it get through dinner? **It depends on which ingredient is missing.**

I built Last Slice around a question I had while working in manufacturing. Could another planner spot a shortage between physical counts without repeating the walk or calling me? I recreated that decision in a fictional pizzeria so you can follow the same observation from a cooler shelf to a shift plan.

## Try the Series

1. **Switch the opening balance.** On the [landing page](https://wrig8202.github.io/inventory-count-tool/), toggle between **On file** and **Counted**. Friday demand stays at 6 kg. Changing the opening balance from 12 kg to 4 kg moves the kitchen from a comfortable surplus to a 7 PM shortage.
2. **Follow the count.** Choose **Review the count**, then **Open dinner forecast**. The 8 kg inventory discrepancy and the 2 kg service shortage answer different questions. One tells the team what to investigate. The other tells the shift lead how much cheese to pick up.
3. **Challenge the plan.** One 2 kg case by 4 PM covers a normal Friday. Try a 30% dinner rush and a six-hour delivery delay. Even two cases leave 1.2 kg of demand uncovered at Saturday lunch.
4. **Look back over four Fridays.** Choose **03 · Accuracy** and follow one of the two discrepancies. Use the prep tickets to test whether a delay in recording transfers could explain the recurring shortage.

5. **Pick the next delivery.** In **04 · Receiving**, compare two door schedules, test a later ETA and verify the physical tally. Choose **Watch replay** for a one-minute demonstration.
6. **Award the next order.** Choose [**05 · Suppliers**](https://wrig8202.github.io/inventory-count-tool/#suppliers) in the connected demo. Compare on-time arrivals with full deliveries and try changing the cost of a pickup.
7. **Check the order revision.** Choose [**06 · Weekly**](https://wrig8202.github.io/inventory-count-tool/#weekly) in the connected demo. Find where Friday’s extra 8 kg came from, then try covering the week without increasing the order.
8. **Decide where to make dinner.** In [**07 · Capacity**](https://wrig8202.github.io/inventory-count-tool/index.html#network), test the 150 / 150 split against moving the fewest deliveries. Then compare July 2027 and July 2028 to see how pickup commitments and boxing capacity change the decision.

## Explore the Seven Case Studies

| Case study | Decision | Go deeper |
| --- | --- | --- |
| [**01 · Before the First Order**](https://wrig8202.github.io/inventory-count-tool/count/) | Where did the inventory discrepancy occur? Verify each location, count blind or with system guidance, and reconcile units. | [Counting rules](count/README.md) · [Model](count/src/count.js) |
| [**02 · Before the Dinner Rush**](https://wrig8202.github.io/inventory-count-tool/forecast/) | When will stock run out? Test pickups, supplier delays and demand changes, then export a seven-day shift plan. | [Forecast assumptions](forecast/README.md) · [Model](forecast/src/forecast.js) · [Python check](forecast/analysis/friday-check.ipynb) |
| [**03 · Behind the Counter**](https://wrig8202.github.io/inventory-count-tool/#accuracy) | Why do our records keep drifting? Compare the latest opening with earlier counts, then test a transfer timing explanation against four Friday shortages. | [Accuracy rules](accuracy/README.md) · [Model](accuracy/src/model.js) · [Opening history](accuracy/examples/opening-history.csv) |
| [**04 · At the Back Door**](https://wrig8202.github.io/inventory-count-tool/#receiving) | Which deliveries need attention first? Choose a door sequence, resolve a vehicle mismatch and post a short delivery. | [Board rules](receiving/README.md) · [Model](receiving/src/model.js) · [Browser tests](tests/receiving.cjs) |
| [**05 · The Missing Ingredient**](https://wrig8202.github.io/inventory-count-tool/#suppliers) | Can we rely on our suppliers? Use the short receipt to compare two dairies and price the cost of a backup trip. | [Scorecard rules](suppliers/README.md) · [Model](suppliers/src/model.js) · [Order history](suppliers/examples/orders.csv) |
| [**06 · The Friday Effect**](https://wrig8202.github.io/inventory-count-tool/#weekly) | Did the kitchen’s demand change? Check both Wednesday orders against the same delivery dates, test stock coverage and trace the receipts. | [Planning rules](weekly/README.md) · [Model](weekly/src/model.js) · [Four filings](weekly/examples/wednesday-filings.csv) |
| [**07 · Beyond the First Location**](https://wrig8202.github.io/inventory-count-tool/index.html#network) | How should two kitchens share demand? Compare delivery routes and extra shifts across 19 peak Fridays, then decide which customers need another time. | [Planning rules](network/README.md) · [Model](network/src/model.js) · [Reviewed plan](network/examples/reviewed-plan.csv) |

In the connected demo, a full opening can start the forecast and receiving simulation. An assisted full opening can also start the accuracy review. Open the local [series](index.html) and choose **03 · Accuracy** or use [the standalone case](accuracy/index.html). To use the tools separately, download the opening CSV from the count and select **Import count CSV** in the forecast. You can also try a [sample opening CSV](forecast/examples/opening-count-v2.csv). The forecast also accepts older exports. The accuracy report requires version 2 so it can verify the scope and status of each audit.

## What I Designed

- **A count the next shift can trace.** Each observation keeps its location, unit, time and audit ID. An empty shelf is a verified zero. A skipped shelf is still unknown.
- **A forecast that distinguishes a promise from a receipt.** A scheduled delivery can affect a projection. Only a confirmed receipt changes observed stock. A late truck cannot erase an earlier shortage.
- **A way to investigate repeat gaps.** A match on a heavy flour shelf can hide a problem in the cooler. The ledger shows agreement by weight beside the exact stop count and preserves the original observations during timing tests.
- **Two timestamps for the same shipment.** I score the supplier on its arrival and use the kitchen’s receipt time for costing. A delay at our own door changes what we can cook without changing the supplier’s delivery record.
- **A fair comparison between weeks.** I match delivery dates across filings and keep each ingredient’s demand separate from its supplier split. The receiving review uses the order that was in force when the delivery was due.
- **A capacity plan that follows the orders.** Every delivery moved out of one kitchen goes into the other. I check the four limits again after each action so a faster oven cannot disguise a queue at the boxing station.
- **A way to check the decision.** The shift export carries the original audit ID. A separate Python notebook reproduces the Friday calculation independently of the JavaScript model.

I designed the workflow, defined the inventory and forecasting rules, and tested the handoff. I used AI assistance for implementation and testing. All quantities and service outcomes are simulated. In a live operation, I would track warning time, missed shortages and repeat counts across comparable shifts.

## Run Locally

Open [index.html](index.html) from a downloaded copy of this repository. The connected experience works offline as a single file, without an account, server or build step. The seven standalone entry points are [count/index.html](count/index.html), [forecast/index.html](forecast/index.html), [accuracy/index.html](accuracy/index.html), [receiving/index.html](receiving/index.html), [suppliers/index.html](suppliers/index.html), [weekly/index.html](weekly/index.html) and [network/index.html](network/index.html).

Use fictional data. The browser stores count drafts and snapshots locally. Export the shift plan, accuracy history, receiving log or capacity plan before refreshing those views. Older walkthrough entries are shown for reference when available, and the new count starts with fresh observations.

## Build and Verify

Edit the [landing page](portfolio/), [count source](count/src/), [forecast source](forecast/src/), [accuracy source](accuracy/src/), [receiving source](receiving/src/), [supplier source](suppliers/src/), [weekly source](weekly/src/) or [capacity source](network/src/), then regenerate the eight HTML files with Node.js 20 or newer. The [build scripts](scripts/) embed the models and interface in each page. The original `demo.html` and `project-writeup.html` links still open the count and its design notes.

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
