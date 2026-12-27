// Only the Case 04 event log records both the gate arrival and the physical receipt.
// Match a single shift, then extract the dairy row. Never count ETA as an arrival.
const SupplierLog = (() => {
  "use strict";
  const header = [
    "Audit_ID", "Saturday_time", "Event", "Van", "Order", "Ingredient",
    "Expected_kg", "Received_kg", "Variance_kg", "Dairy_ETA",
    "Cumulative_lunch_gap_ingredient_min",
  ];
  const dairy = "D-07", flour = "F-12", sauce = "R-08";
  const manifest = new Map([
    [dairy, ["DEMO-01", "Mozzarella", "8", "6", "-2"]],
    [flour, ["PO-201", "Flour", "100", "100", "0"]],
    [sauce, ["PO-301", "Tomato sauce", "12", "12", "0"]],
  ]);
  const arrival = "Gate scan", unresolved = "Gate scan - ID unresolved";
  const corrected = "Dispatch correction matched", confirmed = "Receipt confirmed";

  // The fixed export never contains a delimiter, quote or line break within a value.
  function fields(line) {
    const cells = line.split(",");
    if (cells.length !== header.length) throw Error("Choose the Case 04 shift log CSV.");
    return cells.map((cell) => {
      if (/^"[^"]*"$/.test(cell)) return cell.slice(1, -1);
      if (cell.includes('"')) throw Error("Broken CSV quoting. Export the shift log again.");
      return cell;
    });
  }
  function minutes(value) {
    const m = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/.exec(value);
    if (!m) throw Error("Invalid Saturday time in the shift log.");
    return (+m[1] % 12) * 60 + +m[2] + (m[3] === "PM" ? 720 : 0);
  }

  // The two one-door sequences differ in when the dairy van arrives during unloading.
  // If it arrives at the exact minute flour finishes, the gate event is recorded first.
  function timeline(first, gate) {
    if (first !== flour && first !== dairy) throw Error("Missing the first door choice.");
    const expected = [[665, arrival, flour], [685, unresolved, sauce], [690, "First choice", first]];
    expected.push([gate, arrival, dairy]);
    let t = 690;
    for (const van of [first, first === dairy ? flour : dairy, sauce]) {
      if (van === dairy) t = Math.max(t, gate);
      expected.push([t, "Unload started", van]);
      t += van === flour ? 45 : van === dairy ? 15 : 20;
      expected.push([t, "Unload finished", van], [t, confirmed, van]);
    }
    return expected.sort((a, b) => a[0] - b[0]);
  }

  function parse(raw) {
    if (typeof raw !== "string" || raw.length > 16384 || !raw.trim())
      throw Error("Choose one Case 04 shift log CSV under 16 KB.");
    const lines = raw.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
    if (lines.at(-1) === "") lines.pop();
    const columns = fields(lines.shift());
    if (columns.some((name, j) => name !== header[j]) || !lines.length || lines.length > 14)
      throw Error("Use a single Case 04 shift log with its original headers.");
    const rows = lines.map(fields);
    const auditId = rows[0][0], eta = minutes(rows[0][9]);
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(auditId))
      throw Error("Missing or invalid audit ID.");
    if (![705, 720, 735, 750, 765].includes(eta)) throw Error("Invalid dairy ETA.");
    const gates = rows.filter((r) => r[2] === arrival && r[3] === dairy);
    if (gates.length !== 1) throw Error("Include one dairy gate scan from Case 04.");
    const gate = minutes(gates[0][1]);
    if (gate !== eta) throw Error("The dairy scan conflicts with the selected Case 04 arrival.");
    const first = rows.find((r) => r[2] === "First choice")?.[3];
    const expected = timeline(first, gate);
    let cursor = 0, previous = 660, gaps = 0, verified = false, result = null;
    for (const [id, time, event, van, order, item, qty, received, variance, due, gap] of rows) {
      const at = minutes(time);
      if (id !== auditId || minutes(due) !== eta)
        throw Error("The log mixes multiple shifts. Export one Saturday from Case 04.");
      if (event === corrected) {
        // Dispatch may resolve the ID at any user action before the sauce unload.
        const duringGate = expected[cursor - 1]?.[1] === arrival && expected[cursor]?.[1] === "Unload finished";
        if (verified || van !== sauce || cursor < 2 || cursor > 10 || duringGate || at !== Math.max(690, previous))
          throw Error("Invalid dispatch correction in the shift log.");
        verified = true;
      } else {
        const row = expected[cursor++];
        if (!row || at !== row[0] || event !== row[1] || van !== row[2] ||
            (van === sauce && event !== unresolved && !verified))
          throw Error("Conflicting shift events. Use the original gate, unload and receipt rows.");
      }
      const [ref, name, kg, actual, delta] = event === unresolved ? ["", "", ""] : manifest.get(van);
      const receipt = event === confirmed;
      if (order !== ref || item !== name || qty !== kg || received !== (receipt ? actual : "") ||
          variance !== (receipt ? delta : ""))
        throw Error("The order, quantity or variance differs from the Case 04 receipt.");
      // Logged gaps combine all three ingredients and stop growing at 2 PM.
      const elapsed = Math.min(840, at) - Math.min(840, previous);
      if (!/^(0|[1-9]\d{0,2})$/.test(gap) || +gap < gaps || +gap > gaps + 3 * elapsed)
        throw Error("Inconsistent cumulative lunch gap in the shift log.");
      previous = at;
      gaps = +gap;
      if (receipt && van === dairy)
        result = { auditId, gate, posted: at, ordered: +qty, received: +received, missed: gaps };
    }
    if (!result) throw Error("Confirm the dairy receipt in Case 04, then export the shift log.");
    return result;
  }
  return { parse };
})();
if (typeof module !== "undefined" && module.exports) module.exports = SupplierLog;
