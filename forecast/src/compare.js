/* One active session. Keep a fixed record of what the planner knew when taking a snapshot. */
const Review = (() => {
  "use strict";
  const { items, days, when, round, project } =
    typeof module !== "undefined" && module.exports ? require("./forecast.js") : Kitchen;
  function snapshot(count, plan) {
    return items.map((item, k) => {
      const f = project(k, count.values[k].stock, plan, false, count.values[k].demand ?? item.demand);
      const sum = (key) => round(f.rows.reduce((s, r) => s + r[key], 0));
      return {
        name: item.name,
        need: sum("need"),
        supply: sum("received"),
        unmet: f.total,
        first: f.first,
        firstOrder: f.loads.find((l) => l.source === "supplier" && l.index === 0 && l.q > 0)?.t ?? null,
        rows: f.rows.map((r) => ({ need: r.need, incoming: r.received, close: r.close, unmet: r.gap })),
      };
    });
  }
  function compare(count, before, after) {
    const changes = [
      [
        "Audit_ID",
        "Ingredient",
        "Day",
        "Earlier_demand_kg",
        "Current_demand_kg",
        "Demand_change_kg",
        "Earlier_supply_kg",
        "Current_supply_kg",
        "Earlier_close_kg",
        "Current_close_kg",
        "Earlier_unmet_kg",
        "Current_unmet_kg",
        "Earlier_first_order_time",
        "Current_first_order_time",
        "Earlier_first_week_gap",
        "Current_first_week_gap",
      ],
    ];
    for (const [i, now] of after.entries()) {
      const prev = before[i];
      for (const [d, b] of now.rows.entries()) {
        const a = prev.rows[d];
        changes.push([
          (count.auditId || "").replace(/^-/, "'-"),
          now.name,
          days[d],
          a.need,
          b.need,
          round(b.need - a.need),
          a.incoming,
          b.incoming,
          a.close,
          b.close,
          a.unmet,
          b.unmet,
          prev.firstOrder === null ? "" : when(prev.firstOrder),
          now.firstOrder === null ? "" : when(now.firstOrder),
          prev.first === null ? "" : when(prev.first),
          now.first === null ? "" : when(now.first),
        ]);
      }
    }
    return changes;
  }
  function compareCount(count, plan, t, observed) {
    if (
      observed.length !== 3 ||
      !items.every((_, i) => Number.isFinite(observed[i]) && observed[i] >= 0)
    )
      throw Error("Check all three ingredients.");
    return items.map((item, i) => {
      const start = count.values[i].stock;
      const f = project(i, start, plan, false, count.values[i].demand ?? item.demand, {
        asOf: t,
        scope: "posted",
      });
      const expected = f.rows[Math.floor(t / 24)].atCheck;
      if (!Number.isFinite(expected)) throw Error("Select a checkpoint during the replay.");
      const posted = round(f.loads.filter((l) => l.t <= t).reduce((s, l) => s + l.q, 0));
      return {
        item: item.name,
        start,
        posted,
        used: round(start + posted - expected),
        expected,
        observed: observed[i],
        difference: round(observed[i] - expected),
      };
    });
  }
  return { snapshot, compare, compareCount };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Review;
