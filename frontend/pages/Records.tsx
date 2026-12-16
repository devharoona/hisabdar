import { SendMail } from "../components/Mail";
import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  FileText,
  MessageCircle,
  Plus,
  Search,
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Trash2,
  Printer,
  Check,
  Download,
} from "lucide-react";
import { rows, Context, Kind } from "../book";
import { state, money, summary, remaining, round, sum } from "../ledger";
import { Empty, IconButton, icons } from "../components/ui";
import { reminderUrl } from "../services/reminder";
import { exportToCSV } from "../services/exportService";
import type { PageView } from "../types";
export function Records({
  ctx: c,
  page,
  id,
}: {
  ctx: Context;
  page: PageView;
  id: string;
}) {
  const { data: d, open, go, print, remove } = c;
  const [q, search] = useState(""),
    [filter, select] = useState("All"),
    [sort, order] = useState("Date"),
    [reverse, flip] = useState(false),
    [checked, check] = useState<string[]>([]),
    [from, since] = useState(""),
    [to, until] = useState("");
  const s = summary(d),
    sup = page === "suppliers",
    contacts = sup || page === "customers",
    kind = sup ? "suppliers" : "customers",
    people = d[kind],
    balances = sup ? s.suppliers : s.customers,
    person = people.find((p) => p.id === id),
    balance = balances.get(id) || 0;
  const invoices = page === "invoices",
    list = contacts && !person;
  const types = list
    ? ["Due", "Credit", "Settled"]
    : invoices
      ? ["Pending", "Partial", "Overdue", "Paid", "Reconcile"]
      : page === "expenses"
        ? ["Fuel", "Maintenance", "Rent", "Supplies", "Other"]
        : person
          ? sup
            ? ["Bill", "Payout"]
            : ["Sale", "Receipt"]
          : page === "payments"
            ? ["On account", "Linked"]
            : ["Sale", "Receipt", "Expense", "Bill", "Payout"];
  const term = q.trim().toLowerCase();
  const direction = reverse ? -1 : 1;
  const stats = (v: number) => (v > 0 ? "Due" : v < 0 ? "Credit" : "Settled");
  const cards = people
    .filter(
      (p) =>
        [p.name, p.phone, p.email, p.address]
          .join(" ")
          .toLowerCase()
          .includes(term) &&
        (filter === "All" || stats(balances.get(p.id) || 0) === filter),
    )
    .sort(
      (a, b) =>
        direction *
        (sort === "Amount"
          ? (balances.get(b.id) || 0) - (balances.get(a.id) || 0)
          : a.name.localeCompare(b.name)),
    );
  const paymentLinks = new Set(
    d.payments.filter((x) => x.invoiceId).map((x) => x.id),
  );
  const invoicesById = new Map(d.invoices.map((i) => [i.id, i]));
  let running = 0;
  const records = rows(d)
    .filter((x) =>
      person ? x.contact === id : page === "transactions" || x.kind === page,
    )
    .reverse()
    .map((x) => {
      const i = invoicesById.get(x.id);
      const tag = i
        ? state(d, i)
        : x.kind === "expenses"
          ? x.detail
          : page === "payments"
            ? paymentLinks.has(x.id)
              ? "Linked"
              : "On account"
            : x.type;
      running = round(
        running +
          (["Receipt", "Payout"].includes(x.type) ? -x.amount : x.amount),
      );
      return { ...x, tag, i, running };
    })
    .reverse()
    .filter(
      (x) =>
        (filter === "All" ||
          filter ===
            (invoices || page === "expenses" || page === "payments"
              ? x.tag
              : x.type)) &&
        (!from || x.date >= from) &&
        (!to || x.date <= to) &&
        [x.label, x.detail, x.id, x.type, x.date]
          .join(" ")
          .toLowerCase()
          .includes(term),
    )
    .sort(
      (a, b) =>
        direction *
        (sort === "Amount"
          ? b.amount - a.amount
          : sort === "Name"
            ? a.label.localeCompare(b.label)
            : sort === "Status"
              ? a.tag.localeCompare(b.tag)
              : b.date.localeCompare(a.date)),
    );
  const selected = records.filter((x) => checked.includes(x.id));
  function sortBy(v: string) {
    flip(sort === v ? !reverse : false);
    order(v);
  }
  const action = (v: string) => (
    <button onClick={() => sortBy(v)}>
      {v}
      <ArrowUpDown />
    </button>
  );
  const heading = person
    ? person.name
    : page === "customers"
      ? "Hisab books"
      : page === "suppliers"
        ? "Suppliers"
        : page === "payments"
          ? "Payment receipts"
          : page[0].toUpperCase() + page.slice(1);
  const Icon = icons[page];
  return (
    <>
      {person && (
        <button className="link mb-4" onClick={() => go(kind)}>
          <ArrowLeft />
          All {kind}
        </button>
      )}
      <div className="between wrap">
        <div>
          <h1>{heading}</h1>
          <p>
            {person
              ? [person.phone, person.address].filter(Boolean).join(" · ")
              : list
                ? people.length +
                  " contacts · " +
                  money(sup ? s.payable : s.due) +
                  (sup ? " payable" : " receivable")
                : records.length +
                  " entries" +
                  (page !== "transactions" ? " · " + money(sum(records)) : "")}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {person ? (
            <>
              <button className="bordered" onClick={() => print(kind, id)}>
                <Printer />
                Statement
              </button>
              <button
                className="bordered"
                onClick={() =>
                  open({
                    kind: sup ? "entries" : "invoices",
                    bill: sup,
                    quick: !sup,
                    contact: id,
                  })
                }
              >
                <Plus />
                {sup ? "Bill" : "Sale · Udhar"}
              </button>
              <button
                className="primary"
                onClick={() =>
                  open({ kind: sup ? "entries" : "payments", contact: id })
                }
              >
                {sup ? "Record payout" : "Receive · Jama"}
              </button>
            </>
          ) : (
            <>
              {invoices && (
                <button
                  className="bordered"
                  onClick={() =>
                    exportToCSV({
                      ...d,
                      invoices: (selected.length ? selected : records).map(
                        (x) => x.i!,
                      ),
                    })
                  }
                >
                  <Download />
                  CSV
                </button>
              )}
              {page !== "transactions" && (
                <button
                  className="primary"
                  onClick={() => open({ kind: page as Kind })}
                >
                  <Plus />
                  {list
                    ? sup
                      ? "New supplier"
                      : "New customer"
                    : invoices
                      ? "New invoice"
                      : page === "expenses"
                        ? "New expense"
                        : "New receipt"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {person && (
        <div className="panel between wrap mt-6">
          <div>
            <p>{balance < 0 ? "Credit" : sup ? "You owe" : "To collect"}</p>
            <h2>{money(Math.abs(balance))}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {!sup && balance > 0 && (
              <SendMail
                kind="reminder"
                id={id}
                recipient={person.email}
                label="Email reminder"
              />
            )}
            {!sup && balance > 0 && (
              <button
                className="bordered"
                onClick={() => {
                  const url = reminderUrl(person.phone, person.name, balance);
                  if (url) window.open(url, "_blank", "noopener,noreferrer");
                  else
                    c.notify(
                      "Edit this customer to add a valid mobile number.",
                    );
                }}
              >
                <MessageCircle />
                WhatsApp reminder
              </button>
            )}
            <IconButton title="Edit contact" onClick={() => open({ kind, id })}>
              <Pencil />
            </IconButton>
            <IconButton
              title="Delete contact"
              onClick={() => remove([{ kind, id }])}
            >
              <Trash2 />
            </IconButton>
          </div>
        </div>
      )}
      {invoices && records.some((x) => x.tag === "Reconcile") && (
        <p className="mt-4" role="alert">
          Legacy paid invoices without linked receipts need review. Link
          existing receipts before recording new ones.
        </p>
      )}
      <div className="toolbar">
        <label className="search">
          <Search />
          <input
            aria-label="Search records"
            placeholder={"Search " + (list ? kind : "entries") + "…"}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter"
          value={filter}
          onChange={(e) => select(e.target.value)}
        >
          {["All", ...types].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Sort"
          value={list && sort === "Date" ? "Name" : sort}
          onChange={(e) => sortBy(e.target.value)}
        >
          {(list
            ? ["Name", "Amount"]
            : ["Date", "Amount", "Name", "Status"]
          ).map((t) => (
            <option key={t} value={t}>
              Sort by {t}
            </option>
          ))}
        </select>
        {!list && (
          <>
            <input
              aria-label="From date"
              type="date"
              value={from}
              onChange={(e) => since(e.target.value)}
            />
            <input
              aria-label="To date"
              type="date"
              value={to}
              onChange={(e) => until(e.target.value)}
            />
          </>
        )}
      </div>
      {list ? (
        <div className="contacts">
          {cards.map((p) => {
            const n = balances.get(p.id) || 0;
            return (
              <button
                className="panel contact"
                key={p.id}
                onClick={() => go(kind, p.id)}
              >
                <span className="avatar">
                  {p.name.slice(0, 2).toUpperCase()}
                </span>
                <span>
                  <b>{p.name}</b>
                  <small>{p.phone || p.email || "View ledger"}</small>
                </span>
                <span className="between">
                  <small>{stats(n)}</small>
                  <b>{money(Math.abs(n))}</b>
                </span>
              </button>
            );
          })}
          {!cards.length && (
            <Empty
              icon={Icon}
              title={people.length ? "No matches" : "No " + kind + " yet"}
            >
              <p>
                {people.length
                  ? "Try another search."
                  : "Add a contact to open your first ledger."}
              </p>
            </Empty>
          )}
        </div>
      ) : !records.length ? (
        <Empty icon={Icon} title="No matching entries">
          <p>
            New entries will appear here. Check your filters if you expected a
            result.
          </p>
        </Empty>
      ) : (
        <>
          {selected.length > 0 && (
            <div className="between mb-2">
              <b>{selected.length} selected</b>
              <button className="bordered" onClick={() => remove(selected)}>
                <Trash2 />
                Delete selected
              </button>
            </div>
          )}
          <div className="tablebox">
            <table className="records">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all visible"
                      checked={selected.length === records.length}
                      onChange={(e) =>
                        check(e.target.checked ? records.map((r) => r.id) : [])
                      }
                    />
                  </th>
                  <th>{action("Name")}</th>
                  <th>{action("Date")}</th>
                  <th>{action("Status")}</th>
                  <th>{action("Amount")}</th>
                  {person && <th>Balance</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Select " + x.label}
                        checked={checked.includes(x.id)}
                        onChange={(e) =>
                          check(
                            e.target.checked
                              ? [...checked, x.id]
                              : checked.filter((v) => v !== x.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <b>{person ? x.type : x.label}</b>
                      <small>
                        {x.i ? "#" + x.id.slice(-6) + " · " : ""}
                        {x.detail}
                      </small>
                    </td>
                    <td>
                      {x.date}
                      {x.i && <small>Due {x.i.dueDate}</small>}
                    </td>
                    <td>
                      <span className={"badge " + x.tag}>{x.tag}</span>
                    </td>
                    <td>
                      <b>{money(x.amount)}</b>
                      {x.i &&
                        remaining(d, x.i) > 0 &&
                        remaining(d, x.i) < x.amount && (
                          <small>{money(remaining(d, x.i))} due</small>
                        )}
                    </td>
                    {person && (
                      <td>
                        <small>Balance</small>
                        {money(x.running)}
                      </td>
                    )}
                    <td>
                      <div className="flex justify-end">
                        {x.i && x.tag !== "Paid" && x.tag !== "Reconcile" && (
                          <IconButton
                            title="Record payment"
                            onClick={() =>
                              open({
                                kind: "payments",
                                contact: x.contact,
                                invoice: x.id,
                              })
                            }
                          >
                            <Check />
                          </IconButton>
                        )}
                        {(x.i || x.kind === "payments") && (
                          <IconButton
                            title="Print / PDF"
                            onClick={() => print(x.kind, x.id)}
                          >
                            <Printer />
                          </IconButton>
                        )}
                        <IconButton
                          title="Edit entry"
                          onClick={() => open({ kind: x.kind, id: x.id })}
                        >
                          <Pencil />
                        </IconButton>
                        <IconButton
                          title="Delete entry"
                          onClick={() => remove([x])}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
