/* Checkpoint replay is deliberately distinct from the original Friday plan. */
const Coverage = (() => {
  "use strict";
  const { items, round, days, when, clock, fmt, project, schedule } =
    typeof module !== "undefined" && module.exports ? require("./forecast.js") : Kitchen;
  const windows = [8, 15, 17, 21, 32, 38, 45];
  const sources = {
    planned: "All scheduled supply",
    firm: "Dispatched & received",
    posted: "Received only",
  };
  const defaults = () => ({ time: 8, horizon: 7, basis: "stock", scope: "planned", attention: false });
  const date = (d) => (d >= 7 ? "W2 " : "") + days[d % 7].slice(0, 3);
  function daysLeft(stock, needs) {
    let covered = 0;
    for (const n of needs) {
      if (!n) continue;
      if (stock + 1e-7 < n) return { n: round(covered + stock / n), floor: false };
      covered++;
      stock = round(stock - n);
    }
    return covered ? { n: covered, floor: true } : null;
  }
  function displayDays(c) {
    if (!c) return "No demand";
    if (c.floor) return "≥ " + fmt(c.n) + " d";
    // Never round a critical or watch value up into a different tier.
    const shown = fmt(c.n);
    if (c.n > 0 && shown === "0") return "<0.01 d";
    const below = [1, 1.5, 3].find((limit) => c.n < limit && +shown === limit);
    return (below ? "<" : "") + shown + " d";
  }
  const gapAfter = (f, t) => f.gaps.filter((g) => g.to > t + 1e-8);
  function inspect(k, count, plan, options) {
    const { time: t, horizon, scope, basis } = options;
    const d = Math.floor(t / 24),
      start = count.values[k][basis],
      daily = count.values[k].demand ?? items[k].demand;
    if (start === null) return { k, unknown: true, attention: true };
    const run = (mode, balance = start) =>
      project(k, balance, plan, false, daily, { asOf: t, horizon, scope: mode });
    const f = run(scope),
      r = f.rows[d],
      stock = r.atCheck;
    const elapsed = r.demandElapsed;
    const needs = f.rows
      .slice(d)
      .map((row, j) => (j ? row.need : Math.max(0, round(row.need - elapsed))));
    const cover = daysLeft(stock, needs);
    const target = plan.changes[k].target;
    const tier = !cover
      ? "No demand"
      : cover.n < 1 && !cover.floor
        ? "Critical"
        : cover.n < 1.5 && !cover.floor
          ? "Expedite"
          : cover.n < target && !cover.floor
            ? "Watch"
            : cover.n < target
              ? "Through horizon"
              : "Covered";
    const gaps = gapAfter(f, t),
      gap = round(gaps.reduce((s, g) => s + g.kg, 0));
    const actual = run("posted"),
      alt = count.values[k][basis === "stock" ? "system" : "stock"];
    const altGap =
      alt === null ? null : round(gapAfter(run(scope, alt), t).reduce((s, g) => s + g.kg, 0));
    const loads = schedule(k, plan, horizon);
    const pending = loads.filter((l) => !l.posted && l.q > 0 && (l.t <= t || l.state === "held"));
    const sum = (ls) => round(ls.reduce((s, l) => s + l.q, 0));
    const posted = sum(loads.filter((l) => l.posted && l.t <= t));
    const incoming = sum(
      loads.filter((l) => l.t > t && ["door", "unloading", "transit"].includes(l.state)),
    );
    const used = round(start + posted - stock);
    const byDay = f.rows.map((row) => {
      const miss = (gaps) =>
        round(gaps.filter((g) => Math.floor(g.from / 24) === row.d).reduce((s, g) => s + g.kg, 0));
      const qty = miss(gaps),
        base = miss(gapAfter(actual, t));
      const depends = qty + 1e-7 < base;
      return {
        ...row,
        qty,
        depends,
        first: gaps.find((g) => Math.floor(g.from / 24) === row.d)?.from ?? null,
        past: row.d < d || (row.d === d && t % 24 >= 21),
        label:
          row.d < d || (row.d === d && t % 24 >= 21)
            ? "Past"
            : qty
              ? "Short"
              : depends
                ? "Needs supply"
                : !row.need
                  ? "No demand"
                  : "Covered",
      };
    });
    const first = gaps[0]?.from ?? null;
    const relies = byDay.find((row) => row.depends)?.d ?? null;
    const attention = gap > 0 || pending.length > 0 || ["Critical", "Expedite", "Watch"].includes(tier);
    return {
      k,
      start,
      stock,
      posted,
      used,
      cover,
      tier,
      target,
      close: r.close,
      pending,
      incoming,
      gap,
      missed: round(f.total - gap),
      altGap,
      first,
      relies,
      byDay,
      attention,
    };
  }
  function view(count, plan, options) {
    const all = items.map((_, k) => inspect(k, count, plan, options));
    return all.filter((row) => !options.attention || row.attention);
  }
  function csv(count, plan, opts) {
    const out = [
      [
        "Audit_ID",
        "Source_date",
        "Basis",
        "As_of",
        "Supply_policy",
        "Horizon_days",
        "Attention_only",
        "Ingredient",
        "Opening_kg",
        "Posted_by_check_kg",
        "Estimated_use_kg",
        "Estimated_now_kg",
        "Dispatched_kg",
        "Supply_days",
        "Target_days",
        "Risk",
        "Review_loads",
        "First_future_gap",
        "Day",
        "Planned_close_kg",
        "Unmet_remaining_kg",
        "Status",
        "Relies_on_supply",
        "Source",
        "Missed_before_checkpoint_kg",
        "Gap_remaining_in_horizon_kg",
        "Comparison_gap_kg",
        "Next_step",
      ],
    ];
    for (const r of view(count, plan, opts)) {
      const left = [
        (count.auditId || "").replace(/^-/, "'-"),
        count.date,
        opts.basis,
        when(opts.time),
        sources[opts.scope],
        opts.horizon,
        opts.attention,
        items[r.k].name,
      ];
      if (r.unknown) {
        out.push([
          ...left,
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "Unknown",
          "",
          "",
          "",
          "",
          "",
          "Unknown",
          "",
          count.type,
          "",
          "",
          "",
          "Use the physical count. The system record is missing.",
        ]);
        continue;
      }
      for (const day of r.byDay.slice(0, opts.horizon)) {
        out.push([
          ...left,
          r.start,
          r.posted,
          r.used,
          r.stock,
          r.incoming,
          displayDays(r.cover),
          r.target,
          r.tier,
          r.pending.map((l) => l.id).join(" / "),
          r.first === null ? "" : when(r.first),
          date(day.d),
          day.close,
          day.past ? "" : day.qty,
          day.label,
          day.past ? "" : day.depends,
          count.type,
          r.missed,
          r.gap,
          r.altGap ?? "",
          day.past
            ? ""
            : day.qty
              ? "Arrange " +
                fmt(Math.ceil((day.qty - 1e-7) * 100) / 100) +
                " kg before " +
                when(day.first) +
                "."
              : day.depends
                ? "Verify scheduled supply before service."
                : r.pending.length
                  ? "Check the unconfirmed load."
                  : "",
        ]);
      }
    }
    return out;
  }
  return { windows, sources, defaults, date, daysLeft, displayDays, inspect, view, csv };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Coverage;
