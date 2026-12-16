import React, { lazy, Suspense, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import Login from "./pages/Login";
import { load } from "./services/storage";
import type { AppData } from "./types";
import { Brand } from "./components/ui";
const Workspace = lazy(() => import("./Workspace"));
export default function App() {
  const [session, sign] = useState(localStorage.getItem("hisabdar_token")),
    [dark, theme] = useState(localStorage.getItem("theme") === "dark");
  function logout() {
    localStorage.removeItem("hisabdar_token");
    localStorage.removeItem("hisabdar_user");
    sign(null);
    location.hash = "";
  }
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === "hisabdar_token" || !e.key) location.reload();
    }
    window.addEventListener("storage", sync);
    window.addEventListener("hisabdar:unauthorized", logout);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("hisabdar:unauthorized", logout);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  return (
    <MotionConfig reducedMotion="user">
      {session ? (
        <Books
          key={session}
          logout={logout}
          dark={dark}
          toggle={() => theme(!dark)}
        />
      ) : (
        <Login
          login={(user) => {
            localStorage.setItem("hisabdar_token", user.token);
            localStorage.setItem("hisabdar_user", user.businessName);
            sign(user.token);
          }}
        />
      )}
    </MotionConfig>
  );
}
function Skeleton() {
  return (
    <div className="p-8" role="status">
      <Brand />
      <p className="my-8">Loading your books…</p>
      {[1, 2, 3].map((n) => (
        <div className="skeleton" key={n} />
      ))}
    </div>
  );
}
function Books(props: {
  logout: () => void;
  toggle: () => void;
  dark: boolean;
}) {
  const [data, set] = useState<AppData>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    fail(false);
    load()
      .then((d) => {
        if (active) set(d);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (failed)
    return (
      <div className="empty">
        <Brand />
        <h2 role="alert">Unable to load your ledger</h2>
        <button className="primary" onClick={() => retry(attempt + 1)}>
          Try again
        </button>
        <button onClick={props.logout}>Sign out</button>
      </div>
    );
  return (
    <Suspense fallback={<Skeleton />}>
      {data ? <Workspace {...props} data={data} set={set} /> : <Skeleton />}
    </Suspense>
  );
}
