import React, { useState } from "react";
import { Dialog } from "./ui";
import { localDate, shift, sum, money, remaining } from "../ledger";
import { request } from "../services/storage";
import type { AppData, InvoiceItem } from "../types";
import type { Editor } from "../book";
import { Plus, Trash2 } from "lucide-react";
export const labels = {
  customers: "customer",
  suppliers: "supplier",
  invoices: "invoice",
  payments: "receipt",
  entries: "supplier entry",
  expenses: "expense",
};
export default function Edit({
  e,
  data,
  close,
  done,
}: {
  e: Editor;
  data: AppData;
  close: () => void;
  done: () => Promise<void>;
}) {
  const { id, kind: k } = e,
    inv = k === "invoices",
    pay = k === "payments",
    contact = k === "customers" || k === "suppliers",
    supplier = k === "entries";
  const old = data[k].find((x) => x.id === id),
    original = data.invoices.find((i) => i.id === id),
    payment = data.payments.find((i) => i.id === id);
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, set] = useState(false),
    [err, fail] = useState(""),
    [person, choose] = useState(
      e.contact ||
        original?.customerId ||
        payment?.customerId ||
        data.entries.find((i) => i.id === id)?.supplierId ||
        "",
    ),
    [linked, link] = useState(e.invoice || payment?.invoiceId || "");
  const people = supplier ? data.suppliers : data.customers;
  const [items, change] = useState<InvoiceItem[]>(
    original?.items || [
      {
        id: crypto.randomUUID(),
        description: e.quick ? "Udhar / Sale" : "",
        amount: 0,
      },
    ],
  );
  const [date, start] = useState(old && "date" in old ? old.date : localDate()),
    [due, end] = useState(original?.dueDate || (e.quick ? date : shift(14)));
  const active = data.invoices.find((i) => i.id === linked),
    limit = active
      ? remaining(data, active) +
        (payment?.invoiceId === linked ? payment.amount : 0)
      : undefined;
  const [amount, input] = useState(
    String(old && "amount" in old ? old.amount : limit || ""),
  );
  const [review, step] = useState(false);
  function update(i: number, v: Partial<InvoiceItem>) {
    change(items.map((x, j) => (j === i ? { ...x, ...v } : x)));
  }
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (busy) return;
    const body = Object.fromEntries(new FormData(ev.currentTarget)) as Record<
      string,
      unknown
    >;
    if (inv) {
      if (!review && !e.quick) {
        step(true);
        return;
      }
      Object.assign(body, {
        customerId: person,
        customerName: people.find((p) => p.id === person)?.name,
        items,
        date,
        dueDate: e.quick ? date : due,
      });
    }
    if (!contact && !inv) body.amount = Number(amount);
    if (pay) Object.assign(body, { customerId: person, invoiceId: linked });
    if (supplier) body.supplierId = person;
    if (!id && (pay || supplier)) body.requestId = requestId;
    set(true);
    fail("");
    try {
      await request(k + (id ? "/" + id : ""), id ? "PUT" : "POST", body);
      await done();
    } catch (error) {
      fail((error as Error).message);
      set(false);
    }
  }
  return (
    <Dialog
      title={(id ? "Edit " : "New ") + (e.quick ? "sale · Udhar" : labels[k])}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        {inv && !e.quick && (
          <div className="progress">
            {review ? "2 / 2 · Review invoice" : "1 / 2 · Invoice details"}
            <progress max={2} value={review ? 2 : 1} />
          </div>
        )}
        <div className={review ? "hidden" : "fields"}>
          {contact && (
            <>
              {(["name", "phone", "email", "address"] as const).map(
                (key, i) => (
                  <label key={key}>
                    {["Name", "Phone", "Email", "Address / notes"][i]}
                    <input
                      name={key}
                      type={i === 2 ? "email" : i === 1 ? "tel" : "text"}
                      defaultValue={data[k].find((c) => c.id === id)?.[key]}
                      placeholder={
                        i === 1 ? "Indian mobile or +country code" : undefined
                      }
                      required={!i}
                      pattern={!i ? ".*\\S.*" : undefined}
                      maxLength={[120, 40, 254, 500][i]}
                    />
                  </label>
                ),
              )}
            </>
          )}
          {(inv || pay || supplier) && (
            <label>
              {supplier ? "Supplier" : "Customer"}
              <select
                aria-label={supplier ? "Supplier" : "Customer"}
                required
                disabled={!!id}
                value={person}
                onChange={(ev) => {
                  choose(ev.target.value);
                  link("");
                  if (pay) input("");
                }}
              >
                <option value="">Select a contact</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {supplier && (
            <label>
              Entry type
              <select
                name="kind"
                defaultValue={
                  data.entries.find((x) => x.id === id)?.kind ||
                  (e.bill ? "Bill" : "Payout")
                }
              >
                <option>Bill</option>
                <option>Payout</option>
              </select>
              <small>
                Record each supplier bill here once. Payouts only affect cash.
              </small>
            </label>
          )}
          {pay && (
            <label>
              Apply to invoice
              <select
                value={linked}
                onChange={(ev) => {
                  const v = ev.target.value;
                  link(v);
                  if (!id)
                    input(
                      v
                        ? String(
                            remaining(
                              data,
                              data.invoices.find((i) => i.id === v)!,
                            ),
                          )
                        : "",
                    );
                }}
              >
                <option value="">On account · unallocated</option>
                {data.invoices
                  .filter(
                    (i) =>
                      i.customerId === person &&
                      (remaining(data, i) > 0 || payment?.invoiceId === i.id),
                  )
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.date} · #{i.id.slice(-6)} · {money(remaining(data, i))}{" "}
                      due
                    </option>
                  ))}
              </select>
              {data.payments.some(
                (p) => p.customerId === person && !p.invoiceId && p.id !== id,
              ) && (
                <small>
                  Unallocated receipts exist. Check for an existing payment
                  before recording another.
                </small>
              )}
            </label>
          )}
          {k === "expenses" && (
            <>
              <label>
                Expense title
                <input
                  required
                  name="title"
                  maxLength={200}
                  defaultValue={data.expenses.find((x) => x.id === id)?.title}
                />
              </label>
              <label>
                Category
                <select
                  name="category"
                  defaultValue={
                    data.expenses.find((x) => x.id === id)?.category || "Other"
                  }
                >
                  {["Fuel", "Maintenance", "Rent", "Supplies", "Other"].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
              </label>
            </>
          )}
          {!contact && (
            <div className="pair">
              <label>
                Date
                <input
                  required
                  type="date"
                  name="date"
                  value={date}
                  onChange={(ev) => {
                    start(ev.target.value);
                    if (ev.target.value > due) end(ev.target.value);
                  }}
                />
              </label>
              {inv ? (
                !e.quick && (
                  <label>
                    Due date
                    <input
                      required
                      type="date"
                      min={date}
                      value={due}
                      onChange={(ev) => end(ev.target.value)}
                    />
                  </label>
                )
              ) : (
                <label>
                  Amount (₹)
                  <input
                    type="number"
                    required
                    min=".01"
                    max={limit ?? 1e9}
                    step=".01"
                    value={amount}
                    onChange={(ev) => input(ev.target.value)}
                  />
                </label>
              )}
            </div>
          )}
          {inv && (
            <>
              {items.map((x, i) => (
                <div className="line" key={x.id || i}>
                  <label>
                    Description
                    <input
                      required
                      maxLength={500}
                      value={x.description}
                      onChange={(ev) =>
                        update(i, { description: ev.target.value })
                      }
                    />
                  </label>
                  <label>
                    Amount (₹)
                    <input
                      type="number"
                      min=".01"
                      max="1000000000"
                      step=".01"
                      required
                      defaultValue={x.amount || ""}
                      onChange={(ev) =>
                        update(i, { amount: Number(ev.target.value) })
                      }
                    />
                  </label>
                  {items.length > 1 && (
                    <button
                      aria-label="Remove item"
                      type="button"
                      onClick={() => change(items.filter((_, j) => i !== j))}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              ))}
              {!e.quick && items.length < 100 && (
                <button
                  type="button"
                  className="bordered"
                  onClick={() =>
                    change([
                      ...items,
                      { id: crypto.randomUUID(), amount: 0, description: "" },
                    ])
                  }
                >
                  <Plus />
                  Add item
                </button>
              )}
            </>
          )}
          {(pay || supplier || inv) && (
            <label>
              Notes
              <input
                name="notes"
                maxLength={2000}
                defaultValue={old && "notes" in old ? old.notes : ""}
              />
            </label>
          )}
        </div>
        {review && (
          <div className="fields">
            <h3>{people.find((p) => p.id === person)?.name}</h3>
            <p>
              {date} · Due {due}
            </p>
            {items.map((x, i) => (
              <div key={i} className="between">
                {x.description}
                <b>{money(x.amount)}</b>
              </div>
            ))}
          </div>
        )}
        {inv && (
          <div className="between py-4">
            Total <b>{money(sum(items))}</b>
          </div>
        )}
        {err && <p role="alert">{err}</p>}
        <div className="actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => (review ? step(false) : close())}
          >
            {review ? "Back" : "Cancel"}
          </button>
          <button className="primary" disabled={busy}>
            {busy
              ? "Saving…"
              : inv && !review && !e.quick
                ? "Review invoice"
                : "Save " + (e.quick ? "sale" : labels[k])}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
