import React, { useState } from "react";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Wallet,
  Clock3,
  ChartNoAxesCombined,
  TrendingUp,
  CalendarDays,
  ChevronRight,
  Receipt,
  Lightbulb,
  ChartSpline,
} from "lucide-react";
import { Amount, Tabs, Empty } from "../components/ui";
import {
  money,
  period,
  summary,
  shift,
  state,
  round,
  localDate,
  remaining,
} from "../ledger";
import { Context, rows } from "../book";
export default function Dashboard({
  c,
  reports,
}: {
  c: Context;
  reports: boolean;
}) {
  const { data: d, go } = c;
  const [days, range] = useState(30),
    [metric, view] = useState("Cash flow"),
    [point, hover] = useState<number>();
  const now = summary(d),
    current = period(d, shift(1 - days), localDate()),
    s = summary(current),
    prev = summary(period(d, shift(1 - 2 * days), shift(-days)));
  const reminders = d.invoices
    .filter(
      (i) =>
        state(d, i) !== "Reconcile" &&
        remaining(d, i) > 0 &&
        (now.customers.get(i.customerId) || 0) > 0,
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const late = reminders.filter((i) => i.dueDate < localDate());
  const trends = [
    { title: "Collected", key: "collected", icon: ArrowDownLeft },
    { title: "Cash out", key: "out", icon: ArrowUpRight },
    { title: "Net cash flow", key: "cash", icon: Wallet },
    { title: "Profit / loss", key: "profit", icon: ChartNoAxesCombined },
  ] as const;
  const bins = days === 7 ? 7 : 10;
  const values = Array.from({ length: bins }, (_, i) => {
    const a = shift(1 - days + Math.floor((i * days) / bins)),
      b = shift(-days + Math.floor(((i + 1) * days) / bins));
    const v = summary(period(current, a, b));
    return {
      label: new Date(b + "T12:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      }),
      from: a,
      to: b,
      income: metric === "Cash flow" ? v.collected : v.sales,
      out: metric === "Cash flow" ? v.expenses + v.paid : v.expenses + v.bills,
    };
  });
  const max = Math.max(1, ...values.flatMap((x) => [x.income, x.out]));
  const focused = values[point ?? bins - 1] || values[bins - 1];
  const count =
    now.sales > 0
      ? Math.round(100 * Math.max(0, 1 - now.due / now.sales))
      : null;
  const transactions = rows(current);
  const cats: { k: string; total: number }[] = [
    ...new Set(current.expenses.map((x) => x.category)),
  ].map((k) => ({
    k,
    total: current.expenses
      .filter((e) => e.category === k)
      .reduce((n, x) => n + x.amount, 0),
  }));
  if (s.bills) cats.push({ k: "Supplier bills", total: s.bills });
  return (
    <>
      <div className="between wrap">
        <div>
          <h1>{reports ? "Financial reports" : "Business overview"}</h1>
          <p>
            {shift(1 - days)} — {localDate()} · INR
          </p>
        </div>
        <label className="period">
          <CalendarDays />
          <select
            aria-label="Time period"
            value={days}
            onChange={(e) => {
              hover(undefined);
              range(+e.target.value);
            }}
          >
            {[7, 30, 90, 365].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="metrics">
        {trends.map(({ title, key, icon: I }) => {
          const n = key === "out" ? s.expenses + s.paid : s[key],
            base = key === "out" ? prev.expenses + prev.paid : prev[key],
            pct = base ? Math.round(((n - base) / Math.abs(base)) * 100) : null;
          return (
            <section className="panel" key={key}>
              <div className="between">
                <span>{title}</span>
                <I />
              </div>
              <Amount value={n} />
              <small>
                {pct === null ? (
                  "No prior comparison"
                ) : (
                  <>
                    <span
                      className={
                        (key === "out" ? pct <= 0 : pct >= 0)
                          ? "positive"
                          : "negative"
                      }
                    >
                      {pct > 0 ? "+" : ""}
                      {pct}%
                    </span>{" "}
                    vs prior {days} days
                  </>
                )}
              </small>
            </section>
          );
        })}
      </div>
      <div className="analytics">
        <section className="panel">
          <div className="between wrap">
            <h2 className="text-[17px]">
              {metric === "Cash flow" ? "Money movement" : "Sales & costs"}
            </h2>
            <Tabs
              values={["Cash flow", "Revenue"]}
              value={metric}
              onChange={view}
            />
          </div>
          <div className="legend">
            <span>
              {metric === "Cash flow" ? "Collections" : "Sales"}{" "}
              <b>{money(metric === "Cash flow" ? s.collected : s.sales)}</b>
            </span>
            <span>
              {metric === "Cash flow" ? "Cash out" : "Costs"}{" "}
              <b>
                {money(
                  s.expenses + (metric === "Cash flow" ? s.paid : s.bills),
                )}
              </b>
            </span>
          </div>
          {!transactions.length ? (
            <Empty icon={ChartSpline} title="No activity in this period">
              <p>Record your first entry or choose another period.</p>
            </Empty>
          ) : (
            <>
              <div className="chart" onMouseLeave={() => hover(undefined)}>
                {values.map((v, i) => (
                  <button
                    key={i}
                    aria-label={
                      v.label +
                      ", " +
                      v.from +
                      " to " +
                      v.to +
                      " " +
                      money(v.income) +
                      " versus " +
                      money(v.out)
                    }
                    onClick={() => hover(i)}
                    onFocus={() => hover(i)}
                    onMouseEnter={() => hover(i)}
                    className={point === i ? "hot" : ""}
                  >
                    <i style={{ height: (v.income / max) * 100 + "%" }} />
                    <i style={{ height: (v.out / max) * 100 + "%" }} />
                    <small>{v.label}</small>
                  </button>
                ))}
              </div>
              <small className="block mt-10" aria-live="polite">
                {focused.from} – {focused.to} · {money(focused.income)} /{" "}
                {money(focused.out)}
              </small>
            </>
          )}
        </section>
        <section className="panel due">
          <div className="between">
            <h2 className="text-[17px]">Outstanding</h2>
            <Clock3 />
          </div>
          <p>All-time balances</p>
          <button onClick={() => go("customers")}>
            <span>
              To collect<strong>{money(now.due)}</strong>
            </span>
            <ChevronRight />
          </button>
          <button onClick={() => go("suppliers")}>
            <span>
              To pay<strong>{money(now.payable)}</strong>
            </span>
            <ChevronRight />
          </button>
          <p>Customer credit · {money(now.credit)}</p>
        </section>
      </div>
      {reports && (
        <div className="analytics">
          <section className="panel">
            <h2 className="text-[17px]">Cost breakdown</h2>
            {cats.length ? (
              cats
                .sort((a, b) => b.total - a.total)
                .map((x) => (
                  <div key={x.k} className="mt-4">
                    <div className="between">
                      {x.k}
                      <b>{money(x.total)}</b>
                    </div>
                    <progress value={x.total} max={s.expenses + s.bills} />
                  </div>
                ))
            ) : (
              <Empty title="No costs recorded" />
            )}
          </section>
          <section className="panel">
            <h2 className="text-[17px]">Profit / loss</h2>
            {Object.entries({
              "Invoiced sales": s.sales,
              "Direct expenses": s.expenses,
              "Supplier bills": s.bills,
              "Recorded profit": s.profit,
            }).map(([k, v]) => (
              <div className="between my-4" key={k}>
                {k}
                <b>{money(v)}</b>
              </div>
            ))}
            <p>
              Margin ·{" "}
              {s.sales ? ((s.profit / s.sales) * 100).toFixed(1) + "%" : "—"}
            </p>
          </section>
        </div>
      )}
      <div className="analytics">
        <section className="panel">
          <div className="between">
            <h2 className="text-[17px]">Recent activity</h2>
            <button className="link" onClick={() => go("transactions")}>
              View all <ArrowRight />
            </button>
          </div>
          {transactions.slice(0, 5).map((x) => (
            <button
              className="feed"
              key={x.id}
              onClick={() => c.open({ kind: x.kind, id: x.id })}
            >
              <span className="avatar">
                {x.type === "Receipt" ? (
                  <ArrowDownLeft />
                ) : x.type === "Sale" ? (
                  <Receipt />
                ) : (
                  <ArrowUpRight />
                )}
              </span>
              <span>
                {x.label}
                <small>
                  {x.type} · {x.date}
                </small>
              </span>
              <b>{money(x.amount)}</b>
            </button>
          ))}
          {!transactions.length && (
            <Empty title="Your ledger starts here">
              <button
                className="bordered"
                onClick={() =>
                  c.open({
                    kind: d.customers.length ? "invoices" : "customers",
                  })
                }
              >
                {d.customers.length ? "Create invoice" : "Add customer"}
              </button>
            </Empty>
          )}
        </section>
        <section className="panel">
          <h2 className="text-[17px]">Payment reminders</h2>
          <p>{late.length} overdue · earliest first</p>
          {reminders.slice(0, 4).map((i) => (
            <button
              className="feed"
              key={i.id}
              onClick={() => go("customers", i.customerId)}
            >
              <span>
                {i.customerName}
                <small>
                  {state(d, i)} · {i.dueDate}
                </small>
              </span>
              <b>{money(remaining(d, i))}</b>
            </button>
          ))}
          {!reminders.length && (
            <Empty icon={CalendarDays} title="No open reminders" />
          )}
          <small>Check unallocated receipts before following up.</small>
        </section>
      </div>
      <section className="panel insight">
        <Lightbulb />
        <div>
          <h2 className="text-[17px]">
            Financial health · collections{" "}
            {count === null ? "—" : count + "/100"}
          </h2>
          <p>
            Percentage of all billed sales covered by receipts, excluding
            customer credits.{" "}
            {late.length
              ? "Review " + late.length + " overdue invoices."
              : s.cash < 0
                ? "Cash out exceeded collections by " + money(-s.cash) + "."
                : "No overdue invoices to review."}
          </p>
        </div>
      </section>
      <p className="mt-4">
        Net cash flow uses receipts less expenses and supplier payouts. Profit
        uses invoiced sales less expenses and supplier bills.
      </p>
    </>
  );
}
