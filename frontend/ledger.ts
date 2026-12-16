import type { AppData, Invoice } from "./types";
export const localDate = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export const shift = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDate(d);
};
export const money = (n: number) =>
  n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  });
export const round = (v: number) => Math.round(v * 100) / 100;
export const sum = (rows: { amount: number }[]) =>
  rows.reduce((n, r) => n + Math.round(r.amount * 100), 0) / 100;
export function summary(d: AppData) {
  const customers = new Map<string, number>(),
    suppliers = new Map<string, number>();
  function add(m: Map<string, number>, id: string, n: number) {
    m.set(id, round((m.get(id) || 0) + n));
  }
  for (const i of d.invoices) add(customers, i.customerId, i.totalAmount);
  for (const p of d.payments) add(customers, p.customerId, -p.amount);
  for (const e of d.entries)
    add(suppliers, e.supplierId, e.kind === "Bill" ? e.amount : -e.amount);
  const positive = (m: Map<string, number>, sign = 1) =>
    round([...m.values()].reduce((a, v) => a + Math.max(0, v * sign), 0));
  const sales = sum(d.invoices.map((i) => ({ amount: i.totalAmount }))),
    collected = sum(d.payments),
    expenses = sum(d.expenses),
    bills = sum(d.entries.filter((e) => e.kind === "Bill")),
    paid = sum(d.entries.filter((e) => e.kind === "Payout"));
  return {
    customers,
    suppliers,
    sales,
    collected,
    expenses,
    bills,
    paid,
    due: positive(customers),
    credit: positive(customers, -1),
    payable: positive(suppliers),
    profit: round(sales - expenses - bills),
    cash: round(collected - expenses - paid),
  };
}
export function period(d: AppData, start: string, end: string) {
  const test = (v: { date: string }) => v.date >= start && v.date <= end;
  return {
    ...d,
    invoices: d.invoices.filter(test),
    entries: d.entries.filter(test),
    payments: d.payments.filter(test),
    expenses: d.expenses.filter(test),
  };
}
const byInvoice = new WeakMap<AppData["payments"], Map<string, number>>();
export function remaining(d: AppData, i: Invoice) {
  let totals = byInvoice.get(d.payments);
  if (!totals) {
    totals = new Map();
    for (const p of d.payments)
      if (p.invoiceId)
        totals.set(
          p.invoiceId,
          (totals.get(p.invoiceId) || 0) + Math.round(p.amount * 100),
        );
    byInvoice.set(d.payments, totals);
  }
  return round(i.totalAmount - (totals.get(i.id) || 0) / 100);
}
export function state(d: AppData, i: Invoice) {
  const left = remaining(d, i);
  if (i.status === "Paid" && left === i.totalAmount) return "Reconcile";
  return left <= 0
    ? "Paid"
    : i.dueDate < localDate()
      ? "Overdue"
      : left < i.totalAmount
        ? "Partial"
        : "Pending";
}
