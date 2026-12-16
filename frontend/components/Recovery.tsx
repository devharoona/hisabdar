import React, { useState, useEffect } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { request } from "../services/storage";

export default function Recovery({
  email,
  setEmail,
  back,
}: {
  email: string;
  setEmail: (v: string) => void;
  back: (success: boolean) => void;
}) {
  const [sent, stage] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [seconds, wait] = useState(0),
    [code, setCode] = useState("");
  useEffect(() => {
    if (seconds > 0) {
      const id = setTimeout(() => wait(seconds - 1), 1000);
      return () => clearTimeout(id);
    }
  }, [seconds]);
  async function send() {
    if (busy || seconds) return;
    lock(true);
    fail("");
    try {
      await request("auth/forgot-password", "POST", { email });
      stage(true);
      setCode("");
      wait(60);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sent) return send();
    const values = new FormData(event.currentTarget);
    if (values.get("password") !== values.get("confirm")) {
      fail("Passwords do not match.");
      return;
    }
    lock(true);
    fail("");
    try {
      await request("auth/reset-password", "POST", {
        email,
        code,
        password: values.get("password"),
      });
      back(true);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <h1>{sent ? "Check your email" : "Forgot password?"}</h1>
      <p role="status">
        {sent
          ? "If an account exists for " +
            email +
            ", use the six-digit code within 10 minutes. Check your spam folder too."
          : "Enter your sign-in email to request a one-time code."}
      </p>
      {sent ? (
        <>
          <label>
            Verification code
            <input
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              required
              minLength={12}
              maxLength={128}
              name="password"
              autoComplete="new-password"
              placeholder="12–128 characters"
            />
          </label>
          <label>
            Confirm password
            <input
              type="password"
              required
              minLength={12}
              maxLength={128}
              name="confirm"
              autoComplete="new-password"
            />
          </label>
        </>
      ) : (
        <label>
          Email address
          <input
            autoFocus
            required
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary w-full" disabled={busy}>
        {busy ? "Please wait…" : sent ? "Reset password" : "Send code"}
        <ArrowRight />
      </button>
      {sent && (
        <button
          type="button"
          className="link"
          disabled={busy || seconds > 0}
          onClick={send}
        >
          {seconds ? "Resend in " + seconds + "s" : "Resend code"}
        </button>
      )}
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => back(false)}
      >
        <ArrowLeft />
        Back to sign in
      </button>
    </form>
  );
}
