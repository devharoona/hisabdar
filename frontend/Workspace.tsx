import { MailSettings, SharedDocument } from "./components/Mail";
import React, { lazy, Suspense, useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Plus,
  Search,
  Sun,
  Moon,
  Bell,
  LogOut,
  Menu,
  CheckCircle,
  ChevronRight,
  Download,
  FileJson,
} from "lucide-react";
import type { AppData, PageView } from "./types";
import { Editor, Kind, Context } from "./book";
import { load, request } from "./services/storage";
import { Brand, Dialog, icons, names, IconButton } from "./components/ui";
import { Records } from "./pages/Records";
import Dashboard from "./pages/Dashboard";
import { exportToCSV, backupData } from "./services/exportService";
import { state, summary } from "./ledger";
const Edit = lazy(() => import("./components/Editor")),
  Documents = lazy(() => import("./components/Documents"));
const pages = Object.keys(names) as PageView[];
export default function Workspace({
  data,
  set,
  logout,
  dark,
  toggle,
}: {
  data: AppData;
  set: (v: AppData) => void;
  logout: () => void;
  dark: boolean;
  toggle: () => void;
}) {
  const [url, route] = useState(location.hash),
    [panel, show] = useState(""),
    [q, search] = useState(""),
    [edit, form] = useState<Editor>(),
    [doc, preview] = useState<{ kind: Kind; id: string }>(),
    [message, notify] = useState(""),
    [pending, remove] = useState<{ kind: Kind; id: string }[]>([]),
    [busy, lock] = useState(false),
    [stale, warn] = useState(false);
  const [view, id = ""] = url.slice(1).split("/"),
    page = pages.find((x) => x === view) || "dashboard";
  const business = localStorage.getItem("hisabdar_user") || "My business";
  useEffect(() => {
    function onRoute() {
      route(location.hash);
      show("");
      form(undefined);
      preview(undefined);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", onRoute);
    return () => window.removeEventListener("hashchange", onRoute);
  }, []);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(t);
    }
  }, [message]);
  function go(view: PageView, id = "") {
    show("");
    location.hash = view + (id ? "/" + id : "");
  }
  function open(e: Editor) {
    show("");
    if (
      !e.id &&
      ["invoices", "payments"].includes(e.kind) &&
      !data.customers.length
    ) {
      notify("Add your first customer to continue.");
      form({ kind: "customers" });
      return;
    }
    if (e.kind === "entries" && !data.suppliers.length) {
      form({ kind: "suppliers" });
      return;
    }
    form(e);
  }
  async function refresh(msg = "Saved to your ledger") {
    try {
      set(await load());
      notify(msg);
    } catch {
      warn(true);
    } finally {
      form(undefined);
    }
  }
  async function erase() {
    lock(true);
    let failed = 0,
      reason = "";
    for (const x of [...pending].sort(
      (a, b) => Number(b.kind === "payments") - Number(a.kind === "payments"),
    )) {
      try {
        await request(x.kind + "/" + x.id, "DELETE");
      } catch (e) {
        failed++;
        reason = (e as Error).message;
      }
    }
    if (!failed && pending.some((x) => x.id === id)) go(page);
    await refresh(
      failed
        ? failed + " could not be deleted. " + reason
        : "Deleted successfully",
    );
    remove([]);
    lock(false);
  }
  const ctx: Context = {
    data,
    go,
    open,
    notify,
    remove,
    print: (kind, id) => preview({ kind, id }),
  };
  const links = (ps: PageView[]) =>
    ps.map((k) => {
      const Icon = icons[k];
      return (
        <button
          aria-current={page === k ? "page" : undefined}
          key={k}
          onClick={() => go(k)}
        >
          <Icon />
          {names[k]}
        </button>
      );
    });
  const totals = summary(data);
  const overdue = data.invoices.filter(
    (i) =>
      state(data, i) === "Overdue" &&
      (totals.customers.get(i.customerId) || 0) > 0,
  );
  function menu(s: string) {
    search("");
    show(s);
  }
  const matches = [
    ...data.customers.map((p) => ({
      label: p.name + " · Customer",
      run: () => go("customers", p.id),
    })),
    ...data.suppliers.map((p) => ({
      label: p.name + " · Supplier",
      run: () => go("suppliers", p.id),
    })),
    ...data.invoices.map((i) => ({
      label: i.customerName + " · #" + i.id,
      run: () => {
        show("");
        preview({ kind: "invoices", id: i.id });
      },
    })),
    ...pages.map((p) => ({ label: names[p], run: () => go(p) })),
  ];
  return (
    <div className="shell">
      <aside className="rail">
        <Brand />
        <nav>
          {links(pages.slice(0, 2))}
          <small>BOOKKEEPING</small>
          {links(pages.slice(2, 7))}
          <small>WORKSPACE</small>
          {links(pages.slice(7))}
        </nav>
        <button className="profile" onClick={() => go("settings")}>
          <span className="avatar">{business.slice(0, 2).toUpperCase()}</span>
          <span>
            {business}
            <small>Business account</small>
          </span>
        </button>
      </aside>
      <main className="workspace">
        <header className="top">
          <span className="desktop flex items-center gap-2">
            <span>Workspace</span>
            <ChevronRight />
            {names[page]}
          </span>
          <span className="mobile">
            <Brand />
          </span>
          <div className="flex items-center gap-1">
            <IconButton title="Search" onClick={() => menu("Search")}>
              <Search />
            </IconButton>
            <IconButton title="Switch theme" onClick={toggle}>
              {dark ? <Sun /> : <Moon />}
            </IconButton>
            <IconButton
              title="Notifications"
              onClick={() => menu("Notifications")}
            >
              <Bell />
              {overdue.length > 0 && <i className="dot" />}
            </IconButton>
            <button
              className="primary desktop ml-3"
              onClick={() => menu("New entry")}
            >
              <Plus />
              New entry
            </button>
          </div>
        </header>
        {stale ? (
          <section className="empty" role="alert">
            <h2>Unable to refresh after saving</h2>
            <p>Check your records before submitting again.</p>
            <button className="primary" onClick={() => location.reload()}>
              Reload
            </button>
          </section>
        ) : (
          <motion.div
            key={url}
            initial={{ opacity: 0.5, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 350, damping: 32 }}
            className="content"
          >
            {view === "mail" ? (
              <SharedDocument ticket={id} />
            ) : page === "dashboard" || page === "reports" ? (
              <Dashboard c={ctx} reports={page === "reports"} />
            ) : page === "settings" ? (
              <>
                <h1>Settings</h1>
                <section className="panel my-6">
                  <h3>{business}</h3>
                  <p>Business account · Indian rupees</p>
                  <button className="feed" onClick={toggle}>
                    {dark ? <Sun /> : <Moon />}Switch to{" "}
                    {dark ? "light" : "dark"} mode
                  </button>
                  <button className="feed" onClick={logout}>
                    <LogOut />
                    Sign out
                  </button>
                </section>
                <MailSettings />
                <div className="analytics">
                  {["Invoice CSV", "Full JSON backup"].map((x, i) => (
                    <section className="panel" key={x}>
                      {i ? <FileJson /> : <Download />}
                      <h3 className="my-4">{x}</h3>
                      <p>
                        {i
                          ? "Includes contacts, bills, receipts, payouts, invoices and expenses. Store this file securely."
                          : "Open invoice totals and statuses in Excel or Google Sheets."}
                      </p>
                      <button
                        className="bordered mt-6"
                        onClick={() =>
                          i ? backupData(data) : exportToCSV(data)
                        }
                      >
                        Download {i ? "backup" : "CSV"}
                      </button>
                    </section>
                  ))}
                </div>
              </>
            ) : (
              <Records ctx={ctx} page={page} id={id} />
            )}
          </motion.div>
        )}
      </main>
      <nav className="bottom">
        {links(["dashboard", "customers"])}
        <button
          className="primary"
          aria-label="New entry"
          onClick={() => menu("New entry")}
        >
          <Plus />
        </button>
        {links(["invoices"])}
        <button onClick={() => menu("All pages")}>
          <Menu />
          More
        </button>
      </nav>
      {panel && (
        <Dialog title={panel} close={() => show("")}>
          {panel === "All pages" ? (
            <nav>
              {links(pages)}
              <button onClick={logout}>
                <LogOut />
                Sign out
              </button>
            </nav>
          ) : panel === "Search" ? (
            <>
              <input
                aria-label="Search workspace"
                value={q}
                onChange={(e) => search(e.target.value)}
                placeholder="Contact, invoice or page"
              />
              {matches
                .filter((m) => m.label.toLowerCase().includes(q.toLowerCase()))
                .slice(0, 12)
                .map((m, i) => (
                  <button className="feed" key={i} onClick={m.run}>
                    {m.label}
                  </button>
                ))}
            </>
          ) : panel === "Notifications" ? (
            overdue.length ? (
              overdue.map((i) => (
                <button
                  className="feed"
                  key={i.id}
                  onClick={() => go("customers", i.customerId)}
                >
                  {i.customerName} · Due {i.dueDate}
                </button>
              ))
            ) : (
              <p>No overdue invoices.</p>
            )
          ) : (
            Object.entries({
              invoices: "Invoice",
              payments: "Payment receipt",
              expenses: "Expense",
              customers: "Customer",
              suppliers: "Supplier",
              entries: "Supplier bill or payout",
            }).map(([k, v]) => (
              <button
                className="feed"
                key={k}
                onClick={() => open({ kind: k as Kind, bill: true })}
              >
                <Plus />
                {v}
              </button>
            ))
          )}
        </Dialog>
      )}
      <Suspense fallback={<div className="toast">Loading…</div>}>
        {edit && (
          <Edit
            e={edit}
            data={data}
            close={() => form(undefined)}
            done={() => refresh()}
          />
        )}
        {doc && (
          <Documents data={data} {...doc} close={() => preview(undefined)} />
        )}
      </Suspense>
      {pending.length > 0 && (
        <Dialog
          title={"Delete " + pending.length + " record(s)?"}
          close={() => {
            if (!busy) remove([]);
          }}
        >
          <p>
            This permanently changes your books. Linked invoices and contacts
            must be cleared of references first.
          </p>
          <div className="actions">
            <button disabled={busy} onClick={() => remove([])}>
              Cancel
            </button>
            <button disabled={busy} className="danger" onClick={erase}>
              {busy ? "Deleting…" : "Delete"}
            </button>
          </div>
        </Dialog>
      )}
      {message && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="toast"
        >
          <CheckCircle />
          {message}
        </motion.div>
      )}
    </div>
  );
}
