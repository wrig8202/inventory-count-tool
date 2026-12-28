# The Friday Effect

**Case 06 · Last Slice Pizzeria · Weekly order changes**

Two Wednesday orders for the same Friday show 8 kg and 16 kg of mozzarella. The prep lead wants to know whether to plan for more pizzas. Start with a guess, then follow the dated records to see what the kitchen can actually conclude.

Open [the connected case](../index.html#weekly) or [the independent version](index.html) in a browser. The experience works offline. All names, dates, plans and receipts are fictional.

## Follow one decision

1. Select **A delivery moved**. On the Jan 10–16 comparison, open Tuesday and Friday. The buyer removed 8 kg from Tuesday and added 8 kg to Friday on the same dairy contract. Both weekly orders total 32 kg. The two kitchen plans also call for 32 kg each. Planned mozzarella use on Friday stays at 6 kg. Select **Flour** for that same week. Friday’s planned flour use rose from 15 kg to 40 kg. Ask the prep lead where the extra flour is going before changing the dough batch. A plan alone cannot establish actual sales.
2. Select **Mozzarella** again and open **Prep coverage**. With 8 kg on hand at the start of Sunday, the new schedule runs 4 kg short by Thursday. Move two 2 kg cases from Friday to Tuesday. This leaves 12 kg for Friday and closes the gap with the same 32 kg order.
3. Choose **Check actual receipts**. The original filing still calls for 16 kg on Friday. A Friday delivery of 8 kg and a Saturday scan of 6 kg at 06:55 yield 14 kg for Friday. The 07:00 receipt belongs to Saturday. The shortfall follows the revision, so it cannot explain the earlier change.
4. Return to **Order changes**, then select Jan 17–23. Friday's order also rose by 8 kg here. This time the kitchen's planned use grew by 8 kg, too. Check the latest Wednesday filing before evaluating the dairy.

## What changes between filings

The Dec 30, 2026 order covers Jan 3–23, 2027. The Jan 6 revision covers Jan 10–30. Compare only the fourteen common delivery dates. Each change equals the later quantity minus the earlier quantity. Quantities in this case are whole kilograms.

| Week | Ingredient | Order evidence | Demand evidence |
| --- | --- | --- | --- |
| Jan 10–16 | Mozzarella | 8 kg moved from Tuesday to Friday | Unchanged |
| Jan 10–16 | Flour | 25 kg added on Friday | Planned use rose by 25 kg |
| Jan 10–16 | Tomato sauce | Red Row gave up 6 kg to Orchard Foods | Unchanged across both suppliers |
| Jan 17–23 | Mozzarella | 8 kg added on Friday | Planned use rose by 8 kg |
| Jan 17–23 | Flour | 25 kg added on Friday | Jan 6 demand file missing |
| Jan 17–23 | Tomato sauce | 6 kg moved from Monday to Friday | Unchanged |

Each ingredient has one demand plan per filing. Comparing supplier quantities separately lets the buyer see a transfer between suppliers without double-counting kitchen use. A missing forecast leaves the demand change and simulated coverage unknown. The comparison establishes which quantities changed. Inferring a buyer's motive or actual customer demand would require more evidence.

## How the coverage trial works

The model adds deliveries and subtracts planned use from the previous balance. It assumes stock arrives before daily prep. The Dec 30 schedule, the Jan 6 revision and the trial face the same Jan 6 demand. Negative balances show how much cumulative demand remains uncovered. The running balance can recover mathematically even if the shop lost an order earlier.

The trial checks every whole-pack move from Friday to Tuesday and returns the smallest move with no negative daily closes. It keeps the weekly quantity fixed. A shortage before Tuesday or insufficient supply for the whole week can make every move fail. In that case, verify the opening count or arrange additional supply. A zero balance covers the modeled demand with no buffer.

## Why the receipt baseline changes

The receipt review covers four complete Sunday–Saturday weeks in January, starting Jan 3, 10, 17 and 24. Each week uses its own preceding Wednesday filing. For Jan 22, the Jan 6 order shows 16 kg, the Jan 13 filing shows 12 kg, and the dairy delivered all 12 kg. Applying the Jan 6 comparison to this receipt would wrongly flag a 4 kg shortage.

An operating day runs from 07:00 local time up to, but excluding, the next 07:00. Split receipts add to one operating day without duplicating the order. A documented zero is different from a missing record. Any missing day leaves the weekly received total and variance open. A zero weekly variance can still hide a late shipment, as the Jan 15 flour delivery illustrates.

## Inspect the evidence

- [Four Wednesday filings](examples/wednesday-filings.csv) contain 252 ingredient-date records with supplier allocations and planned use.
- [January receipts](examples/january-receipts.csv) contain 84 ingredient-days, their filed quantities, coverage and available timestamps.
- **Current comparison CSV** keeps both filings, demand, individual suppliers and the trial together for the selected week. **Save review note** records the visitor’s initial answer, selected comparison, coverage trial and selected receipt review. Changes stay in the browser until refresh.

The [comparison model](src/model.js) and [receipts model](src/receipts.js) run independently of the interface. Run `npm run verify` from the [project root](../README.md) to check the [order model](tests/model.cjs), [receipt boundaries](tests/receipts.cjs) and [browser workflow](../tests/weekly.cjs).

Designed by Olivia N. Wright with AI assistance for implementation and testing.
