import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@fontsource/hedvig-letters-serif/latin-400.css";
import "./style.css";
import { api } from "./api";
import { Journal } from "./Journal";

function Auth({ signedIn }) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await api(
        "/auth/" + (signup ? "register" : "login"),
        "POST",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      signedIn(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <section className="auth-intro">
        <div className="big-drop" aria-hidden="true">
          <img src="/drop.svg" alt="" />
        </div>
        <h1>
          Glucose <br />
          journal
        </h1>
        <p>Record your readings and see how they change over time.</p>
      </section>
      <form key={String(signup)} onSubmit={submit} className="auth-form">
        <h2>{signup ? "Create an account" : "Sign in"}</h2>
        {signup && (
          <label>
            Name
            <input name="name" autoComplete="name" required maxLength="80" />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength="254"
          />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={signup ? 8 : undefined}
            required
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setSignup(!signup);
            setError("");
          }}
        >
          {signup ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
    </main>
  );
}

function App() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");
  async function refresh() {
    try {
      setError("");
      setSession(await api("/session"));
    } catch {
      setError(
        "Unable to open your journal. Check your connection and try again.",
      );
    }
  }
  useEffect(() => {
    refresh();
    window.addEventListener("session-ended", refresh);
    return () => window.removeEventListener("session-ended", refresh);
  }, []);
  async function logout() {
    try {
      await api("/auth/logout", "POST");
      setSession({ ...session, user: null });
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <>
      <header>
        <div className="header-inner">
          <span className="brand">
            <img src="/drop.svg" alt="" />
            Sweety
          </span>
          {session?.user && (
            <div className="account">
              <span>{session.user.name}</span>
              <button className="link" onClick={logout}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      {error && (
        <p className="error global" role="alert">
          {error} <button onClick={refresh}>Retry</button>
        </p>
      )}
      {!session ? (
        <main>{!error && "Opening journal…"}</main>
      ) : session.user ? (
        <Journal today={session.today} />
      ) : (
        <Auth signedIn={(user) => setSession({ ...session, user })} />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
