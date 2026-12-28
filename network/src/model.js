/* Beyond the First Location. Each month is one representative peak Friday, 5–8 PM.
   One order is one pizza. Costs are incremental dollars for this service only. */
const NetworkModel = (() => {
  "use strict";
  const sites = ["Old Town", "Riverside"],
    stages = ["Dough prep", "Oven", "Boxing", "Mozzarella"];
  const bands = [90, 100, 110];
  // Orders initially assigned to each kitchen. These are separate windows, never monthly totals.
  const demand = [
    [210, 90],
    [195, 110],
    [120, 200],
    [200, 115],
    [135, 170],
    [230, 95],
    [190, 150],
    [145, 180],
    [200, 165],
    [155, 150],
    [210, 170],
    [170, 185],
    [180, 160],
    [210, 135],
    [160, 200],
    [185, 155],
    [175, 195],
    [190, 200],
    [200, 180],
  ];
  const zero = () => ({ move: 0, oven: false, prep: false });
  const month = (t) => new Date(Date.UTC(2027, 1 + t, 1)).toISOString().slice(0, 7);
  const label = (t) =>
    new Date(month(t) + "-01T12:00Z").toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const dollars = (x) => "$" + x.toLocaleString("en-US");
  function context(t = 0, band = 100, verified = false) {
    if (
      !Number.isInteger(t) ||
      t < 0 ||
      t >= demand.length ||
      !bands.includes(band) ||
      typeof verified !== "boolean"
    )
      throw RangeError("Invalid planning window.");
    const orders = demand[t].map((n) => Math.round((n * band) / 100));
    // Coverage zones: 40% can normally be dispatched from either shop, rounded down.
    const free = orders.map((n, i) =>
      t === 5 && i === 0 ? Math.floor((n * 15) / 100) : Math.floor((n * 40) / 100),
    );
    const pending = t === 4 && !verified;
    const levels = [
      [200, t === 3 ? 120 : 160, 180, 190],
      [t < 6 ? 160 : 190, 200, 180, pending ? null : t === 4 ? 140 : 200],
    ];
    return {
      t,
      band,
      orders,
      free,
      locked: orders.map((n, i) => n - free[i]),
      total: sum(orders),
      pending,
      levels,
      canOven: t >= 2,
      canPrep: t < 6,
      label: label(t),
    };
  }
  function score(c, p = zero()) {
    const { move, oven, prep } = p;
    if (
      !Number.isInteger(move) ||
      move > c.free[0] ||
      move < -c.free[1] ||
      typeof oven !== "boolean" ||
      typeof prep !== "boolean" ||
      (oven && !c.canOven) ||
      (prep && !c.canPrep)
    )
      throw RangeError("Check delivery eligibility and available capacity actions.");
    const stations = c.levels.map((a) => a.slice());
    if (oven) stations[0][1] += 30;
    if (prep) stations[1][0] += 30;
    const assigned = [c.orders[0] - move, c.orders[1] + move];
    const shops = stations.map((limits, i) => {
      const limit = Math.min(...limits.filter((v) => v !== null));
      const unknown = limits.includes(null);
      const binds = stages.filter((_, k) => limits[k] === limit);
      const gap = Math.max(0, assigned[i] - limit);
      return {
        limits,
        limit,
        unknown,
        binds,
        gap,
        assigned: assigned[i],
        served: assigned[i] - gap,
        spare: Math.max(0, limit - assigned[i]),
      };
    });
    const gap = sum(shops.map((s) => s.gap)),
      capacity = sum(shops.map((s) => s.limit));
    return {
      p: { move, oven, prep },
      shops,
      capacity,
      assigned,
      served: c.total - gap,
      gap,
      net: sum(assigned) - c.total,
      fee: Math.abs(move) + (oven ? 85 : 0) + (prep ? 60 : 0),
      confirmed: !c.pending,
      covered: !c.pending && gap === 0,
    };
  }
  // Search every eligible signed transfer, and each permitted combination of one-service actions.
  // Prioritize service, then incremental spending, then fewer transfers.
  function solve(c) {
    if (c.pending) return null;
    let best = null;
    for (const oven of c.canOven ? [false, true] : [false])
      for (const prep of c.canPrep ? [false, true] : [false]) {
        for (let move = -c.free[1]; move <= c.free[0]; move++) {
          const r = score(c, { move, oven, prep });
          if (
            !best ||
            r.gap < best.gap ||
            (r.gap === best.gap &&
              (r.fee < best.fee || (r.fee === best.fee && Math.abs(move) < Math.abs(best.p.move))))
          )
            best = r;
        }
      }
    return best;
  }
  function balanced(c) {
    const move = Math.min(c.free[0], Math.max(-c.free[1], Math.round((c.orders[0] - c.orders[1]) / 2)));
    return { ...zero(), move };
  }
  function route(x) {
    if (!x) return "Keep all orders local";
    return `Move ${Math.abs(x)} ${Math.abs(x) === 1 ? "delivery" : "deliveries"} from ${sites[x > 0 ? 0 : 1]} to ${sites[x > 0 ? 1 : 0]}`;
  }
  function describe(r) {
    return (
      [
        route(r.p.move),
        ...(r.p.oven ? ["Run the spare oven at Old Town"] : []),
        ...(r.p.prep ? ["Add a prep cook at Riverside"] : []),
      ].join(". ") + "."
    );
  }
  function event(c) {
    if (c.t === 0)
      return "Opening month. The spare oven starts in April. Riverside can already call in a prep cook.";
    if (c.t === 1)
      return "The spare oven is still being installed. Only Riverside can add a shift this month.";
    if (c.t === 2)
      return "A riverside festival shifts demand east. Old Town’s spare oven is now available.";
    if (c.t === 3) return "Maintenance cuts Old Town’s usual oven capacity by 40 pizzas this Friday.";
    if (c.t === 4)
      return c.pending
        ? "Riverside’s cheese allocation is missing. Check the supplier’s reply before committing orders."
        : "The supplier confirmed 28 kg for Riverside. At 200 g per pizza, that covers 140 orders.";
    if (c.t === 5)
      return "A local pickup promotion means only 15% of Old Town’s orders can move this month.";
    if (c.t === 6)
      return "Riverside’s new mixer adds 30 prep slots. Boxing now limits the shop to 180. The mixer replaces the temporary prep shift.";
    return "The new mixer is already in Riverside’s plan. Extra prep would leave the boxing limit unchanged.";
  }
  function advise(c, best) {
    if (!best) return "Hold the commitment until Riverside’s mozzarella allocation is confirmed.";
    if (best.covered)
      return (
        describe(best) +
        " All " +
        c.total +
        " orders fit for " +
        dollars(best.fee) +
        " in additional cost."
      );
    const stuck = best.shops.findIndex((s, i) => s.gap > 0 && c.locked[i] > s.limit);
    const why =
      stuck >= 0
        ? `${sites[stuck]} must keep ${c.locked[stuck]} local orders, above its ${best.shops[stuck].limit} slots.`
        : best.shops.every((s) => s.binds.includes("Boxing"))
          ? `The two teams can box ${best.capacity} pizzas against ${c.total} orders. Moving deliveries cannot raise that limit.`
          : `The kitchens can make ${best.capacity} pizzas against ${c.total} orders with the available shifts.`;
    return (
      describe(best) +
      " " +
      why +
      ` Offer a later time for ${best.gap} ${best.gap === 1 ? "order" : "orders"} before confirming the rush.`
    );
  }
  function horizon(band = 100, verified = false, plans = {}) {
    return demand.map((_, t) => {
      const c = context(t, band, verified),
        base = score(c),
        current = score(c, plans[t] || zero()),
        best = solve(c);
      return { c, base, current, best };
    });
  }
  const csvRow = (list) => list.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(",");
  function csv(rows) {
    const fields = [
      "Period",
      "Month",
      "Demand_percent",
      "Status",
      "Shop",
      "Original_orders",
      "Eligible_deliveries",
      "Locked_orders",
      "Net_in",
      "Assigned_orders",
      "Prep_slots",
      "Oven_slots",
      "Boxing_slots",
      "Cheese_slots",
      "Known_limit",
      "Limiting_known_stage",
      "Confirmed_shortfall",
      "Spare_according_to_known_limits",
      "Spare_oven",
      "Prep_cook",
      "Local_action_USD",
      "Outbound_delivery_USD",
      "Suggested_net_in",
      "Suggested_oven",
      "Suggested_cook",
      "Suggested_shortfall",
    ];
    const lines = [csvRow(fields)];
    for (const { c, current: r, best } of rows)
      r.shops.forEach((s, i) => {
        const flow = (i ? 1 : -1) * r.p.move;
        lines.push(
          csvRow([
            "M" + c.t,
            month(c.t),
            c.band,
            c.pending ? "Pending" : r.covered ? "Covered" : "Gap",
            sites[i],
            c.orders[i],
            c.free[i],
            c.locked[i],
            flow,
            s.assigned,
            ...s.limits,
            s.limit,
            s.binds.join(" + "),
            c.pending ? null : s.gap,
            s.spare,
            +(!i && r.p.oven),
            +(i === 1 && r.p.prep),
            i ? (r.p.prep ? 60 : 0) : r.p.oven ? 85 : 0,
            Math.max(0, -flow),
            best ? (i ? 1 : -1) * best.p.move : null,
            best ? +(!i && best.p.oven) : null,
            best ? +(i === 1 && best.p.prep) : null,
            best?.shops[i].gap,
          ]),
        );
      });
    return lines.join("\r\n");
  }
  return {
    sites,
    stages,
    bands,
    zero,
    month,
    label,
    context,
    score,
    solve,
    balanced,
    horizon,
    route,
    describe,
    event,
    advise,
    csv,
    dollars,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = NetworkModel;
