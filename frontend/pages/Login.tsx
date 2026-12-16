import Recovery from "../components/Recovery";
import React, { useState } from "react";
import { Brand } from "../components/ui";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { request } from "../services/storage";
function Landscape() {
  const lines = Array.from({ length: 6 }, (_, i) =>
    Array.from({ length: 161 }, (_, j) => {
      const x = j * 5,
        y =
          356 +
          i * 75 +
          Math.sin(j * 0.04 + i * 1.6) * 75 +
          Math.cos(j * 0.077 + i) * 34 +
          Math.sin(j * 1.8) * 3 +
          Math.sin(j * 0.31) * 7;
      return x + "," + Math.round(y);
    }).join(" "),
  );
  return (
    <svg
      className="scene"
      viewBox="0 0 800 850"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="hatch"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V4" stroke="#fff6d5" strokeWidth=".8" />
        </pattern>
      </defs>
      <circle cx="505" cy="282" r="119" fill="#edbf59" />
      {[135, 157, 185, 219, 259].map((r) => (
        <circle
          key={r}
          cx="505"
          cy="282"
          r={r}
          stroke="#c59a45"
          opacity=".38"
          fill="none"
        />
      ))}
      {lines.map((line, i) => (
        <g key={i}>
          <polygon
            points={line + " 800,850 0,850"}
            fill={
              [
                "#dfbc75",
                "#ba985c",
                "#938555",
                "#686c4e",
                "#424e40",
                "#223a31",
              ][i]
            }
          />
          {Array.from({ length: 26 }, (_, k) => (
            <polyline
              key={k}
              points={line}
              fill="none"
              stroke="#fff5cb"
              opacity=".45"
              strokeWidth=".8"
              transform={"translate(" + k * 3 + " " + k * 4 + ")"}
            />
          ))}
          <polygon
            points={line + " 800,850 0,850"}
            fill="url(#hatch)"
            opacity=".38"
          />
        </g>
      ))}
      <path d="M0 765Q250 710 800 741V850H0" fill="#d8b675" />
      {Array.from({ length: 40 }, (_, i) => (
        <path
          key={i}
          d={
            "M" +
            ((i * 47) % 800) +
            " " +
            (754 + i * 2.5) +
            "h" +
            ((i * 29) % 196)
          }
          stroke="#fff3be"
          strokeWidth="2"
        />
      ))}
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(800 35) scale(-1 1)" : ""}>
          <path d="M0 725L355 850H0" fill="#182f28" />
          {Array.from({ length: 44 }, (_, j) => (
            <path
              key={j}
              transform={
                "translate(" +
                j * 7 +
                " " +
                (740 + j * 2.5) +
                ") scale(" +
                (1 - j / 49) * (0.5 + Math.abs(Math.sin(j * 9))) +
                ")"
              }
              fill="#182f28"
              d="M0 0l-24 6 10-22-6 3 11-22-5 2 10-26-4 2L0-94 9-58l-4 2 10 25-6-3 11 23-8-2L25 6Z"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
export default function Login({
  login,
}: {
  login: (user: { businessName: string; token: string }) => void;
}) {
  const [signup, mode] = useState(false),
    [busy, set] = useState(false),
    [error, fail] = useState(""),
    [show, reveal] = useState(false);
  const [recover, setRecover] = useState(false),
    [updated, success] = useState(false);
  const [email, setEmail] = useState("");
  function switchMode() {
    success(false);
    mode(!signup);
    reveal(false);
    fail("");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(true);
    fail("");
    try {
      login(
        await request(
          "auth/" + (signup ? "register" : "login"),
          "POST",
          Object.fromEntries(new FormData(e.currentTarget)),
        ),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <main className="auth">
      <section>
        <Brand />
        {recover ? (
          <Recovery
            email={email}
            setEmail={setEmail}
            back={(ok) => {
              setRecover(false);
              success(ok);
            }}
          />
        ) : (
          <form onSubmit={submit}>
            <h1>{signup ? "Open your books" : "Welcome back"}</h1>
            <p>
              {signup
                ? "Create your Hisabdar workspace."
                : "Sign in to your business ledger."}
            </p>
            {signup && (
              <label>
                Business name
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  name="businessName"
                  autoComplete="organization"
                />
              </label>
            )}
            <label>
              Email address
              <input
                required
                type="email"
                name="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@business.com"
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <span className="password">
                <input
                  required
                  key={signup ? "register" : "login"}
                  name="password"
                  minLength={signup ? 12 : 1}
                  maxLength={128}
                  type={show ? "text" : "password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => reveal(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            {!signup && (
              <button
                className="link justify-self-end"
                disabled={busy}
                type="button"
                onClick={() => {
                  fail("");
                  reveal(false);
                  setRecover(true);
                }}
              >
                Forgot password?
              </button>
            )}
            {updated && (
              <p role="status">
                Password updated. Sign in with your new password.
              </p>
            )}
            {signup && <small>Use 12–128 characters.</small>}
            {error && (
              <p role="alert">
                {error}{" "}
                {signup && error.includes("already") && (
                  <button type="button" className="link" onClick={switchMode}>
                    Sign in with this email
                  </button>
                )}
              </p>
            )}
            <button className="primary w-full" disabled={busy}>
              {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
              <ArrowRight />
            </button>
            <p className="text-center">
              {signup ? "Already registered?" : "New to Hisabdar?"}{" "}
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={switchMode}
              >
                {signup ? "Sign in" : "Create account"}
              </button>
            </p>
          </form>
        )}
        <small>Hisabdar &nbsp; / &nbsp; Business accounting</small>
      </section>
      <aside>
        <Landscape />
        <div>
          <span className="eyebrow">THE HISABDAR LEDGER</span>
          <h2>
            Every rupee,
            <br />
            <em>accounted for.</em>
          </h2>
        </div>
      </aside>
    </main>
  );
}
