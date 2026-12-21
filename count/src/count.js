/* Last Slice / public, synthetic inventory model. No external services. */
const Audit = (() => {
  "use strict";
  const stops = [
    {
      name: "Mozzarella",
      place: "Walk-in cooler",
      bin: "Shelf A",
      unit: "case",
      plural: "cases",
      pack: 2,
      book: 6,
      seen: 2,
      demand: 6,
      limit: 8,
    },
    {
      name: "Flour",
      place: "Dry storage",
      bin: "Shelf B",
      unit: "bag",
      plural: "bags",
      pack: 25,
      book: 4,
      seen: 4,
      demand: 25,
      limit: 6,
    },
    {
      name: "Tomato sauce",
      place: "Prep station",
      bin: "Counter",
      unit: "tub",
      plural: "tubs",
      pack: 3,
      book: 0,
      seen: 3,
      demand: 3,
      limit: 4,
    },
  ];
  const places = stops.map((s) => s.place + " / " + s.bin);
  const shipping = ["In transit", "At the door", "Unloading", "Received"];
  const number = (n) => Math.round(n * 100) / 100;
  const str = (n) => String(number(n));
  const valid = (n) => Number.isFinite(n) && n >= 0 && n <= 999 && Math.abs(n - number(n)) < 1e-9;
  const two = (n) => String(n).padStart(2, "0");
  const date = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  const formatTime = (iso) =>
    new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const where = (i) => places[i];
  const validTime = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString() === s;
  const id = () => "LS-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
  function create(mode = "Assisted", scope = [0, 1, 2]) {
    const d = new Date();
    return {
      version: 2,
      id: id(),
      date: date(d),
      started: d.toISOString(),
      startTime: formatTime(d),
      mode,
      scope: scope.slice(),
      at: scope[0],
      data: [null, null, null],
      pending: [null, null, null],
      demand: stops.map((s) => s.demand),
      dock: { step: 0, qty: 4 },
      tolerance: 0,
    };
  }
  const parseQty = (s) =>
    typeof s === "string" && /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(s.trim()) && valid(+s) ? +s : null;
  function check(a) {
    const bad = () => {
      throw Error("This isn’t a valid Last Slice v2 backup. Your current count is unchanged.");
    };
    const triple = (t) => Array.isArray(t) && t.length === 3;
    if (
      !a ||
      a.version !== 2 ||
      typeof a.id !== "string" ||
      !/^LS-[a-z0-9-]{4,55}$/i.test(a.id) ||
      !validTime(a.started) ||
      typeof a.startTime !== "string" ||
      !/^(?:0[1-9]|1[0-2]):[0-5]\d [AP]M$/.test(a.startTime) ||
      typeof a.date !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(a.date) ||
      !Number.isFinite(Date.parse(a.date)) ||
      new Date(a.date).toISOString().slice(0, 10) !== a.date ||
      !["Blind", "Assisted"].includes(a.mode) ||
      !Array.isArray(a.scope) ||
      a.scope.length < 1 ||
      a.scope.some((n, i) => ![0, 1, 2].includes(n) || (i && n <= a.scope[i - 1])) ||
      !a.scope.includes(a.at) ||
      !triple(a.data) ||
      !triple(a.pending) ||
      !triple(a.demand) ||
      !a.demand.every(valid) ||
      !a.dock ||
      ![0, 1, 2, 3].includes(a.dock.step) ||
      (a.dock.pending !== undefined &&
        (a.dock.step !== 2 || typeof a.dock.pending !== "string" || a.dock.pending.length > 60)) ||
      !valid(a.dock.qty) ||
      (a.dock.step === 3 && a.dock.qty <= 0) ||
      ![0, 0.25, 0.5, 1].includes(a.tolerance)
    )
      bad();
    for (let i = 0; i < 3; i++) {
      const r = a.data[i],
        p = a.pending[i];
      if (!a.scope.includes(i) && (r !== null || p !== null)) bad();
      for (const obj of [r, p])
        if (
          obj !== null &&
          (!obj ||
            !["kg", "containers"].includes(obj.unit) ||
            typeof obj.note !== "string" ||
            obj.note.length > 160)
        )
          bad();
      if (r !== null && (!valid(r.qty) || !validTime(r.time) || !Number.isInteger(r.rev) || r.rev < 1))
        bad();
      if (p !== null && (typeof p.raw !== "string" || p.raw.length > 60)) bad();
    }
    return a;
  }
  const checked = (a, i) => a.scope.includes(i) && a.data[i] !== null && !a.pending[i];
  const done = (a) => a.scope.filter((i) => checked(a, i)).length;
  const complete = (a) => done(a) === a.scope.length;
  const ready = (a) => a.scope.length === stops.length && complete(a);
  const next = (a, i) =>
    [...a.scope.filter((j) => j > i), ...a.scope.filter((j) => j < i)].find((j) => !checked(a, j));
  function save(a, i, raw, unit, note) {
    const qty = parseQty(raw);
    if (qty === null || !a.scope.includes(i) || !["containers", "kg"].includes(unit))
      throw Error("Enter a quantity from 0 to 999, with up to two decimal places.");
    const clean = note.trim().slice(0, 160),
      old = a.data[i];
    if (!old || old.unit !== unit || old.qty !== qty || old.note !== clean)
      a.data[i] = { qty, unit, note: clean, time: new Date().toISOString(), rev: (old?.rev ?? 0) + 1 };
    a.pending[i] = null;
    return row(a, i);
  }
  function row(a, i) {
    const s = stops[i],
      r = a.data[i],
      ok = checked(a, i),
      sys = a.mode === "Blind" ? null : s.pack * s.book;
    const kg = ok ? number(r.qty * (r.unit === "kg" ? 1 : s.pack)) : null,
      diff = ok && sys !== null ? number(kg - sys) : null;
    const units = ok ? kg / s.pack : null;
    const status = !ok
      ? "PENDING"
      : sys === null
        ? kg
          ? "COUNTED"
          : "EMPTY"
        : diff === 0
          ? "MATCH"
          : kg === 0
            ? "MISSING"
            : sys === 0
              ? "ADDED"
              : "DISCREPANCY";
    return {
      i,
      s,
      r,
      ok,
      sys,
      kg,
      diff,
      units,
      status,
      over: ok && units > s.limit,
      within: diff === null ? null : Math.abs(diff) <= a.tolerance * s.pack + 1e-8,
    };
  }
  function health(a) {
    if (!ready(a)) return [];
    return stops
      .map((s, i) => {
        const x = row(a, i),
          rate = a.demand[i],
          dos = rate ? x.kg / rate : null;
        const risk =
          dos === null
            ? "No demand"
            : dos < 1
              ? "Critical"
              : dos < 1.5
                ? "Expedite"
                : dos < 3
                  ? "Watch"
                  : "Covered";
        return { ...x, rate, dos, risk, gap: Math.max(0, number(rate - x.kg)) };
      })
      .sort((a, b) => (a.dos ?? Infinity) - (b.dos ?? Infinity) || a.i - b.i);
  }
  function movement(a) {
    const d = a.dock,
      received = d.step === 3 ? number(d.qty * 2) : 0;
    return {
      received,
      inbound: d.step === 0 ? 8 : 0,
      outside: [1, 2].includes(d.step) ? 8 : 0,
      stock: checked(a, 0) ? number(row(a, 0).kg + received) : null,
    };
  }
  function setDock(a, step, qty = a.dock.qty) {
    if (
      !ready(a) ||
      ![0, 1, 2, 3].includes(step) ||
      !valid(qty) ||
      (step === 3 && (!qty || a.dock.step !== 2))
    )
      return false;
    a.dock = { step, qty };
    return true;
  }
  const header =
    "Date,Counter,Family,Mode,Start_Time,Count_Time,Location_Type,Where,BOL,Ingredient,System_Units,SYS_kg,Counted_Units,Counted_kg,Variance_Units,Variance_kg,Status,Extra_Flag,Note,Age_Days,Audit_ID,Audit_Scope,Audit_Status,Snapshot_Type,Stops_Expected,Stops_Checked,Schema_Version,Daily_Demand_kg".split(
      ",",
    );
  const csv = (rows) =>
    rows
      .map((r) => r.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(","))
      .join("\r\n");
  function exportCount(a, opening = true) {
    check(a);
    if (opening && !ready(a)) throw Error("A forecast requires all three verified stops.");
    const records = a.scope.map((i) => {
      const { s, sys, kg, units, diff, r, status, ok } = row(a, i);
      const exact = ok && Math.abs(number(units) - units) < 1e-8,
        blind = sys === null;
      const note = ok ? r.note.trim() : "";
      return [
        a.date,
        "Demo visitor",
        "Kitchen ingredients",
        a.mode,
        a.startTime,
        ok ? formatTime(r.time) : "",
        "Station",
        where(i),
        "",
        s.name,
        blind ? null : s.book,
        sys,
        exact ? number(units) : null,
        kg,
        exact && !blind ? number(units - s.book) : null,
        diff,
        status,
        "",
        /^[=+@-]/.test(note) ? "'" + note : note,
        "",
        a.id,
        a.scope.length === 3 ? "FULL" : "AREA",
        complete(a) ? "COMPLETE" : "IN_PROGRESS",
        opening ? "OPENING" : "REVIEW",
        a.scope.length,
        done(a),
        "2",
        a.demand[i],
      ];
    });
    return csv([header, ...records]);
  }
  return {
    stops,
    shipping,
    where,
    create,
    check,
    checked,
    done,
    complete,
    ready,
    next,
    row,
    save,
    health,
    exportCount,
    parseQty,
    formatTime,
    number,
    str,
    date,
    movement,
    setDock,
    csv,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Audit;
