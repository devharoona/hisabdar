import { test } from "node:test";
import assert from "node:assert/strict";
import { summary, state, remaining } from "./ledger.ts";
test("separates credit, receivables, supplier accruals and net cash", () => {
  const d = {
    invoices: [{ customerId: "a", totalAmount: 1000 }],
    payments: [
      { customerId: "a", amount: 400 },
      { customerId: "b", amount: 200 },
    ],
    expenses: [{ amount: 100 }],
    entries: [
      { supplierId: "s", kind: "Bill", amount: 80 },
      { supplierId: "s", kind: "Payout", amount: 30 },
    ],
  };
  const s = summary(d);
  assert.deepEqual(
    [s.due, s.credit, s.payable, s.profit, s.cash],
    [600, 200, 50, 820, 470],
  );
});

test("overdue partial and legacy receipts", () => {
  const i = {
    id: "1",
    status: "Pending",
    dueDate: "2001-01-01",
    totalAmount: 100,
  };
  const d = { payments: [{ invoiceId: "1", amount: 30.01 }] };
  assert.equal(state(d, i), "Overdue");
  assert.equal(remaining(d, i), 69.99);
  assert.equal(state({ payments: [] }, { ...i, status: "Paid" }), "Reconcile");
});
import { reminderUrl } from "./services/reminder.ts";
test("reminders normalize Indian and international numbers and encode text safely", () => {
  for (const phone of [
    "9876543210",
    "09876543210",
    "+91 98765 43210",
    "00919876543210",
  ]) {
    const draft = new URL(reminderUrl(phone, "A & B", 1499.5));
    assert.equal(draft.origin, "https://wa.me");
    assert.equal(draft.pathname, "/919876543210");
    assert.ok(
      draft.searchParams
        .get("text")
        .includes("A & B, your pending balance with us is ₹1499.50"),
    );
  }
  assert.equal(
    new URL(reminderUrl("+44 7700 900123", "QA", 1)).pathname,
    "/447700900123",
  );
  for (const p of [undefined, "", "0000000000", "+91 123", "invalid"])
    assert.equal(reminderUrl(p, "QA", 1), null);
  for (const n of [0, -1, NaN])
    assert.equal(reminderUrl("9876543210", "QA", n), null);
});
