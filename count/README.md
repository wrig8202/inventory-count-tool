# Before the First Order

**Inventory reconciliation · Olivia N. Wright · Last Slice Pizzeria 01**

[**See the opening results**](https://wrig8202.github.io/inventory-count-tool/count/#sample) · [Try the count](https://wrig8202.github.io/inventory-count-tool/count/#start) · [Explore the series](https://wrig8202.github.io/inventory-count-tool/)

I shadowed a manufacturing inventory count and saw the team lose time tracking a disagreement back to its source. I built a workflow that keeps the physical observation, location and expected quantity together. A second person can investigate without repeating the walk.

![Three count differences in kg. Mozzarella −8, flour 0 and tomato sauce +9. Net +1, absolute differences 17.](opening.svg)

**The decision.** Check the walk-in cooler first. The kitchen has 4 kg of mozzarella against 6 kg of Friday demand. The 9 kg of extra sauce explains how a total can hide that risk. All kitchen quantities are fictional.

**My contribution.** Floor observation, workflow design, counting rules, implementation and validation. I used AI to help develop the code and tests. The demo runs in a browser with local storage and no backend.

[Read the case study](https://wrig8202.github.io/inventory-count-tool/count/) · [Design decisions](https://wrig8202.github.io/inventory-count-tool/count/#process) · [Counting model](src/count.js) · [Validation tests](tests/count.cjs)

## Try the walk

Open `count/index.html` and select **Try the demo**, or use the links above. **See sample results** loads a temporary completed example without changing your draft. **Start the opening count** lets you supply every observation.

| Stop | Sample observation | Physical stock | System | Difference |
| --- | --- | ---: | ---: | ---: |
| Walk-in cooler | 2 cases of mozzarella | 4 kg | 12 kg | −8 kg |
| Dry storage | 4 bags of flour | 100 kg | 100 kg | 0 kg |
| Prep station | 3 tubs of tomato sauce | 9 kg | 0 kg | +9 kg |

Save each stop, review the opening brief, then select **Download count CSV**. Choose **Import count CSV** in *Before the Dinner Rush* to start a seven-day forecast with your own counts.

In the connected demo, choose **Review accuracy** after a full assisted opening. [Behind the Counter](../accuracy/) preserves the audit ID and compares it with earlier full openings. In the standalone version choose **Import counts** in the accuracy report and select the opening CSVs together.

Try changing the first two quantities to six cases and zero bags. Flour becomes the first planning concern. A shift lead should see the issue that needs attention even when it changes.

A full opening also unlocks **Choose a delivery** in the connected series. [At the Back Door](../receiving/) uses the opening weights and rates for a separate Saturday shift. Edits to this case’s delivery review remain separate.

## How the decisions work

- **Count settings.** A full count covers all three locations. An area check can cover one or two. A completed area check can be extended to the whole kitchen without losing earlier work. A blind count omits all expected balances and variances.
- **Walk.** Select a stop to jump or return. Record up to two decimals in containers or kilograms. Zero means inspected and empty. Unvisited stops and pending edits cannot establish inventory. When converting would lose precision, keep the original unit. Revisions replace the prior observation.
- **Location review.** Compare verified stops and flag capacity exceptions. The default tolerance is exact. Optional container tolerances affect the review metric only. Kilogram differences remain visible. Repeat flags use other full, assisted snapshots saved in this browser.
- **Inventory health.** Once the kitchen is verified, review the lowest days of stock first. Daily demand is editable, and a value of zero means no planned consumption. The alert preview lists items below 1.5 days. Nothing is sent. Coverage is an opening ratio. The second case models when stock actually runs short.
- **Delivery review.** Walk through an 8 kg Saturday delivery. At the door and unloading are distinct from confirmed receipt. A partial receipt can be recorded and reversed. The receipt simulation excludes consumption. Opening quantities and the planning file stay unchanged.
- **Drafts and snapshots.** The current draft saves locally, including pending edits. Save a completed review as a snapshot to reopen later. The latest 12 snapshots are kept in the same browser. A downloaded v2 JSON backup allows transfer to another device. Older workspace backups are incompatible. Use fictional observations only.

## CSV handoff, version 2

The opening export preserves the original public count fields and adds audit ID, scope, completion, snapshot type, selected and checked stop counts, schema version and daily demand. Only a full, complete opening balance can start a forecast. Review and delivery exports serve different purposes.

**Counted_kg** is the physical balance. **SYS_kg** stays blank for blind counts. A direct weight that cannot be represented exactly with two container decimals leaves the container field blank. In the opening export, a verified zero is always a number. Daily_Demand_kg carries each ingredient’s selected rate. The optional delivery CSV updates the first mozzarella shipment separately in the forecast. An arrival alone gives no receipt credit.

## Evidence and limitations

The sample demonstrates a 17 kg sum of absolute differences and 0.67 days of mozzarella at the opening rate. These are synthetic outputs. The original workflow took roughly two hours. I would measure repeat checks, reconciliation time and recurrence over comparable audits before claiming operational savings.

The public demo has three fixed stations and one simulated receipt. It stores data locally with no identity service, shared server, automated ordering or external email. My contribution included workflow design, reconciliation rules, user experience and validation. I used AI assistance during development.

## Source and tests

The model lives in [count.js](src/count.js). The interface and accessibility controls live in [app.js](src/app.js), [page.html](src/page.html) and the accompanying styles. The case and process sections have separate editable fragments.

Use the [root build and test commands](../README.md#build-and-verify). The browser tests cover draft recovery, alternative count modes, comparison, demand changes, backup validation, receipt reversal, exports and responsive layouts. The [connected demo](https://wrig8202.github.io/inventory-count-tool/) carries a completed count directly into the forecast. Use the CSV download when opening the two demos separately.

[Portfolio](https://oliviawright.me) · [GitHub profile](https://github.com/wrig8202)
