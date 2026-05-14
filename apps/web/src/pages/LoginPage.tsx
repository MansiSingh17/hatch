import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { HatchMark } from "../components/Icons";
import { ThemeToggle } from "../components/ThemeToggle";

export function LoginPage() {
  const auth = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(null);
    setBusy(true);
    try {
      if (mode === "login") await auth.login(email, password);
      else await auth.register(email, name, password);
      const redirect = sessionStorage.getItem("post_login_redirect");
      sessionStorage.removeItem("post_login_redirect");
      nav(redirect ?? "/docs");
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col hatching-bg">
      {/* Top brand */}
      <header className="p-6 flex items-center justify-between">
        <div className="flex items-center gap-2 text-stone-900 dark:text-stone-100">
          <HatchMark size={22} />
          <span className="font-semibold tracking-tight">Hatch</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
              {mode === "login"
                ? "Sign in to your boards."
                : "A whiteboard for hatching ideas, together."}
            </p>
          </div>

          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 shadow-sm p-5 space-y-3">
            {mode === "register" && (
              <Field label="Name">
                <input
                  className="w-full border border-stone-300 dark:border-stone-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900 dark:focus:ring-stone-100"
                  placeholder="Mansi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                />
              </Field>
            )}
            <Field label="Email">
              <input
                className="w-full border border-stone-300 dark:border-stone-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900 dark:focus:ring-stone-100"
                placeholder="you@example.com"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
              />
            </Field>
            <Field label="Password">
              <input
                className="w-full border border-stone-300 dark:border-stone-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900 dark:focus:ring-stone-100"
                placeholder="••••••••"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
              />
            </Field>

            {err && (
              <div className="text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900 rounded-md px-3 py-2">
                {err}
              </div>
            )}

            <button
              onClick={submit}
              disabled={busy}
              className="w-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 rounded-md py-2.5 text-sm font-medium hover:bg-stone-800 dark:hover:bg-stone-200 disabled:opacity-50 transition-colors"
            >
              {busy ? "…" : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </div>

          <button
            className="text-sm text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 mt-4"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setErr(null);
            }}
          >
            {mode === "login"
              ? "Don't have an account? Create one"
              : "Already have an account? Sign in"}
          </button>
        </div>
      </main>

      <footer className="p-6 text-center text-xs text-stone-400 dark:text-stone-500">
        Built as a portfolio project.
      </footer>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-stone-600 dark:text-stone-400 mb-1 block">{label}</span>
      {children}
    </label>
  );
}
