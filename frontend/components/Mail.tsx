import React, { useEffect, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { request } from "../services/storage";

export function SendMail({
  kind,
  id,
  recipient,
  label,
}: {
  kind: string;
  id?: string;
  recipient?: string;
  label: string;
}) {
  const [busy, set] = useState(false),
    [message, status] = useState("");
  async function send() {
    if (!recipient) {
      status("Add an email address in Edit contact first.");
      return;
    }
    if (
      !window.confirm(
        label +
          " to " +
          recipient +
          "? Check the address before sharing financial information.",
      )
    )
      return;
    set(true);
    try {
      const r = await request<{ duplicate: boolean; simulated: boolean }>(
        "mail/send",
        "POST",
        { kind, id, recipient },
      );
      status(
        r.duplicate
          ? "Already requested. No duplicate sent."
          : r.simulated
            ? "Simulated email created."
            : "Email accepted for delivery.",
      );
    } catch (e) {
      status((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <div>
      <button className="bordered" disabled={busy} onClick={send}>
        <Mail />
        {busy ? "Sending…" : label}
      </button>
      {message && (
        <small role="status" className="mt-2 max-w-xs">
          {message}
        </small>
      )}
    </div>
  );
}
export function MailSettings() {
  const [account, set] = useState<{ email: string; verified: boolean }>(),
    [code, input] = useState(""),
    [sent, stage] = useState(false),
    [busy, lock] = useState(false),
    [msg, status] = useState("");
  useEffect(() => {
    request<{ email: string; verified: boolean }>("mail/status")
      .then(set)
      .catch(() => status("Email settings unavailable."));
  }, []);
  async function verify(submit: boolean) {
    lock(true);
    status("");
    try {
      await request("mail/verify", "POST", submit ? { code } : {});
      if (submit) set({ ...account!, verified: true });
      else {
        stage(true);
        input("");
        status(
          "Use the code within 10 minutes. You can request another in one minute.",
        );
      }
    } catch (e) {
      status((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <section className="panel mb-6">
      <h3>Email delivery</h3>
      <p className="break-all my-3">{account?.email}</p>
      {account &&
        (account.verified ? (
          <>
            <p className="flex gap-2 mb-4">
              <ShieldCheck />
              Email verified
            </p>
            <SendMail
              kind="report"
              label="Email last month’s report"
              recipient={account.email}
            />
          </>
        ) : (
          <>
            <p>
              Verify this address to send financial emails or open a shared
              document.
            </p>
            {sent && (
              <form
                className="my-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void verify(true);
                }}
              >
                <label>
                  Email verification code
                  <input
                    required
                    pattern="[0-9]{6}"
                    maxLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(e) => input(e.target.value)}
                  />
                </label>
                <button className="primary mt-3" disabled={busy}>
                  Verify email
                </button>
              </form>
            )}
            <button
              className="bordered mt-3"
              disabled={busy}
              onClick={() => verify(false)}
            >
              {sent ? "Resend code" : "Send verification code"}
            </button>
          </>
        ))}
      <p role="status" className="mt-3">
        {msg}
      </p>
    </section>
  );
}
export function SharedDocument({ ticket }: { ticket: string }) {
  const [doc, set] = useState<{
      title: string;
      business: string;
      entries: string[][];
    }>(),
    [msg, status] = useState("Checking access…");
  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(ticket)) {
      status("Invalid document link.");
      return;
    }
    request<NonNullable<typeof doc>>("mail/document/" + ticket)
      .then(set)
      .catch((e) => status(e.message));
  }, [ticket]);
  return (
    <section className="panel max-w-xl mx-auto">
      <h1>{doc?.title || "Shared document"}</h1>
      {doc ? (
        <>
          <h3 className="my-4">{doc.business}</h3>
          {doc.entries.map(([k, v]) => (
            <div className="between py-3" key={k}>
              {k}
              <b>{v}</b>
            </div>
          ))}
          <p>
            Current ledger details may reflect changes since the email was sent.
          </p>
        </>
      ) : (
        <>
          <p className="my-4">{msg}</p>
          <a className="link" href="#settings">
            Email settings
          </a>
        </>
      )}
    </section>
  );
}
