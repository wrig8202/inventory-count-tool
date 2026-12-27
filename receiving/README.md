# At the Back Door

**Receiving priorities · Olivia N. Wright · Last Slice Pizzeria 04**

[Standalone case](index.html) · [Connected series](../index.html) · [Receiving rules](src/model.js) · [Tests](tests/model.cjs)

The flour driver has already waited 25 minutes. The dairy van is still on the road. Would you leave your only door empty for another 15 minutes?

I built this case around a decision a receiving crew can make before an inventory adjustment ever appears. The board ties an ingredient at risk to a specific vehicle, then keeps the yard, the door and usable stock separate until a receiver counts the load.

![The flour van waits at Last Slice Pizzeria’s only receiving door](door.svg)

## Run a shift

1. Choose **Unload flour now** or **Wait for dairy**. Compare the two timelines, then change the dairy ETA to 12:15 PM. At that point the entire flour unload fits inside the wait.
2. Pick an order to run. Advance the simulated clock, start the unload and compare the physical package tally with the order. Only a confirmed tally changes the kitchen balance.
3. Verify R-08 against the corrected dispatch record. Until the ID matches, this van contributes to the vehicle count and stays out of the reported ingredient totals.
4. Finish the shift and compare the two schedules using actual quantities. Save the event log and follow up on the dairy shortage.
5. **Watch replay** runs a separate 12-step example in a loop. Pause, advance or return to your shift. **TV view** expands your own board. Escape returns to the page.

## Why leave a door idle?

Friday starts with the same 4 kg of mozzarella from the [opening count](../count/examples/opening-assisted.csv). The kitchen collects another 4 kg at 4 PM and uses 7.2 kg during Friday’s lunch and 30% busier dinner. Saturday opens with 0.8 kg. At the lunch rate of 2 kg over three hours, the kitchen runs out at **12:12 PM** without a receipt.

| Dairy ETA | Dairy first, ready | Flour first, dairy ready | Lunch gap with dairy first | Lunch gap with flour first |
| --- | --- | --- | ---: | ---: |
| 11:45 AM | Noon | 12:30 PM | 0 min | 18 min |
| Noon | 12:15 PM | 12:30 PM | 3 min | 18 min |
| 12:15 PM | 12:30 PM | 12:30 PM | 18 min | 18 min |
| 12:30 PM | 12:45 PM | 12:45 PM | 33 min | 33 min |
| 12:45 PM | 1 PM | 1 PM | 48 min | 48 min |

The crew handles one van at a time. Flour takes 45 minutes, dairy 15 and sauce 20. A gate or quantity check takes no simulated time. The two alternatives put sauce last, assuming its paperwork is resolved in time. If neither order can protect lunch, the crew needs a second source of supply.

## Board rules

- **HOT** means the current modeled balance covers less than one day of positive Saturday demand. Days of stock divide usable kg by the daily rate. An ingredient with no demand gets no ratio.
- **Pipeline** counts each van once. A gate arrival makes a vehicle eligible for review. A matched manifest supplies an expected quantity. An unload ends with a physical tally. The inventory balance changes when the receiver confirms that tally.
- **Schedule comparison** sums missing minutes per ingredient during lunch. A simultaneous gap in two ingredients counts twice. Ties favor the waiting flour van. This compares two specified queues. It does not optimize every possible route.
- **Receipt evidence** stays independent of the order. The fictional dairy van delivers three 2 kg cases against four ordered. The event log records the 2 kg shortfall for the next case on supplier reliability.

## Connected files

Use **Choose a delivery** on a full opening brief in the connected series, or import one full v2 opening CSV in this case. Both assisted and blind counts supply physical weights. The count ID, stock and daily demand flow through. Blank rates use the series defaults. The Friday pickup, rush, early flour and sauce orders and delayed dairy arrival belong to this simulation. It runs independently of unsaved forecast edits.

After confirming the dairy load, export **Matching opening CSV** and **Case 02 receipt CSV**. In [Before the Dinner Rush](../forecast/), import the count first and the delivery second. The v2 receipt records the original Saturday 8 AM due time and actual quantity. Case 02 applies it at the due time. Use the **shift log** for the actual simulated times, receipt differences and cumulative uncovered minutes. The log keeps earlier missed demand even after a receipt.

The board runs in memory without live feeds or a server. Reloading clears the shift. Use fictional data only. All operational results are simulated. I designed the workflow and used AI assistance for implementation and tests.
