# Behind the Counter

**Inventory accuracy · Olivia N. Wright · Last Slice Pizzeria 03**

[Open the standalone case](index.html) · [Explore the series](../index.html) · [Sample opening history](examples/opening-history.csv) · [Calculation model](src/model.js)

On Friday morning, the kitchen comes out one kilo ahead. There’s enough flour to make the inventory report look reassuring. The cooler has just four kilos of mozzarella against twelve on file.

Case 01 established what was there. Case 02 showed when dinner service would run short. I built this third case around the next question a shift lead would ask. **Why do our records keep drifting?**

![Recorded Friday mozzarella shortages of 2, 4, 6 and 8 kg. Recording transfers at movement time would leave 0, 0, 0 and 2 kg unexplained.](fridays.svg)

## Try both leads

1. Open the downloaded series and select **03 · Accuracy**. Or open this directory’s HTML file directly in a browser.
2. Follow **Tomato sauce**. The heaviest gap is the first time the team found sauce with zero on file. Compare the three tubs with the batch log.
3. Follow **Mozzarella**. The cooler was short on all four Fridays and matched on the other 18 mornings. Check the prep tickets.
4. Switch between **As recorded** and **Post at transfer**. An earlier posting would reconcile three openings. **Save shift note** captures the fourth ticket and a follow-up test.
5. Select **Check all 22 openings**. Filter to the cooler and select a previous Friday. Recurrence and exported detail use only dates through that opening. The calendar stays available for navigation.

## What the report measures

| Friday, Dec 18 | On file | Counted | Counted minus recorded | Earlier finding of this type |
| --- | ---: | ---: | ---: | --- |
| Mozzarella · Cooler | 12 kg | 4 kg | −8 kg | Nov 27, Dec 4 and Dec 11 |
| Flour · Dry storage | 100 kg | 100 kg | 0 kg | Exact match |
| Tomato sauce · Prep | 0 kg | 9 kg | +9 kg | First off-book finding |
| **Kitchen** | **112 kg** | **113 kg** | **+1 kg** | **1 of 3 exact** |

- **Total gap** adds the sizes of the differences, so a surplus cannot cancel a shortage. Friday’s total is 17 kg.
- **Weight agreement** divides the sum of the smaller weight at each location by the sum of the larger weight at each location. Friday’s result is (4 + 100 + 0) ÷ (12 + 100 + 9) = **86.0%**. The flour shelf contributes 100 of the 104 kg in agreement.
- **Exact matches** count every verified location with equal weights, including two checked zeros. An all-zero selection has no weight percentage.
- **Repeat findings** require an earlier eligible date with the same ingredient, location and type. A positive count against zero on file is off book. Zero counted against positive stock is missing. When two positive quantities disagree, either direction counts as a quantity difference.
- **Prior change** compares the selected scope with the previous eligible opening in percentage points. Missing days remain empty.

## Why leave 2 kg open?

On Dec 18, ticket T-095 shows 6 kg moving from the cooler at 7:50 AM. The record changed at 8:14 AM, after the 8 AM count. Posting at transfer would reduce the recorded balance to 6 kg. The team counted 4 kg.

Across the four openings, that timing hypothesis could account for 18 of 20 kg of cumulative discrepancies. These are observations on separate days. They do not establish a cumulative physical loss. Recount the remaining exception, verify the destination, and compare the next three Friday openings after recording transfers as they happen.

Case 02’s 2 kg of unmet dinner demand is a separate calculation. The planning balance stays at the observed 4 kg. All counts, movements and outcomes are fictional. Timing alone cannot establish a cause or realized improvement.

## Data and safeguards

- The integrated **Review accuracy** action uses the current full assisted opening and earlier eligible saved snapshots. The unchanged Case 01 example uses the same December 18 quantities and carries its own audit ID into the fictional history. Edited quantities leave the guided story.
- **Import counts** accepts one or more Case 01 v2 CSVs in one selection. Use fictional data. Each eligible count must be full, complete, assisted and taken at opening. Every fixed ingredient and station must appear once. The [example](examples/opening-history.csv) includes an area check and a blind count so the exclusion reasons can be inspected.
- Repeat exports of the same ID and same normalized balances count once. Conflicting eligible exports sharing an ID block import. For distinct IDs on the same date, the reviewer chooses one. Preview or cancel before replacing the report. The import limits are 100 files, 2 MB total, 3,000 data rows per file and 1,000 eligible dates.
- Imported data stays in memory for this tab. The analysis retains only audit IDs, dates, ingredients, locations and balances. The app never assumes the example tickets apply to uploaded data. **Export through date** saves the selected scope in CSV format with the original audit IDs and earlier dates. Reloading clears imported history.
- [Importer](src/import.js) · [Model tests](tests/model.cjs) · [Import tests](tests/import.cjs) · [Browser checks](../tests/accuracy.cjs). Run the [repository verification suite](../README.md#build-and-verify) to test the connected handoff and standalone page.

I designed the count review around the decisions a shift lead needs to make. I used AI assistance for implementation and testing. This case demonstrates the workflow with simulated data and makes no claim of measured workplace savings.
