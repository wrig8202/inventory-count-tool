/* Fictional receipts for the four filed weeks. All timestamps are local to the pizzeria. */
const WeeklyReceipts = (() => {
  "use strict";
  const M = typeof module !== "undefined" && module.exports ? require("./model.js") : WeeklyModel;
  const morning = ["08:00", "08:30", "09:00"];

  // Physical calendar dates. An empty list confirms zero delivery, null marks a gap.
  // Otherwise the filed quantity arrives in one morning delivery.
  const overrides = [
    {
      "2027-01-05": [["08:00", 6]],
      "2027-01-15": [["08:00", 8]],
      "2027-01-16": [
        ["06:55", 6],
        ["07:00", 8],
      ],
    },
    {
      "2027-01-15": [],
      "2027-01-16": [["08:30", 50]],
      "2027-01-20": null,
    },
    { "2027-01-30": null },
  ];

  function operatingDay(local) {
    const match =
      typeof local === "string" && /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/.exec(local);
    if (!match) throw Error("Use local time in YYYY-MM-DDTHH:mm format.");
    // Use UTC only for calendar arithmetic, so the viewer's time zone cannot shift a scan.
    const date = new Date(match[1] + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== match[1])
      throw Error("Check the receipt date.");
    if (Number(match[2]) < 7) date.setUTCDate(date.getUTCDate() - 1);
    return date.toISOString().slice(0, 10);
  }

  function week(w, i) {
    if (![0, 1, 2, 3].includes(w) || ![0, 1, 2].includes(i))
      throw Error("Choose a listed week and ingredient.");
    const days = M.filed(w, i).map((ordered, d) => {
      const date = M.date(7 * w + d);
      const known = overrides[i][date] !== null;
      return { date, ordered, received: known ? 0 : null, delta: null, events: [] };
    });

    for (const { date, ordered, received } of days) {
      if (received === null) continue;
      const entries = overrides[i][date] ?? (ordered ? [[morning[i], ordered]] : []);
      for (const [clock, kg] of entries) {
        const time = date + "T" + clock;
        const key = operatingDay(time);
        const day = days.find((d) => d.date === key);
        if (!day || day.received === null) throw Error("Receipt falls outside the recorded days.");
        day.events.push({ time, kg });
        day.received += kg;
      }
    }

    const recorded = days.filter((d) => d.received !== null);
    for (const day of recorded) day.delta = day.received - day.ordered;
    const covered = recorded.length;
    const ordered = days.reduce((sum, d) => sum + d.ordered, 0);
    const received = covered === 7 ? recorded.reduce((sum, d) => sum + d.received, 0) : null;
    return {
      days,
      ordered,
      received,
      delta: received === null ? null : received - ordered,
      covered,
    };
  }

  function csv() {
    // Keep one row per operating day so split receipts never duplicate the filed quantity.
    const rows = [
      [
        "Week_start",
        "Frozen_issue",
        "Ingredient",
        "Operating_day",
        "Ordered_kg",
        "Received_kg",
        "Variance_kg",
        "Coverage",
        "Event_1_local",
        "Event_1_kg",
        "Event_2_local",
        "Event_2_kg",
      ],
    ];
    for (let w = 0; w < 4; w++) {
      const start = M.date(7 * w);
      const issue = M.date(7 * w - 4);
      for (const [i, { name }] of M.items.entries()) {
        for (const day of week(w, i).days) {
          const [a, b] = day.events;
          rows.push([
            start,
            issue,
            name,
            day.date,
            day.ordered,
            day.received,
            day.delta,
            day.received === null ? "Missing" : "Known",
            a?.time,
            a?.kg,
            b?.time,
            b?.kg,
          ]);
        }
      }
    }
    return M.csv(rows);
  }
  return { operatingDay, week, csv };
})();
if (typeof module !== "undefined" && module.exports) module.exports = WeeklyReceipts;
