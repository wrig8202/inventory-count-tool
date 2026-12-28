# Last Slice Pizzeria

An interactive story by [Olivia N. Wright](https://oliviawright.me), industrial engineer · v2.10.0

**Congratulations. You own a pizza shop.** It’s Friday. Your records say 112 kg of ingredients. Your crew counted 113 kg. Ready to open?

[**Run Last Slice →**](https://wrig8202.github.io/inventory-count-tool/) · [Explore all seven projects](https://wrig8202.github.io/inventory-count-tool/#overview)

Make a call and see what happens. Follow the story from your first dinner rush to opening a second kitchen. You can try a full simulation at any point and use **Your story** to return. Revisit your choices in [your shift book](https://wrig8202.github.io/inventory-count-tool/#owner-end).

After the seventh call, the phone rings again. Can you take Order 301 for pickup at Old Town? Try it in the shift book, then change the split to see which deliveries have to move.

## Explore the Shop

| Story | Your call | Full simulation | Evidence |
| --- | --- | --- | --- |
| [01 · Before the First Order](https://wrig8202.github.io/inventory-count-tool/#owner-1) | Would you open the doors? | [Count](https://wrig8202.github.io/inventory-count-tool/#case) | [Counting rules](count/README.md) · [Model](count/src/count.js) |
| [02 · Before the Dinner Rush](https://wrig8202.github.io/inventory-count-tool/#owner-2) | Will your cheese last through dinner? | [Forecast](https://wrig8202.github.io/inventory-count-tool/#forecast) | [Forecast assumptions](forecast/README.md) · [Model](forecast/src/forecast.js) · [Python check](forecast/analysis/friday-check.ipynb) |
| [03 · Behind the Counter](https://wrig8202.github.io/inventory-count-tool/#owner-3) | Why does the same shelf come up short? | [Accuracy](https://wrig8202.github.io/inventory-count-tool/#accuracy) | [Accuracy rules](accuracy/README.md) · [Model](accuracy/src/model.js) · [Opening history](accuracy/examples/opening-history.csv) |
| [04 · At the Back Door](https://wrig8202.github.io/inventory-count-tool/#owner-4) | Which van gets your only door? | [Receiving](https://wrig8202.github.io/inventory-count-tool/#receiving) | [Board rules](receiving/README.md) · [Model](receiving/src/model.js) · [Browser tests](tests/receiving.cjs) |
| [05 · The Missing Ingredient](https://wrig8202.github.io/inventory-count-tool/#owner-5) | Would you pay more for a reliable dairy? | [Suppliers](https://wrig8202.github.io/inventory-count-tool/#suppliers) | [Scorecard rules](suppliers/README.md) · [Model](suppliers/src/model.js) · [Order history](suppliers/examples/orders.csv) |
| [06 · The Friday Effect](https://wrig8202.github.io/inventory-count-tool/#owner-6) | Does a bigger order mean you need more dough? | [Weekly orders](https://wrig8202.github.io/inventory-count-tool/#weekly) | [Planning rules](weekly/README.md) · [Model](weekly/src/model.js) · [Four filings](weekly/examples/wednesday-filings.csv) |
| [07 · Beyond the First Location](https://wrig8202.github.io/inventory-count-tool/#owner-7) | Which orders can your second kitchen take? | [Capacity](https://wrig8202.github.io/inventory-count-tool/index.html#network) | [Planning rules](network/README.md) · [Model](network/src/model.js) · [Reviewed plan](network/examples/reviewed-plan.csv) |

## Why I Built It

In manufacturing, I wanted another planner to spot a shortage between physical counts without repeating the walk or calling me. I moved that problem into a fictional pizzeria so you can follow a single observation from the cooler to a shift plan.

[Count the kitchen yourself](https://wrig8202.github.io/inventory-count-tool/#start), then [test a busier dinner](https://wrig8202.github.io/inventory-count-tool/forecast/#simulate). What changes if the delivery is six hours late?

<details>
<summary>See the Friday calculation and try the other scenarios</summary>

[![The recorded balance predicts 6 kg of mozzarella left at close. The physical count predicts a shortage at 7 PM and 2 kg of unmet demand.](portfolio/friday.svg)](https://wrig8202.github.io/inventory-count-tool/#overview)

On the [project overview](https://wrig8202.github.io/inventory-count-tool/#overview), switch between **On file** and **Counted**. Friday demand stays at 6 kg. The 8 kg discrepancy tells you what to investigate. The 2 kg shortage tells you how much cheese to buy. One case by 4 PM covers a normal Friday. With a 30% dinner rush and a six-hour delay, even two cases leave 1.2 kg of demand uncovered at Saturday lunch.

- Check four Fridays of prep tickets. Would recording transfers immediately explain every missing kilo?
- Try a later dairy arrival. Watch the receiving replay, count the delivery, then change the cost of a backup trip to see when the cheaper dairy wins.
- Trace Friday’s extra 8 kg across two orders. Cover Thursday, then check the flour and cheese plans before deciding how much dough to mix.
- Compare a 150 / 150 split with moving the fewest deliveries. Check July 2027 and July 2028 for limits on pickups and boxing.

</details>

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

Your shift book keeps choices in this tab when session storage is available. Sharing a chapter link opens the example without sharing your choices. From dinner onward, you can open the full tool with your story choices. When a different trial is open, choose whether to resume it or use your story. The receiving decision and van delay determine when the cheese is ready for the supplier comparison. A direct start at 05 uses a labeled noon sample. Order 301 is a trial. It leaves your seven decisions intact and resets when you reload the page. Restarting the story leaves count drafts intact.

A complete [count](https://wrig8202.github.io/inventory-count-tool/count/) can supply the [forecast](https://wrig8202.github.io/inventory-count-tool/forecast/) and the receiving board. A complete assisted count can also start the [accuracy review](accuracy/index.html). To work across standalone tools, export the count CSV and choose **Import count CSV** in the forecast, or try the [sample opening](forecast/examples/opening-count-v2.csv). The forecast accepts earlier exports. The accuracy report needs version 2 to verify scope and completion.

Use fictional data. The browser stores count drafts and snapshots locally. Export the shift plan, accuracy history, receiving log or capacity plan before refreshing those views. Older walkthrough entries are shown for reference when available, and the new count starts with fresh observations.

## Build and Verify

The [owner story](portfolio/owner.html) is embedded by [the owner build script](scripts/owner.cjs). The [social image script](scripts/share.cjs) renders the shop illustration for link previews with Chromium. The [navigation script](scripts/strip.cjs) connects the detailed tools. Click the byline for my role and the design choices behind the project. The [owner walkthrough test](tests/owner.cjs) checks the story, return links, forecast reload, late delivery, supplier pricing, capacity plan, both Order 301 outcomes and the shift book at three screen widths.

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
