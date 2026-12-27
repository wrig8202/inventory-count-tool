// The Saturday clock runs in minutes after midnight. Kitchen uses hours since Friday midnight.
const Receiving = (() => {
  "use strict";
  const K =
    typeof module !== "undefined" && module.exports
      ? require("../../forecast/src/forecast.js")
      : Kitchen;
  const start = 690,
    time = (m) => 24 + m / 60,
    clock = (m) => K.clock(m / 60);
  const loads = [
    {
      id: "D-07",
      ref: "DEMO-01",
      item: "Mozzarella",
      supplier: "Clover Dairy",
      at: 705,
      duration: 15,
      expected: 8,
      actual: 6,
      unit: "case",
      pack: 2,
    },
    {
      id: "F-12",
      ref: "PO-201",
      item: "Flour",
      supplier: "Field Mill",
      at: 665,
      duration: 45,
      expected: 100,
      actual: 100,
      unit: "bag",
      pack: 25,
    },
    {
      id: "R-08",
      ref: "PO-301",
      item: "Tomato sauce",
      supplier: "Red Row",
      at: 685,
      duration: 20,
      expected: 12,
      actual: 12,
      unit: "tub",
      pack: 3,
    },
  ];
  function create(raw) {
    const count = K.readCount(raw);
    if (
      count.schemaVersion !== 2 ||
      !count.auditId ||
      !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(count.auditId)
    )
      throw Error("Choose one complete Case 01 v2 opening CSV with a valid audit ID.");
    if (count.values[0].stock > 1998)
      throw Error("Use a Case 01 opening with at most 999 cases of mozzarella.");
    count.values.forEach((v, i) => {
      v.demand ??= K.items[i].demand;
    });
    return {
      count,
      now: start,
      delay: 0,
      verified: false,
      queue: [],
      posted: [],
      stage: "plan",
      events: [],
    };
  }
  function eta(s, i) {
    return loads[i].at + (i === 0 ? s.delay : 0);
  }
  function stage(s, i) {
    if (s.posted.some((r) => r.i === i)) return "Received";
    if (i === s.queue[0] && ["unload", "check"].includes(s.stage))
      return s.stage === "check" ? "Count ready" : "Unloading";
    if (eta(s, i) > s.now) return "In transit";
    if (i === 2 && !s.verified) return "ID check";
    return "On site";
  }
  function schedule(s, first) {
    if (![0, 1].includes(first)) throw Error("Choose flour or mozzarella first.");
    let t = start;
    return [first, 1 - first, 2].map((i) => {
      const begin = Math.max(t, eta(s, i));
      t = begin + loads[i].duration;
      return { i, begin, end: t, kg: loads[i].expected };
    });
  }
  function kitchen(s, receipts = s.posted, minute = s.now) {
    const plan = K.defaults();
    plan.rush = 30;
    plan.changes[0].collected = 4;
    for (const r of receipts)
      Object.assign(plan.changes[r.i], { state: "received", kg: r.kg, at: time(r.end) });
    return s.count.values.map((v, i) => {
      const p = K.project(i, v.stock, plan, false, v.demand, { scope: "posted", asOf: time(minute) });
      const d = p.rows[1];
      const missed = p.gaps.reduce(
        (a, g) => a + Math.max(0, Math.min(g.to, time(minute)) - Math.max(g.from, 35)),
        0,
      );
      return {
        stock: d.atCheck,
        demand: v.demand,
        dos: v.demand ? d.atCheck / v.demand : null,
        hot: v.demand > 0 && d.atCheck < v.demand - 1e-7,
        deadline: d.first === null ? null : Math.round((d.first - 24) * 60),
        open: d.open,
        missed: Math.round(missed * 60),
        gap: d.lunchMiss,
        close: d.close,
      };
    });
  }
  function compare(s, first) {
    const order = schedule(s, first),
      rows = kitchen(s, order, 840);
    return {
      order,
      rows,
      mins: rows.reduce((a, r) => a + r.missed, 0),
      cheese: order.find((r) => r.i === 0).end,
    };
  }
  function counsel(s) {
    const a = compare(s, 0),
      b = compare(s, 1);
    return a.mins === b.mins ? 1 : a.mins < b.mins ? 0 : 1;
  }
  function step(s, action, value) {
    const x = { ...s, queue: s.queue.slice(), posted: s.posted.slice(), events: s.events.slice() };
    const record = (what, i = null, kg = null) => x.events.push({ minute: x.now, what, i, kg });
    const next = () => {
      x.stage = !x.queue.length
        ? "done"
        : x.queue[0] === 2 && !x.verified
          ? "hold"
          : x.now < eta(x, x.queue[0])
            ? "wait"
            : "ready";
    };
    const i = x.queue[0],
      l = loads[i];
    if (action === "verify" && !x.verified) {
      if (value !== "R-08")
        throw Error(
          "The gate scan shows R-08. Keep R-03 on hold until dispatch corrects the vehicle ID.",
        );
      x.verified = true;
      record("Dispatch correction matched", 2);
      if (x.stage === "hold") next();
    } else if (action === "delay" && s.stage === "plan" && [0, 15, 30, 45, 60].includes(value))
      x.delay = value;
    else if (action === "choose" && s.stage === "plan") {
      x.queue = schedule(s, value).map((r) => r.i);
      record("First choice", value);
      next();
    } else if (action === "arrive" && s.stage === "wait") {
      x.now = eta(x, i);
      record("Gate scan", i);
      next();
    } else if (action === "start" && s.stage === "ready") {
      x.stage = "unload";
      record("Unload started", i);
    } else if (action === "finish" && s.stage === "unload") {
      const finish = x.now + l.duration;
      if (x.now < eta(x, 0) && eta(x, 0) <= finish) {
        x.now = eta(x, 0);
        record("Gate scan", 0);
      }
      x.now = finish;
      x.stage = "check";
      record("Unload finished", i);
    } else if (action === "confirm" && s.stage === "check") {
      if (value !== l.actual / l.pack)
        throw Error("Check the physical tally. Count only the packages on the mat.");
      x.posted.push({ i, end: x.now, kg: l.actual });
      record("Receipt confirmed", i, l.actual);
      x.queue.shift();
      next();
    } else throw Error("That action is unavailable for this door.");
    return x;
  }
  function csv(rows) {
    return rows
      .map((r) => r.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(","))
      .join("\r\n");
  }
  function delivery(s) {
    const row = s.posted.find((r) => r.i === 0);
    if (!row) throw Error("Confirm the dairy receipt first.");
    return csv([
      [
        "Audit_ID",
        "Reference",
        "Ingredient",
        "Status",
        "Due",
        "Expected_kg",
        "Received_kg",
        "Opening_kg",
      ],
      [
        s.count.auditId,
        "DEMO-01",
        "Mozzarella",
        "Received",
        "Saturday 8 AM",
        8,
        row.kg,
        s.count.values[0].stock,
      ],
    ]);
  }
  function log(s) {
    const rows = [
      [
        "Audit_ID",
        "Saturday_time",
        "Event",
        "Van",
        "Order",
        "Ingredient",
        "Expected_kg",
        "Received_kg",
        "Variance_kg",
        "Dairy_ETA",
        "Cumulative_lunch_gap_ingredient_min",
      ],
    ];
    const history = [
      { minute: loads[1].at, i: 1, what: "Gate scan", kg: null },
      { minute: loads[2].at, i: 2, what: "Gate scan - ID unresolved", kg: null },
      ...s.events,
    ];
    const received = [];
    for (const e of history) {
      const l = loads[e.i];
      if (e.kg !== null) received.push({ i: e.i, end: e.minute, kg: e.kg });
      const gap = kitchen(s, received, e.minute).reduce((n, r) => n + r.missed, 0);
      const unknown = e.i === 2 && e.what.startsWith("Gate");
      rows.push([
        s.count.auditId,
        clock(e.minute),
        e.what,
        l.id,
        unknown ? "" : l.ref,
        unknown ? "" : l.item,
        unknown ? "" : l.expected,
        e.kg,
        e.kg === null ? "" : e.kg - l.expected,
        clock(eta(s, 0)),
        gap,
      ]);
    }
    return csv(rows);
  }
  return {
    create,
    clock,
    loads,
    start,
    eta,
    stage,
    schedule,
    kitchen,
    compare,
    counsel,
    step,
    delivery,
    log,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Receiving;
