# The Missing Ingredient

**Last Slice Pizzeria · Case 05 · Supplier reliability**

Clover Dairy quoted $44 for the same eight kilos of mozzarella that Bell Meadow offered for $48. In [At the Back Door](../receiving/README.md), the kitchen counted three two-kilo cases against four on the slip. Would you still give Clover the next order?

Open [the connected demo](../index.html#suppliers) or [the standalone case](index.html) locally. Pick a dairy, select any Saturday in the scorecard and test how much a backup pickup would need to cost before you switch.

![Clover leads on punctuality, 11 orders to 10. Bell Meadow leads on orders delivered on time and in full, 10 to 7.](compare.svg)

## What the kitchen can verify

The two histories are parallel fictional trials. Each trial covers the same 8 kg requirement per Saturday. The kitchen needs 96 kg over twelve weeks, so adding the two suppliers together would double demand. Use the most recent four, eight or twelve Saturdays ending December 19, 2026. The shorter windows restart each balance at zero.

| Measure | Clover Dairy | Bell Meadow |
| --- | ---: | ---: |
| At the gate by 8 AM | 11/12 | 10/12 |
| At least 8 kg received | 7/12 | 11/12 |
| Both on the same order (OTIF) | 7/12 | 10/12 |
| Ordered | 96 kg | 96 kg |
| Received | 88 kg | 94 kg |
| Net balance | −8 kg | −2 kg |
| Total missing across short orders | 10 kg | 2 kg |
| Short orders | 5 | 1 |

Clover’s extra case on October 24 improves the running balance by 2 kg. It cannot cover October 10 retroactively. Each order contributes its actual quantity minus eight to the running balance. Gross shortages count only the missing kilos on each short order. A red dot on the chart marks a drop in the balance.

## What changes with the receiving decision

The gate scan fixes supplier punctuality. Stock becomes usable at receipt confirmation. The comparison assumes fifteen minutes from gate to posting for the simulated rows. Clover’s final row comes from the Saturday shift in Case 04. The [owner story](../index.html#owner-4) carries your unloading order and van delay into the price comparison. A direct start at 05 uses a labeled dairy-first sample, with the van at the gate at 11:45 AM and the receipt posted at noon.

In the connected version, confirm the three dairy cases in Case 04 and select **Review Clover Dairy in Case 05**. For the standalone case, export the shift log and choose **Import shift log** in Case 05. The [sample shift log](examples/case-04-shift.csv) unloads flour first. The same 6 kg becomes available at 12:30 PM, after the default prep deadline. This changes how much the cook must buy locally without changing the supplier’s OTIF score.

For a CSV import, only a matching, confirmed DEMO-01 receipt can replace the last Clover order. A shift never adds a thirteenth week. The calendar date is assigned for the fictional comparison. The shift log’s cumulative shortage minutes span all ingredients through the dairy receipt. They are independent of the cost replay.

## What a pickup costs

Each Saturday gets a fresh 8 kg requirement. Assume the dairy credits unused kilos, the kitchen pays only for the quantity ready by the deadline up to 8 kg and a local shop can fill the remaining gap in one trip. The default deadline is 12:15 PM. A local kilo costs $9 and a trip costs $12. This scenario excludes carryover, waste and lost sales. A real buyer would verify credit terms, backup availability and the time required for a pickup.

| Twelve-week replay | Clover Dairy | Bell Meadow |
| --- | ---: | ---: |
| Quote for all 96 kg | $528 | $576 |
| Dairy payment | 86 kg × $5.50 = $473 | 94 kg × $6 = $564 |
| Local cheese | 10 kg × $9 = $90 | 2 kg × $9 = $18 |
| Pickup fees | 5 × $12 = $60 | 1 × $12 = $12 |
| Modeled total | **$623** | **$594** |

In this noon sample, before pickup fees, Clover costs $19 less. Its four additional trips erase that advantage at $4.75 each. At the default fee, Bell Meadow costs $29 less. The recommendation is a four-Saturday trial. Check the next four receipts and the actual pickup expense before committing to a longer agreement.

If you unload flour first or the dairy van arrives at 12:15 PM, cheese reaches the kitchen at 12:30 PM. Missing prep means replacing all 8 kg locally. The extra six kilos at $9 instead of $5.50 add $21. At $12 per trip Bell Meadow saves $50. At $4 per trip, the timing changes the choice. Clover saves $3 with a noon receipt, while Bell Meadow saves $18 with a 12:30 receipt.

## Reproduce the decision

The [exported sample orders](examples/orders.csv) include gate times, quantities, running balances, purchasing assumptions and costs. **Save purchasing note** captures the visitor’s choice and recommendation. Neither action transmits an order. A refresh restores the sample.

- [Order and cost model](src/model.js) uses integer cents, whole kilograms and local minutes after midnight.
- [Shift log validation](src/log.js) checks the audit, order identity, event sequence and quantities before a replacement.
- [Model tests](tests/model.cjs), [import tests](tests/log.cjs) and [browser tests](../tests/suppliers.cjs) cover the comparison, exports, responsive layout and Case 04 handoff. Run `npm run verify` from the [project root](../README.md) after installing the development dependency and Chromium.

All suppliers, orders, prices and outcomes are fictional. Designed by Olivia N. Wright with AI assistance for development and testing.
