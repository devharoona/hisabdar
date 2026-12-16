import type { AppData } from "../types";
export async function request<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const token = localStorage.getItem("hisabdar_token");
  const res = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (
    res.status === 401 &&
    token &&
    token === localStorage.getItem("hisabdar_token")
  )
    window.dispatchEvent(new Event("hisabdar:unauthorized"));
  if (res.status === 204) return undefined as T;
  const result = await res.json();
  if (!res.ok)
    throw Error(
      res.status >= 500
        ? "Service unavailable. Check your records before retrying."
        : result.error || "Request failed.",
    );
  return result;
}
export const resources = [
  "customers",
  "suppliers",
  "invoices",
  "payments",
  "entries",
  "expenses",
] as const;
export async function load() {
  const values = await Promise.all(resources.map((k) => request(k)));
  if (!values.every(Array.isArray)) throw Error("Incomplete ledger");
  return Object.fromEntries(
    resources.map((k, i) => [k, values[i]]),
  ) as unknown as AppData;
}
