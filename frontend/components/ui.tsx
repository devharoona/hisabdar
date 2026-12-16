import React, { useRef, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  LayoutDashboard,
  ArrowLeftRight,
  Users,
  Truck,
  Files,
  Receipt,
  Wallet,
  ChartColumn,
  Settings,
  ArrowDownLeft,
  ArrowUpRight,
  User,
  Bell,
  Search,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  X,
} from "lucide-react";
import { money } from "../ledger";
export const icons = {
  dashboard: LayoutDashboard,
  transactions: ArrowLeftRight,
  customers: Users,
  suppliers: Truck,
  invoices: Files,
  payments: Receipt,
  expenses: Wallet,
  reports: ChartColumn,
  settings: Settings,
  income: ArrowDownLeft,
  expense: ArrowUpRight,
  profile: User,
  notifications: Bell,
  search: Search,
  add: Plus,
  edit: Pencil,
  delete: Trash2,
  export: Download,
  import: Upload,
  analytics: ChartColumn,
};
export const names = {
  dashboard: "Overview",
  transactions: "Transactions",
  customers: "Customers",
  suppliers: "Suppliers",
  invoices: "Invoices",
  payments: "Receipts",
  expenses: "Expenses",
  reports: "Reports",
  settings: "Settings",
};
export function Brand() {
  return (
    <span className="brand">
      <img width="36" height="36" src="/mark.svg" alt="" />
      Hisabdar
    </span>
  );
}
export function Empty({
  title,
  children,
  icon: Icon = BookOpen,
}: {
  title: string;
  children?: React.ReactNode;
  icon?: typeof BookOpen;
}) {
  return (
    <div className="empty">
      <motion.div initial={{ y: 5, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <svg width="106" height="76" viewBox="0 0 106 76" aria-hidden>
          <path
            d="M12 60H94M7 30h8m-4-4v8m77-20h10m-5-5v10"
            stroke="currentColor"
          />
          <rect
            x="26"
            y="12"
            width="45"
            height="48"
            rx="6"
            fill="var(--gold)"
            transform="rotate(-12 48 36)"
          />
          <rect
            x="34"
            y="11"
            width="45"
            height="50"
            rx="6"
            stroke="currentColor"
            fill="var(--paper)"
          />
          <Icon x="44" y="23" width="26" height="26" />
        </svg>
      </motion.div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="between">
        <h2 id="dialog-title">{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Amount({ value }: { value: number }) {
  const reduce = useReducedMotion(),
    [amount, set] = useState(value);
  useEffect(() => {
    if (reduce) {
      set(value);
      return;
    }
    const start = performance.now();
    let id = 0;
    function tick(t: number) {
      const f = Math.min(1, Math.max(0, (t - start) / 300));
      set(value * (1 - (1 - f) ** 3));
      if (f < 1) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value, reduce]);
  return <strong aria-label={money(value)}>{money(amount)}</strong>;
}
export function Tabs({
  values,
  value,
  onChange,
}: {
  values: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <div className="tabs">
      {values.map((v) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
export function IconButton({
  title,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      title={title}
      aria-label={title}
      className="icon"
      data-tip={title}
    >
      {children}
    </button>
  );
}
