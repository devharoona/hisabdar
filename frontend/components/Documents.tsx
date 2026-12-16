import { SendMail } from "./Mail";
import React from "react";
import { createPortal } from "react-dom";
import { Dialog } from "./ui";
import { rows, type Kind } from "../book";
import type { AppData } from "../types";
import { money, summary, state, remaining, localDate, round } from "../ledger";
import { Printer } from "lucide-react";
export default function Documents({
  data,
  id,
  kind,
  close,
}: {
  data: AppData;
  kind: Kind;
  id: string;
  close: () => void;
}) {
  const inv = data.invoices.find((i) => i.id === id),
    pay = data.payments.find((i) => i.id === id),
    sup = kind === "suppliers";
  const contact = (sup ? data.suppliers : data.customers).find(
    (c) => c.id === (inv?.customerId || pay?.customerId || id),
  );
  const title = inv ? "Invoice" : pay ? "Payment receipt" : "Account statement";
  let balance = 0;
  const doc = (
    <article className="document">
      <div className="between">
        <b>{localStorage.getItem("hisabdar_user")}</b>
        <span>{inv?.date || pay?.date || localDate()}</span>
      </div>
      <h1>{title}</h1>
      <small>#{id.toUpperCase()}</small>
      <h3>{contact?.name || inv?.customerName}</h3>
      <p>
        {contact?.address} {contact?.phone} {contact?.email}
      </p>
      {inv ? (
        <>
          <p>
            Due {inv.dueDate} · {state(data, inv)}
          </p>
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.items.map((x, i) => (
                <tr key={i}>
                  <td>{x.description}</td>
                  <td>{money(x.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <section>
            Total {money(inv.totalAmount)}
            <br />
            {remaining(data, inv) <= 0
              ? "Paid in full"
              : state(data, inv) === "Reconcile"
                ? "Receipt reconciliation required"
                : "Invoice balance " + money(remaining(data, inv))}
          </section>
          <p>{inv.notes}</p>
        </>
      ) : pay ? (
        <>
          <p>{pay.invoiceId ? "Invoice #" + pay.invoiceId : "On account"}</p>
          <p>{pay.notes}</p>
          <section>Received {money(pay.amount)}</section>
        </>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Entry</th>
                <th>Change</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows(data)
                .filter((x) => x.contact === id)
                .reverse()
                .map((x) => {
                  const n = ["Receipt", "Payout"].includes(x.type)
                    ? -x.amount
                    : x.amount;
                  balance = round(balance + n);
                  return (
                    <tr key={x.id}>
                      <td>{x.date}</td>
                      <td>
                        {x.type} · {x.detail}
                      </td>
                      <td>{money(n)}</td>
                      <td>{money(balance)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          <section>
            Net balance{" "}
            {money(
              (sup ? summary(data).suppliers : summary(data).customers).get(
                id,
              ) || 0,
            )}
          </section>
        </>
      )}
      <footer>Thank you for your business.</footer>
    </article>
  );
  return (
    <>
      <Dialog title={title + " preview"} close={close}>
        {doc}
        {!sup && (
          <div className="mb-3">
            <SendMail
              kind={inv ? "transaction" : pay ? "received" : "statement"}
              id={id}
              recipient={contact?.email}
              label={
                inv
                  ? "Email invoice confirmation"
                  : pay
                    ? "Email receipt"
                    : "Email statement"
              }
            />
          </div>
        )}
        <button className="primary w-full" onClick={() => window.print()}>
          <Printer />
          Print / Save PDF
        </button>
      </Dialog>
      {createPortal(<div className="print-only">{doc}</div>, document.body)}
    </>
  );
}
