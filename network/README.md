# 07 · Beyond the First Location

[Open the two kitchens](index.html) · [Explore the full series](../index.html#network) · [Inspect the model](src/model.js)

Old Town’s order printer has reached ticket 210. Riverside has 90. The owner sees capacity for 320 pizzas and wants to say yes to another twenty. What can the team promise for the 5–8 PM rush?

I built this case around a tactical planning decision. Before adding a shift, I want to know which orders can move, which step would limit output after the move, and what it costs to protect service. The two pizzerias, demand, equipment, timings, prices and results are fictional.

## Play the opening Friday

| Choice | Old Town | Riverside | Orders at risk | Added cost | Where could the next 20 go? |
| --- | ---: | ---: | ---: | ---: | --- |
| Keep orders local | 210 | 90 | 50 | $0 | Resolve the Old Town queue first. |
| Split 150 / 150 | 150 | 150 | 0 | $60 | Up to ten at each shop. |
| Move the fewest | 160 | 140 | 0 | $50 | All twenty must fit Riverside’s service area under this assignment. |

The last two plans both cover 300 orders. An even split buys ten open slots at Old Town for $10. The decision depends on where the next customers need their pizzas.

Raise demand to **High**. The kitchens now have 330 orders. Riverside can add 30 prep slots, but its team can only box 180 pizzas. The usable increase is 20. Moving 71 deliveries and calling in the prep cook covers the rush for $131.

## Follow the constraint across 19 peak Fridays

One modeled Friday per month runs from February 2027 (M0) through August 2028 (M18). Select any month to edit it. Use **Apply recommendations** to change confirmed months in the current demand setting. **Undo batch** restores those choices until the next plan edit. Refreshing the page clears the trials.

- **April 2027** brings a festival near Riverside. At plan demand the team can move 40 deliveries back to Old Town.
- **May 2027** takes 40 regular oven slots out of service at Old Town. Its spare oven can run from April onward for $85 per service and adds 30 oven slots.
- **June 2027** stays pending until you open the supplier reply. The confirmed 28 kg of mozzarella covers 140 pizzas at Riverside. Move 30 deliveries to Old Town and run its spare oven for a combined $115.
- **July 2027** limits outbound transfers at Old Town to 34 of its 230 orders. At least 196 must stay. Even with the spare oven, the team can box only 180. Offer 16 customers a later pickup or ask whether a different shop works.
- **August 2027** adds 30 Riverside prep slots permanently. That gain replaces the $60 temporary prep shift. Adding both would count the improvement twice.
- **July 2028** brings 390 orders. Both shops can box 180 pizzas. At least 30 customers need another time unless the teams increase boxing capacity and check the next bottleneck.

## How to read the results

Each order represents one pizza. The demand settings scale each original kitchen forecast to 90%, 100% or 110%, rounded to whole orders. Normally 40% are eligible deliveries, rounded down. The pickup promotion reduces that share to 15% at Old Town in July 2027. The model assumes enough drivers for those deliveries. Everything else stays at the original kitchen.

A signed transfer leaves one queue and enters the other at $1 per delivery. Each kitchen’s limit is the smallest of dough prep, baking, boxing and confirmed mozzarella supply at 200 g per pizza. An unknown supply leaves only an upper bound. The model excludes that Friday from confirmed totals and recommendations until the supplier replies.

The model checks every eligible whole-order transfer and available combination of staffing and equipment. It first maximizes orders covered, then minimizes incremental cost, then prefers fewer reroutes. Each three-hour service stands alone. There is no carryover or shared budget between months.

| Demand after supplier confirmation | Orders at risk with no changes | Orders still at risk after recommendations | Fridays fully covered | Total added cost |
| --- | ---: | ---: | ---: | ---: |
| Low (90%) | 314 | 0 | 19 of 19 | $638 |
| Plan (100%) | 675 | 101 | 13 of 19 | $1,394 |
| High (110%) | 1,139 | 474 | 5 of 19 | $1,979 |

These totals cover 19 dinner rushes only. They exclude ordinary operating costs, capital purchases and any profit estimate.

## Check the handoff

**Save decision note** produces a text briefing for the selected month. **Export plan CSV** writes one row per shop per Friday. Compare the [opening file](examples/opening-plan.csv) with the [reviewed file](examples/reviewed-plan.csv). The first keeps every order local and leaves June supply pending. The second includes the reply and recommended plans at 100% demand.

For each month, `Net_in` sums to zero and `Assigned_orders` sums to `Original_orders`. Add `Local_action_USD` and `Outbound_delivery_USD` across both rows for the rush cost. The status applies to the whole Friday. Pending rows leave confirmed shortfalls and recommended actions blank.

From the repository root, run `node --test network/tests/model.cjs` for [the model checks](tests/model.cjs). After [installing the browser dependency](../README.md#build-and-verify), run `node tests/network.cjs` for [the offline walkthrough](../tests/network.cjs). Edit the files in [src](src/) and run `npm run build` to regenerate both pages.
