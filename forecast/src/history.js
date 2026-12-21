/* Fictional closed receipts. The Friday replay and its edits start after this ledger. */
const SupplierHistory = ((model) => {
  "use strict";
  const { days, items } = model;
  const windows = [7, 30, 90];
  // Whole packs on a repeating Friday–Thursday order calendar.
  const calendars = [
    {
      name: "Dairy",
      packs: [
        [0, 0, 0, 6, 0, 0, 5],
        [0, 5, 0, 0, 0, 5, 0],
      ],
    },
    {
      name: "Mill",
      packs: [
        [0, 0, 0, 2, 0, 0, 2],
        [0, 2, 0, 0, 0, 1, 0],
      ],
    },
    {
      name: "Cannery",
      packs: [
        [0, 0, 0, 2, 0, 0, 2],
        [0, 2, 0, 0, 0, 1, 0],
      ],
    },
  ];
  // Days before opening, by supplier. These overages and shortages offset in aggregate.
  const differences = [
    { 1: -1, 15: -1, 36: 1, 71: -1, 85: -1 },
    { 2: 1, 16: 1, 37: -1, 72: 1, 86: 1 },
  ];
  function history(k, windowDays) {
    const span = windows.includes(Number(windowDays)) ? Number(windowDays) : 7;
    const { name, packs } = calendars[k];
    const item = items[k];
    const totals = ["A", "B"].map((id) => ({
      name: name + " " + id,
      ordered: 0,
      received: 0,
      balance: 0,
    }));
    const rows = [
      [
        "Source",
        "Ingredient",
        "Days_before_opening",
        "Closed_day",
        "Supplier",
        "Original_order_kg",
        "Received_kg",
        "Difference_kg",
        "Running_balance_kg",
      ],
    ];
    for (let ago = span; ago > 0; ago--) {
      const weekday = (7 - (ago % 7)) % 7;
      totals.forEach((t, i) => {
        const ordered = packs[i][weekday] * item.pack;
        const difference = (differences[i][ago] ?? 0) * item.pack;
        const received = ordered + difference;
        t.ordered += ordered;
        t.received += received;
        t.balance += difference;
        rows.push([
          "Fictional",
          item.name,
          ago,
          days[weekday],
          t.name,
          ordered,
          received,
          difference,
          t.balance,
        ]);
      });
    }
    return { span, totals, rows };
  }

  function csv(k, _plan, windowDays) {
    return history(k, windowDays).rows;
  }

  function render(k, _plan, windowDays) {
    const { span, totals } = history(k, windowDays);
    const combined = (key) => totals[0][key] + totals[1][key];
    const row = ({ name, ordered, received, balance }) => {
      const signed = balance < 0 ? "−" + Math.abs(balance) : balance > 0 ? "+" + balance : "0";
      return `<tr><th scope="row">${name}</th><td>${ordered}</td><td>${received}</td>
        <td class="${balance < 0 ? "risk" : "safe"}">${signed}</td></tr>`;
    };
    return `<details class="fold" id="supplierHistory"><summary>Supplier history · ${items[k].name}</summary>
      <div class="historyTools">
        <label>Closed period <select class="field" id="supplierWindow">
          ${windows.map((n) => `<option value="${n}"${span === n ? " selected" : ""}>${n} days</option>`).join("")}
        </select></label>
        <button type="button" class="button light small" id="supplierCSV">Download daily CSV ↓</button>
      </div>
      <table>
        <caption>Fictional supplier totals in kg through Thursday, before the Friday opening.</caption>
        <thead><tr><th scope="col">Supplier</th><th scope="col">Ordered</th><th scope="col">Received</th><th scope="col">Balance</th></tr></thead>
        <tbody>${totals.map(row).join("")}</tbody>
        <tfoot>${row({ name: "Total", ordered: combined("ordered"), received: combined("received"), balance: combined("balance") })}</tfoot>
      </table>
      <p class="fine">Each balance starts at zero and tracks receipts minus original orders. Positive means ahead, negative means behind. Transfers and changes to the current plan stay separate.</p>
      <p aria-live="polite"><b>${totals[0].name} is ${Math.abs(totals[0].balance)} kg behind.</b> The extra ${totals[1].balance} kg from ${totals[1].name} hides that gap in the total.</p>
    </details>`;
  }
  return { render, csv };
})(typeof module !== "undefined" && module.exports ? require("./forecast.js") : Kitchen);
if (typeof module !== "undefined" && module.exports) module.exports = SupplierHistory;
