"use client";

import { useState, useEffect } from "react";
import AgentApp from "@/components/AgentApp";
import { agentConfig } from "@/lib/config";

export default function Page() {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (sessionStorage.getItem("kit_auth") === "true") {
      setAuthed(true);
    }
    setChecking(false);
  }, []);

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (password === agentConfig.demoPassword) {
      sessionStorage.setItem("kit_auth", "true");
      setAuthed(true);
    } else {
      setError(true);
      setPassword("");
    }
  }

  if (checking) return null;
  if (authed) return <AgentApp />;

  return (
    <div className="h-full flex items-center justify-center bg-brand-dark">
      <div className="w-full max-w-sm mx-4">
        {/* Logo card */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-brand-surface border border-brand-border mb-4">
            <svg
              className="w-7 h-7 text-brand-accent"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
              />
            </svg>
          </div>
          <h1 className="text-xl font-semibold text-brand-text">
            KIT TURBINES
          </h1>
          <p className="text-sm text-brand-muted mt-1">Business Assistant</p>
        </div>

        {/* Login form */}
        <form
          onSubmit={handleLogin}
          className="bg-brand-surface border border-brand-border rounded-xl p-6 space-y-4"
        >
          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-brand-muted mb-1.5"
            >
              Access password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(false);
              }}
              placeholder="Enter password"
              autoFocus
              className={`w-full bg-brand-dark border rounded-lg px-4 py-2.5 text-sm text-brand-text placeholder-brand-muted outline-none transition-colors ${
                error
                  ? "border-red-500/60 focus:border-red-500"
                  : "border-brand-border focus:border-brand-accent/60"
              }`}
            />
            {error && (
              <p className="text-xs text-red-400 mt-1.5">
                Incorrect password. Please try again.
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full bg-brand-accent text-brand-dark font-semibold text-sm rounded-lg py-2.5 hover:bg-blue-400 transition-colors"
          >
            Sign in
          </button>
        </form>

        <p className="text-center text-xs text-brand-muted mt-6">
          Powered by{" "}
          <span className="text-brand-accent font-medium">RichnowCompany</span>
        </p>
      </div>
    </div>
  );
}
