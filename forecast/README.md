# Before the Dinner Rush

**Inventory forecasting · Olivia N. Wright · Last Slice Pizzeria 02**

[**See the 7 PM warning**](https://wrig8202.github.io/inventory-count-tool/forecast/#brief) · [Test a busier dinner](https://wrig8202.github.io/inventory-count-tool/forecast/#simulate) · [Explore the series](https://wrig8202.github.io/inventory-count-tool/)

I wanted another planner to see a shortage coming between physical counts without calling me. I designed a browser-based forecast that separates observed stock, expected arrivals and confirmed receipts, then calculates the first service window the kitchen cannot cover.

![Friday’s 4 kg of mozzarella falls to 2 kg after lunch and reaches zero at 7 PM, leaving two hours and 2 kg of demand uncovered.](friday.svg)

**The decision.** Arrange one 2 kg case by 4 PM for a normal dinner. With 30% more dinner demand and a six-hour delivery delay, two cases cover Friday but leave 1.2 kg uncovered at Saturday lunch. The shift lead needs a Saturday plan too. All numbers are from a fictional scenario.

**My contribution.** Forecast logic, what-if analysis, receipt matching, count-to-plan handoff and verification. I used AI to assist development. JavaScript runs the model locally. A separate Python notebook checks Friday’s result.

[Case study](https://wrig8202.github.io/inventory-count-tool/forecast/) · [Design decisions](https://wrig8202.github.io/inventory-count-tool/forecast/#process) · [Forecast model](src/forecast.js) · [Python check](analysis/friday-check.ipynb) · [Tests](tests/coverage.cjs)

## Try it in two minutes

Open `forecast/index.html` in a browser and select **Try the demo**, or [start with the sample count](https://wrig8202.github.io/inventory-count-tool/forecast/#start).

1. Select **Start the forecast**. Friday's first projected gap is at **7 PM**. The kitchen is 2 kg short.
2. Select **See the forecast**. Compare the physical count with the system estimate. Change the horizon to seven days to see the next shipment.
3. Select **Test a change**, then **+30% rush**. Friday's dinner now falls short by 3.2 kg. Test a 4 PM pickup and check what happens to the shaded shortage window.
4. Select **Delay 6 hours**. Saturday's truck now arrives after lunch. Look at the other ingredients, too. A busier Friday affects the whole kitchen.
5. Review **Action center**. Print a shift plan or export its 21 daily inventory rows. The tool never places an order.

## Follow the same shelf into Case 03

The forecast uses the 4 kg physically counted. [Behind the Counter](../accuracy/) investigates why the record still showed 12 kg. Testing an earlier transfer time in that report never changes the planning quantity.

## Follow the dairy order into Case 04

[At the Back Door](../receiving/) uses this service model to compare two choices at one receiving door. Its v2 receipt carries the confirmed amount and original due time. Use its shift log for the exact Saturday gate and unload times.

## Bring your own opening count

Complete a full three-stop audit in [Before the First Order](https://wrig8202.github.io/inventory-count-tool/count/#start). Download the opening count CSV. In this demo select **Import count CSV**, review the weights and daily demand, then choose **Use this count**. Try the [full opening handoff](examples/opening-count-v2.csv) or an [older export](examples/opening-count.csv).

Every replay starts at 8 AM on a fictional Friday. The source date and audit ID identify the observation. The shift CSV carries them forward along with the daily rate and its source. The delivery schedule is fictional and stays separate from the opening quantities.

- **Full counts.** Version 2 requires one completed opening audit with all three locations verified. Area reviews, in-progress counts, mixed dates or audit IDs, and receipt rows are rejected. Post-count receipts belong to a separate receiving history. The forecast keeps the original opening stock.
- **Quantities.** A verified zero counts. Blank or negative weights are invalid. When a direct weight cannot be expressed as a container count to two decimals, the CSV leaves the container field empty. Otherwise the two quantities must agree.
- **Counting mode.** Assisted counts preserve the system comparison. Blind counts leave system stock unknown and disable that comparison.
- **Demand.** Daily_Demand_kg is optional for each ingredient. The model honors a zero, including in all comparisons. Only a missing rate falls back to the sample schedule below.
- **Earlier files.** The legacy detail importer sums distinct locations by ingredient. For old inventory totals and planning exports, confirm the quantities exclude incoming deliveries. Those formats omit receipt history and display a warning about potential double counting.
- **Privacy.** The browser parses the file locally. Resetting the scenario keeps imported balances and rates. Choosing the sample or refreshing clears the imported session. The file limit is 512 KiB and 499 observations.

## What the next shift can verify

The opening plan and the replay answer different questions. The plan asks what would happen if the schedule held. **Coverage** asks what is still credible at the selected time. The two views use the same opening record and demand schedule.

| Decision | Try this | What to look for |
| --- | --- | --- |
| Trust the inventory record? | Switch the opening source in Coverage. | The record hides Friday’s mozzarella shortage and suggests a sauce shortage the count rules out. Blind counts keep that comparison unknown. |
| Count again? | Replay Friday at 3 PM. Compare a shelf check of 1.5 kg of mozzarella with the estimate. | A 4 kg opening minus 2 kg served leaves 2 kg. A −0.5 kg discrepancy merits a targeted check of usage and receipts. |
| Rely on the truck? | Compare all scheduled supply, dispatched and received, then received only. | Without unconfirmed supply, sauce runs short Monday at 11 AM and flour Tuesday at 11 AM. An overdue load drops out until someone confirms it or revises its time. |
| Buy a whole case? | In **What if?**, apply **Both changes** to the unedited sample. | Friday needs 3.2 kg extra. Two cases cover the rush. The delay still leaves Saturday 1.2 kg short at 12:12 PM. |
| Did the supplier catch up? | In **Deliveries**, close the mozzarella shipment at 6 kg and receive a 2 kg sister-kitchen transfer. | Friday dinner is covered. The supplier is still 2 kg behind against the original 8 kg order. |

### Keep each event separate

- **Delivery CSV.** Import the [v2 count](examples/opening-count-v2.csv) first. In **Deliveries**, choose its [delivery file](examples/delivery-v2.csv) and select **Use this delivery**. The importer checks the audit ID, opening kg, reference, ingredient, original due time, quantity and receiving status. A linked file replaces the first order event. Importing it again has no additional effect. The example opening includes a 9 kg daily mozzarella rate, so its result differs from the default 6 kg example.
- **Timing.** The file records a due time only. The model assumes Saturday at 8 AM for the replay. On-order, in-transit, at-door and unloading states never establish a receipt. A held load with unknown timing stays out of the projection. **Part received** schedules only the balance for 24 hours later. **Received** closes the order at the actual quantity, including a short delivery.
- **Supply.** Confirmed receipts enter at their recorded or simulated time. A confirmed transfer from the other kitchen adds one pack at 4 PM. A proposed pickup drops out of observed stock at 4 PM unless confirmed. In Deliveries, mark it received to move the quantity from proposed to confirmed once. No external orders are submitted.
- **Coverage.** Days of supply use remaining demand today and then future days with positive demand. The lower-bound sign means stock lasts through the horizon. The opening demo’s levels carry forward. Under one day is critical, under 1.5 calls for expediting and under three is a watch. A red cell shows unmet kg. Other cells show closing kg. The filter and selected horizon also apply to the coverage CSV.
- **Dates.** Edit the seven base demand values in Inventory outlook. Zero is honored. A blank uses the original rate. The optional 14-day Coverage view rolls the balance forward and repeats the baseline schedule in week two. This is a simulated Friday-to-Thursday calendar, independent of the source file date.

### Preserve the evidence

- **Full follow-up counts** compare all three observations with expected stock at the checkpoint. The comparison freezes opening kg, posted receipts, estimated use, physical stock and the difference. Export the history from Coverage. These observations never silently replace the opening record.
- **Supplier history** shows fictional closed days ending Thursday before the replay. Choose 7, 30 or 90 days. The period starts at zero for each supplier. In the last seven days, Dairy A delivered 20 of 22 kg and Dairy B delivered 22 of 20 kg. A total of 42 kg hides both discrepancies. The CSV shows each daily balance. Current scenarios never rewrite closed history.
- **Plan snapshots** in Action center let you compare a saved scenario with the current one. The changes CSV separates daily demand, supply, closing stock and unmet quantities. The printable shift plan and its separate CSV remain tied to the seven-day Friday plan.
- **Reset scenario** restores the inputs from the opening record and any linked delivery. It preserves saved comparisons and the pinned plan in the current tab. Importing another count, choosing the sample or reloading starts a fresh session. Save any CSVs you need before leaving.


## Why I built it

Counting stock was only the first step in the manufacturing problem that inspired this case. I wanted someone covering my shift to identify a potential shortage without calling me or asking the team to repeat a full count. That requires a trustworthy starting point, a forecast that respects timing, and a practical handoff.

I translated the decision into a fictional pizzeria. My contribution includes defining the workflow, choosing the forecasting rules, connecting the two demonstrations and designing checks for missing data and timing errors. Development was AI-assisted.

### The service model

| Ingredient | Opening count | System | Daily need | Scheduled replenishment at 8 AM |
| --- | ---: | ---: | ---: | --- |
| Mozzarella | 4 kg | 12 kg | 6 kg | Sat 8 kg, Sun 12 kg, Tue 12 kg, Thu 6 kg |
| Flour | 100 kg | 100 kg | 25 kg | Tue 100 kg |
| Tomato sauce | 9 kg | 0 kg | 3 kg | Mon 12 kg |

Demand is uniform during each service. Lunch runs from 11 AM to 2 PM and uses one third of normal daily demand. Dinner runs from 5 PM to 9 PM and uses the remaining two thirds. The rush slider applies to Friday dinner for all ingredients. A first-load edit or a 4 PM pickup applies only to the selected ingredient. Later scheduled loads stay fixed.

The engine splits each day at service boundaries and delivery times. Within each interval it serves the lesser of available stock and demand, records missed demand, then adds arrivals at the boundary. Projected stock never goes negative. A zero closing balance can be fully served. A later receipt cannot erase a missed order. The display rounds times to the nearest minute. The quick pickup rounds up to the next 0.01 kg. The comparison also offers a whole-pack alternative.

The comparisons answer different questions.

- **System stock** runs the same plan with the recorded opening balance.
- **Original forecast** runs the current physical count against normal demand and unedited deliveries.
- **No unconfirmed supplier loads** keeps posted receipts, local transfers and the proposed pickup. It removes pending supplier shipments.

### How I would validate impact

Measure advance warning, false alerts, missed shortages, requests for extra counts and the ability of a second planner to make the handoff. The demo uses synthetic data, continuous consumption during service, and independent ingredient demand. It does not estimate live savings, incorporate spoilage or convert missed kilograms into lost orders. The sample 7 PM estimate depends on the stated assumptions.

## Source and verification

| Path | Purpose |
| --- | --- |
| `src/forecast.js` | Pure JavaScript event model, schedule and CSV parser |
| `src/app.js`, `src/review.js` | Navigation, replay controls, chart, import, print and exports |
| `src/dock.js` | Identity and quantity checks for a separate delivery CSV |
| `src/coverage.js`, `src/compare.js` | Time checkpoints, day coverage, count checks and snapshot comparisons |
| `src/history.js`, `src/stress.js` | Independent supplier histories and whole-pack scenario tests |
| `src/page.html`, `src/receipt.html` | Case study, interactive demo, methods and service ticket |
| `src/base.css`, `src/style.css` | Shared visual styling and responsive controls |
| `analysis/friday-check.ipynb` | Independent Python check with executed results, using only the standard library |
| `tests/` | Forecast invariants, CSV fixtures, Playwright interface and round-trip tests |

Use the [root build and test commands](../README.md#build-and-verify). The tests export two fresh counts from the companion demo and import them into this forecast. Set `FIRST_DEMO` to the path of an older downloaded demo to check its exports instead. The suite also checks the scenario controls, offline operation, the shift CSV and layouts from 320 to 1440 pixels.

The [connected experience](https://wrig8202.github.io/inventory-count-tool/) also works offline as a single HTML file. Its embedded forecast accepts the completed walk directly, including demand changes. Starting with a new count resets the scenario.

[Olivia N. Wright](https://oliviawright.me) · [GitHub profile](https://github.com/wrig8202)
