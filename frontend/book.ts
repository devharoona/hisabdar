import type { AppData, PageView } from "./types";
export type Kind = keyof AppData;
export type RecordRow = AppData[Kind][number];
export type Editor = {
  kind: Kind;
  id?: string;
  contact?: string;
  invoice?: string;
  bill?: boolean;
  quick?: boolean;
};
export type Context = {
  data: AppData;
  open: (e: Editor) => void;
  go: (p: PageView, id?: string) => void;
  print: (kind: Kind, id: string) => void;
  remove: (items: { kind: Kind; id: string }[]) => void;
  notify: (s: string) => void;
};
export function rows(d: AppData) {
  const customers = new Map(d.customers.map((c) => [c.id, c.name])),
    suppliers = new Map(d.suppliers.map((c) => [c.id, c.name]));
  const created = new Map(
    [...d.invoices, ...d.payments, ...d.expenses, ...d.entries].map((x) => [
      x.id,
      (x as { createdAt?: string }).createdAt || "",
    ]),
  );
  return [
    ...d.invoices.map((i) => ({
      kind: "invoices" as const,
      id: i.id,
      contact: i.customerId,
      date: i.date,
      label: customers.get(i.customerId) || i.customerName,
      detail: i.items.map((x) => x.description).join(", "),
      type: "Sale",
      amount: i.totalAmount,
    })),
    ...d.payments.map((p) => ({
      kind: "payments" as const,
      id: p.id,
      contact: p.customerId,
      date: p.date,
      label: customers.get(p.customerId) || "Archived customer",
      detail: p.notes || "Payment received",
      type: "Receipt",
      amount: p.amount,
    })),
    ...d.entries.map((e) => ({
      kind: "entries" as const,
      id: e.id,
      contact: e.supplierId,
      date: e.date,
      label: suppliers.get(e.supplierId) || "Archived supplier",
      detail: e.notes || e.kind,
      type: e.kind,
      amount: e.amount,
    })),
    ...d.expenses.map((e) => ({
      kind: "expenses" as const,
      id: e.id,
      contact: "",
      date: e.date,
      label: e.title,
      detail: e.category,
      type: "Expense",
      amount: e.amount,
    })),
  ].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      created.get(b.id)!.localeCompare(created.get(a.id)!),
  );
}
