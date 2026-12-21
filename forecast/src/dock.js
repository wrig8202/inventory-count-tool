/* One delivery snapshot from the opening exercise, matched to a verified count.
 * The file supplies a due time only. The replay uses that time as an assumption.
 */
const Dock = (() => {
  "use strict";
  const { splitCSV } =
    typeof module !== "undefined" && module.exports ? require("./forecast.js") : Kitchen;
  const fields = [
    "audit_id",
    "reference",
    "ingredient",
    "status",
    "due",
    "expected_kg",
    "received_kg",
    "opening_kg",
  ];
  const stages = ["In transit", "At the door", "Unloading", "Received"];

  // Only readCount returns a v2 opening snapshot after verifying the full walk.
  function read(raw, count) {
    if (count?.schemaVersion !== 2 || !count.auditId || count.values?.length !== 3)
      throw Error("Import the matching full v2 opening count before its delivery CSV.");
    let rows;
    try {
      rows = splitCSV(raw);
    } catch {
      throw Error("Choose a valid Last Slice delivery CSV under 512 KB.");
    }
    if (rows.length !== 2)
      throw Error("Choose one delivery CSV with a header and a single DEMO-01 row.");
    const [header, row] = rows;
    const keys = header.map((s) => s.toLowerCase());
    if (
      keys.length !== fields.length ||
      !fields.every((key) => keys.includes(key)) ||
      row.length !== keys.length
    )
      throw Error("Expected the eight columns from “Download delivery CSV” in Delivery review.");
    const field = (key) => row[keys.indexOf(key)];
    const weight = (key) => {
      const s = field(key);
      if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(s) || Number(s) > 1998)
        throw Error("Use 0–1,998 kg with up to two decimal places for " + key + ".");
      return Number(s);
    };
    if (field("audit_id") !== count.auditId)
      throw Error("The audit ID differs. Choose a delivery from this opening count.");
    if (weight("opening_kg") !== count.values[0].stock)
      throw Error("Opening mozzarella differs. Export both files from the same count.");
    if (
      field("reference") !== "DEMO-01" ||
      field("ingredient") !== "Mozzarella" ||
      field("due") !== "Saturday 8 AM" ||
      weight("expected_kg") !== 8
    )
      throw Error("Expected DEMO-01, the 8 kg mozzarella order due Saturday at 8 AM.");
    const status = field("status"),
      kg = weight("received_kg"),
      final = status === "Received";
    if (!stages.includes(status))
      throw Error("Unrecognized delivery status. Export a fresh delivery CSV.");
    if (!final && kg !== 0) throw Error("Only a received delivery can add stock.");
    // A case weighs 2 kg. The receiving exercise accepts 0.01 to 999 cases.
    if (final && (!kg || Math.round(kg * 100) % 2))
      throw Error("A confirmed receipt needs 0.01–999 cases of mozzarella, at 2 kg per case.");
    return { id: "DEMO-01", status, kg, expected: 8, auditId: count.auditId, at: 32, final };
  }
  return { read };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Dock;
