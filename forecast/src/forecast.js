/* Last Slice • All times are hours from Friday midnight, all inventory in kg.
 * Synthetic assumptions. These functions are independent of the browser.
 */
const Kitchen = (() => {
  "use strict";
  const days = ["Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
  const items = [
    {
      name: "Mozzarella",
      pack: 2,
      unit: "case",
      stock: 4,
      system: 12,
      demand: 6,
      loads: [
        [32, 8],
        [56, 12],
        [104, 12],
        [152, 6],
      ],
    },
    { name: "Flour", pack: 25, unit: "bag", stock: 100, system: 100, demand: 25, loads: [[104, 100]] },
    { name: "Tomato sauce", pack: 3, unit: "tub", stock: 9, system: 0, demand: 3, loads: [[80, 12]] },
  ];
  const round = (n) => Math.round(n * 1e8) / 1e8;
  const fmt = (n) => String(Math.round(n * 100) / 100);
  const clock = (t) => {
    const m = Math.round(t * 60),
      h = Math.floor(m / 60) % 24;
    return (h % 12 || 12) + ":" + String(m % 60).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
  };
  const when = (t) =>
    (t >= 168 ? "W2 " : "") + days[Math.floor(t / 24) % 7].slice(0, 3) + " " + clock(t);
  const sample = () => ({
    type: "Sample count",
    date: "",
    values: items.map((i) => ({ stock: i.stock, system: i.system })),
  });

  const stateNames = {
    scheduled: "On order",
    transit: "In transit",
    door: "At the door",
    unloading: "Unloading",
    held: "Timing unknown",
    partial: "Part received",
    received: "Received",
  };
  const defaults = () => ({
    rush: 0,
    changes: items.map((it, i) => ({
      at: it.loads[0][0],
      kg: it.loads[0][1],
      extra: 0,
      collected: 0,
      state: i === 0 ? "transit" : "scheduled",
      transfer: 0,
      demand: {},
      target: 3,
    })),
  });
  // A reviewed file replaces the first order event, never the physical count.
  function attach(plan, doc) {
    const c = plan.changes[0];
    Object.assign(c, {
      linked: true,
      at: doc.at,
      kg: doc.final ? doc.kg : doc.expected,
      state: {
        Received: "received",
        "In transit": "transit",
        "At the door": "door",
        Unloading: "unloading",
      }[doc.status],
    });
    return plan;
  }
  function order(k, plan) {
    const c = plan.changes[k],
      [due, expected] = items[k].loads[0];
    const posted = c.state === "received" || c.state === "partial";
    const closed = c.state === "received";
    if (
      !Number.isFinite(c.kg) ||
      c.kg < 0 ||
      (posted && c.kg === 0) ||
      (c.state === "partial" && c.kg >= expected)
    )
      throw Error("Check the received amount against the order.");
    const received = posted ? c.kg : 0;
    const remaining = closed || !c.kg ? 0 : round(Math.max(0, expected - received));
    return {
      expected,
      due,
      posted,
      closed,
      received,
      remaining,
      variance: closed ? round(received - expected) : null,
      at: c.at,
      state: c.state,
    };
  }
  function schedule(k, plan, horizon = 7) {
    const c = plan.changes[k],
      ord = order(k, plan);
    const base = items[k].loads.map(([t, q], j) => ({
      t: j ? t : c.at,
      q: j ? q : c.kg,
      id: k === 0 && j === 0 ? "DEMO-01" : "PO-" + (k + 1) + "0" + (j + 1),
      index: j,
      state: j ? "scheduled" : c.state,
      source: "supplier",
      posted: !j && ord.posted,
    }));
    if (c.state === "partial" && ord.remaining > 0)
      base.push({
        ...base[0],
        t: c.at + 24,
        q: ord.remaining,
        state: "scheduled",
        posted: false,
        balance: true,
      });
    if (c.extra > 0)
      base.push({
        t: 16,
        q: c.extra,
        id: "Local pickup",
        index: -1,
        state: "draft",
        source: "pickup",
        posted: false,
      });
    // A received pickup replaces that draft once and never settles a supplier order.
    if (c.collected > 0)
      base.push({
        t: 16,
        q: c.collected,
        id: "Local pickup",
        index: -1,
        state: "received",
        source: "pickup",
        posted: true,
      });
    if (c.transfer > 0)
      base.push({
        t: 16,
        q: c.transfer,
        id: "Neighboring pizzeria",
        index: -2,
        state: "received",
        source: "transfer",
        posted: true,
      });
    // Week two is a fresh set of baseline orders. One-off changes never recur.
    if (horizon === 14)
      items[k].loads.forEach(([t, q], j) =>
        base.push({
          t: t + 168,
          q,
          id: "W2-" + (k + 1) + "0" + (j + 1),
          index: j,
          state: "scheduled",
          source: "supplier",
          posted: false,
        }),
      );
    return base.sort((a, b) => a.t - b.t);
  }
  // At a replay checkpoint only posted movements are evidence. A missed ETA
  // needs a new time. Future ordered loads belong to the planning view only.
  function included(l, scope, asOf) {
    if (l.state === "held") return false;
    if (l.posted) return true;
    if (l.t <= asOf || scope === "posted") return false;
    if (scope === "firm") return ["transit", "door", "unloading"].includes(l.state);
    return scope !== "noSupplier" || l.source !== "supplier";
  }
  function dayRate(k, plan, d, dailyRate) {
    const value = plan.changes[k].demand?.[d] ?? dailyRate;
    if (!Number.isFinite(value) || value < 0) throw Error("Check demand for " + days[d % 7] + ".");
    return value;
  }

  // Serve demand evenly within each service. A lost sale does not use tomorrow's stock.
  function project(k, start, plan, omitSupplier = false, dailyRate = items[k].demand, options = {}) {
    if (!Number.isFinite(dailyRate) || dailyRate < 0)
      throw Error("Daily demand must be a nonnegative number.");
    const { horizon = 7, asOf = -1, scope = omitSupplier ? "noSupplier" : "planned" } = options;
    const loads = schedule(k, plan, horizon).filter(
      (l) => l.t < horizon * 24 && included(l, scope, asOf),
    );
    let onHand = start;
    const rows = [],
      points = [],
      gaps = [];
    const point = (t) => points.push({ t, kg: onHand });
    for (let d = 0; d < horizon; d++) {
      const a = d * 24,
        lunch = dayRate(k, plan, d, dailyRate) / 3,
        dinner = 2 * lunch * (d === 0 ? 1 + plan.rush / 100 : 1);
      const receipts = loads.filter((l) => l.t >= a && l.t < a + 24 && l.q > 0);
      const row = {
        d,
        open: onHand,
        received: 0,
        need: round(lunch + dinner),
        gap: 0,
        first: null,
        lunchMiss: 0,
      };
      const times = [
        ...new Set([
          a + (d ? 0 : 8),
          a + 11,
          a + 14,
          a + 17,
          a + 21,
          ...(asOf >= a + (d ? 0 : 8) && asOf < a + 24 ? [asOf] : []),
          ...receipts.map((l) => l.t),
        ]),
      ].sort((x, y) => x - y);
      let prev = times[0];
      for (const t of times) {
        const h = prev - a,
          rate = h >= 11 && h < 14 ? lunch / 3 : h >= 17 && h < 21 ? dinner / 4 : 0;
        const use = rate * (t - prev);
        if (use > onHand + 1e-7) {
          const from = prev + onHand / rate,
            missed = round(use - onHand);
          if (row.first === null) row.first = from;
          if (h < 14) row.lunchMiss = round(row.lunchMiss + missed);
          row.gap = round(row.gap + missed);
          gaps.push({ from, to: t, kg: missed });
          onHand = 0;
          point(from);
        } else onHand = Math.max(0, round(onHand - use));
        point(t);
        for (const load of receipts.filter((l) => l.t === t)) {
          onHand = round(onHand + load.q);
          row.received = round(row.received + load.q);
          point(t);
        }
        if (t === asOf) {
          row.atCheck = onHand;
          row.demandElapsed = round(
            lunch * Math.max(0, Math.min(1, (t - a - 11) / 3)) +
              dinner * Math.max(0, Math.min(1, (t - a - 17) / 4)),
          );
        }
        if (t === a + 14) row.afterLunch = onHand;
        prev = t;
      }
      row.close = onHand;
      rows.push(row);
    }
    const first = gaps[0]?.from ?? null;
    const recovery = first === null ? null : (loads.find((l) => l.t > first && l.q > 0)?.t ?? null);
    return {
      rows,
      loads,
      points,
      gaps,
      first,
      recovery,
      total: round(rows.reduce((n, r) => n + r.gap, 0)),
      dinnerGap: round(rows[0].gap - rows[0].lunchMiss),
    };
  }
  // Quoted fields, escaped quotes, embedded line breaks, BOM and CRLF.
  function splitCSV(raw) {
    if (raw.length > 524288 || raw.includes("\0")) throw Error("Choose a Last Slice CSV under 512 KB.");
    raw = raw.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [],
      cell = "",
      quoted = false,
      after = false;
    const bad = () => {
      throw Error("This CSV has broken quoting. Export the count again from the opening brief.");
    };
    for (let i = 0; i <= raw.length; i++) {
      const c = i === raw.length ? "\n" : raw[i];
      if (quoted) {
        if (c === '"') {
          if (raw[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            quoted = false;
            after = true;
          }
        } else cell += c;
      } else if (c === "," || c === "\n" || c === "\r") {
        row.push(cell.trim());
        cell = "";
        after = false;
        if (row.length > 80) throw Error("Too many columns. Choose a Last Slice count.");
        if (c !== ",") {
          if (row.some(Boolean)) rows.push(row);
          if (rows.length > 500) throw Error("Too many rows. Choose one opening count.");
          row = [];
          if (c === "\r" && raw[i + 1] === "\n") i++;
        }
      } else if (c === '"' && !cell && !after) quoted = true;
      else if (after && /[ \t]/.test(c)) continue;
      else if (after || c === '"') bad();
      else cell += c;
    }
    if (quoted) bad();
    return rows;
  }
  // Last Slice v2 is a complete, pre-receipt opening snapshot. The older
  // workspace also exported detail rows and two kinds of inventory totals.
  const auditFields = [
    "audit_id",
    "audit_scope",
    "audit_status",
    "snapshot_type",
    "stops_expected",
    "stops_checked",
    "schema_version",
  ];
  const detailFields = [
    "date",
    "counter",
    "family",
    "mode",
    "start_time",
    "count_time",
    "location_type",
    "where",
    "bol",
    "ingredient",
    "system_units",
    "sys_kg",
    "counted_units",
    "counted_kg",
    "variance_units",
    "variance_kg",
    "status",
    "extra_flag",
    "note",
    "age_days",
  ];
  const stopByIngredient = new Map([
    ["Mozzarella", "Walk-in cooler / Shelf A"],
    ["Flour", "Dry storage / Shelf B"],
    ["Tomato sauce", "Prep station / Counter"],
  ]);
  function readCount(raw) {
    const [header, ...rows] = splitCSV(raw);
    if (!header || !rows.length) throw Error("No count rows found. Download a completed opening count.");
    const keys = header.map((s) => s.toLowerCase().trim());
    if (new Set(keys).size !== keys.length)
      throw Error("Repeated column name. Choose a fresh count CSV.");
    const full = keys.includes("counted_kg") && keys.includes("ingredient");
    const planning = keys.includes("product") && keys.includes("onhand_conv") && keys.includes("unit");
    const totals = keys.includes("ingredient") && keys.includes("total_kg");
    // A damaged or partial v2 header must never silently fall back to v1.
    const v2 = [...auditFields, "daily_demand_kg"].some((key) => keys.includes(key));
    if (v2) {
      const missing = [...detailFields, ...auditFields].find((key) => !keys.includes(key));
      if (missing)
        throw Error("Incomplete audit header. Missing " + missing + ". Export a fresh opening count.");
    }
    if ([full, planning, totals].filter(Boolean).length > 1)
      throw Error("This file mixes different count formats. Choose one opening count.");
    if (!full && !planning && !totals)
      throw Error(
        "Use “Download count CSV” in the first demo. The file needs Ingredient and Counted_kg.",
      );
    let auditId;
    const values = items.map(() => null),
      seen = new Set(),
      sessions = new Set(),
      dates = new Set();
    for (const [i, r] of rows.entries()) {
      const err = (s) => {
        throw Error("Row " + (i + 2) + " — " + s);
      };
      if (r.length !== header.length) err("Column count differs from the header.");
      const field = (k) => r[keys.indexOf(k)] ?? "";
      if (v2) {
        if (field("schema_version") !== "2")
          err("Unsupported count version. Export a version 2 opening count.");
        if (field("audit_scope") !== "FULL")
          err("An area check cannot start a forecast. Complete a full kitchen count.");
        if (
          field("audit_status") !== "COMPLETE" ||
          field("stops_expected") !== "3" ||
          field("stops_checked") !== "3"
        )
          err("Finish all three stops and export a complete opening count.");
        if (field("snapshot_type") !== "OPENING")
          err("A review may include later activity. Choose the opening count CSV.");
        if (!/^(?=.*[a-z0-9])[a-z0-9-]+$/i.test(field("audit_id"))) err("Missing or invalid audit ID.");
        if (auditId !== undefined && auditId !== field("audit_id"))
          err("This file combines different audits.");
        auditId = field("audit_id");
        if (!field("date")) err("Missing audit date.");
        if (field("mode") !== "Blind" && field("mode") !== "Assisted")
          err("Expected an Assisted or Blind count.");
      }
      const k = items.findIndex(
        (x) => x.name.toLowerCase() === field(planning ? "product" : "ingredient").toLowerCase(),
      );
      if (k < 0) err("Unknown ingredient. Use the three Last Slice ingredients.");
      const item = items[k],
        where = field("where").toLowerCase().replace(/\s+/g, " ");
      const id = k + "|" + (full ? where : "");
      if (seen.has(id) || (values[k] && (!where || seen.has(k + "|"))))
        err("Duplicate " + item.name + " count. Keep one row per location.");
      seen.add(id);
      if (
        /^(reception|receipt|yard|dock|received|inbound)$/i.test(field("location_type")) ||
        /^(reception|receipt|received|inbound)$/i.test(field("status")) ||
        field("bol")
      )
        err("This file includes a receipt. Export the opening count before receiving deliveries.");
      if (v2 && where !== stopByIngredient.get(item.name).toLowerCase())
        err(
          "Check the location for " + item.name + ". Expected " + stopByIngredient.get(item.name) + ".",
        );
      if (planning && field("unit").toLowerCase() !== "kg") err("Planning inventory must be in kg.");
      if (field("date")) {
        const day = field("date");
        const time = Date.parse(day + "T00:00:00Z");
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
          !Number.isFinite(time) ||
          new Date(time).toISOString().slice(0, 10) !== day
        )
          err("Expected a valid date in YYYY-MM-DD format.");
        dates.add(field("date"));
      }
      sessions.add(JSON.stringify(["date", "counter", "start_time", "family", "mode"].map(field)));
      const val = (key) => {
        const s = field(key);
        if (
          !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s) ||
          Number(s) > 100000 ||
          Math.abs(+s * 100 - Math.round(+s * 100)) > 1e-7
        )
          err(
            "Check " +
              item.name +
              " " +
              key +
              ". Use a nonnegative number with up to two decimal places.",
          );
        return Number(s);
      };
      const kg = val(full ? "counted_kg" : planning ? "onhand_conv" : "total_kg");
      const units = full ? "counted_units" : planning ? "onhand_units" : "total_containers";
      // Direct kilogram observations may not map to a two-decimal container count.
      if (field(units) && Math.abs(val(units) * item.pack - kg) > 0.005)
        err(item.name + " kilograms disagree with the container count.");
      const sys = full && field("sys_kg") !== "" ? val("sys_kg") : null;
      if (v2 && field("mode") === "Blind") {
        if (["system_units", "sys_kg", "variance_units", "variance_kg"].some(field))
          err("A blind count cannot include system balances or variances.");
        if (field("status") !== (kg === 0 ? "EMPTY" : "COUNTED"))
          err("The blind count status disagrees with the quantity for " + item.name + ".");
      } else if (v2) {
        if (sys === null) err("The system balance is missing for " + item.name + ".");
        if (field("system_units") && Math.abs(val("system_units") * item.pack - sys) > 0.005)
          err(item.name + " system kilograms disagree with the recorded containers.");
        const status = kg === sys ? "MATCH" : sys === 0 ? "ADDED" : kg === 0 ? "MISSING" : "DISCREPANCY";
        if (field("status") !== status)
          err("The audit status disagrees with the quantities for " + item.name + ".");
        const variance = field("variance_kg");
        if (
          !/^[+-]?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(variance) ||
          Math.abs(Number(variance) - (kg - sys)) > 1e-7
        )
          err("The variance in kg disagrees with the quantities for " + item.name + ".");
      }
      const last = values[k];
      values[k] = {
        stock: round((last?.stock ?? 0) + kg),
        system: sys === null || last?.system === null ? null : round((last?.system ?? 0) + sys),
      };
      if (v2 && field("daily_demand_kg") !== "") {
        if (
          !/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(field("daily_demand_kg")) ||
          Number(field("daily_demand_kg")) > 999
        )
          err("Daily demand must be between 0 and 999 kg, with up to two decimals.");
        values[k].demand = val("daily_demand_kg");
      }
    }
    if (sessions.size > 1)
      throw Error("This file combines count sessions. Import one opening count at a time.");
    const missing = items.filter((_, i) => !values[i]).map((it) => it.name);
    if (missing.length)
      throw Error(
        "Missing " +
          missing.join(", ") +
          ". Finish all three stops. Enter 0 only if you checked an empty location.",
      );
    const result = { type: "Imported count", date: [...dates][0] || "", values };
    if (v2) {
      result.auditId = auditId;
      result.schemaVersion = 2;
      result.mode = rows[0][keys.indexOf("mode")];
    }
    if (planning || totals) {
      result.warning =
        "These totals have no receipt history. Check that they captured opening stock before deliveries. Later receipts could be counted twice.";
    }
    return result;
  }
  return {
    days,
    items,
    round,
    fmt,
    clock,
    when,
    sample,
    defaults,
    schedule,
    project,
    readCount,
    splitCSV,
    order,
    stateNames,
    attach,
    dayRate,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Kitchen;
