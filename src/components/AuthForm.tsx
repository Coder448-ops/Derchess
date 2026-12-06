"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";
import { useApp } from "@/components/providers";
import { ErrorText } from "@/components/ui";
import { Zap } from "lucide-react";

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!json.ok) return { ok: false, error: json.error ?? "Request failed." };
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, error: "Network error — please try again." };
  }
}

function AuthShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="min-h-[78vh] flex items-center justify-center py-10">
      <div className="w-full max-w-[420px] animate-fade-up">
        <Link href="/" className="flex items-center justify-center gap-2 mb-7">
          <span className="text-emerald-glow">
            <Zap size={26} strokeWidth={2.4} />
          </span>
          <span className="font-display text-2xl">
            Der<span className="text-gold-brand">chess</span>
          </span>
        </Link>
        <div className="panel p-7">
          <h1 className="font-display text-2xl text-white mb-1">{title}</h1>
          <p className="text-ink-500 text-sm mb-6">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const { refresh, toast } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await post("/api/auth/login", { email, password });
    setBusy(false);
    if (!res.ok) {
      setError(res.error!);
      return;
    }
    await refresh();
    toast("Welcome back!", "success");
    router.push(search.get("next") || "/");
  }

  return (
    <AuthShell title="Sign in" subtitle="Continue to your games, puzzles and training.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorText>{error}</ErrorText>
        <label className="block">
          <span className="text-xs font-semibold text-ink-500 uppercase tracking-wide">Email</span>
          <input
            className="input mt-1.5"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-500 uppercase tracking-wide">Password</span>
          <input
            className="input mt-1.5"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="current-password"
          />
        </label>
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <div className="flex justify-between text-sm">
          <Link href="/forgot-password" className="text-ink-500 hover:text-emerald-glow">
            Forgot password?
          </Link>
          <Link href="/register" className="text-emerald-glow hover:underline">
            Create account
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const { refresh, toast } = useApp();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await post("/api/auth/register", { email, password, username });
    setBusy(false);
    if (!res.ok) {
      setError(res.error!);
      return;
    }
    await refresh();
    toast("Account created — welcome to Derchess!", "success");
    const verifyUrl = res.data?.verifyUrl as string | undefined;
    router.push(verifyUrl ? verifyUrl : "/");
  }

  return (
    <AuthShell title="Create your account" subtitle="Free forever. Play, learn and improve.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorText>{error}</ErrorText>
        <label className="block">
          <span className="text-xs font-semibold text-ink-500 uppercase tracking-wide">Username</span>
          <input
            className="input mt-1.5"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. tactical_tom"
            required
            minLength={3}
            maxLength={20}
            pattern="[a-zA-Z0-9_]+"
            title="Letters, numbers and underscore only"
            autoComplete="username"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-500 uppercase tracking-wide">Email</span>
          <input
            className="input mt-1.5"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-ink-500 uppercase tracking-wide">Password</span>
          <input
            className="input mt-1.5"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>
        <p className="text-xs text-ink-500 text-center">
          Already registered?{" "}
          <Link href="/login" className="text-emerald-glow hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<{ message: string; resetUrl?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await post("/api/auth/forgot-password", { email });
    setBusy(false);
    if (res.ok) setSent(res.data as { message: string; resetUrl?: string });
  }

  if (sent) {
    return (
      <AuthShell title="Check your email" subtitle="If that address has an account, a reset link is on its way.">
        <div className="text-sm text-ink-500 space-y-3">
          <p>{sent.message}</p>
          {sent.resetUrl && (
            <p className="bg-ink-700/60 border border-ink-600 rounded-lg p-3">
              Dev mode (no SMTP configured) —{" "}
              <Link href={sent.resetUrl} className="text-emerald-glow underline">
                open the reset link
              </Link>
            </p>
          )}
          <Link href="/login" className="block text-emerald-glow">
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Reset password" subtitle="We'll email you a secure reset link.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <input
          className="input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          required
        />
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
        <Link href="/login" className="text-sm text-ink-500 hover:text-emerald-glow text-center">
          Back to sign in
        </Link>
      </form>
    </AuthShell>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { toast } = useApp();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await post("/api/auth/reset-password", { token, password });
    setBusy(false);
    if (!res.ok) {
      setError(res.error!);
      return;
    }
    toast("Password updated — sign in with your new password.", "success");
    router.push("/login");
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Minimum 8 characters.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorText>{error}</ErrorText>
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password"
          required
          minLength={8}
        />
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmailForm({ token }: { token: string }) {
  const { refresh } = useApp();
  const [state, setState] = useState<"pending" | "ok" | "fail">("pending");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await post("/api/auth/verify-email", { token });
      if (cancelled) return;
      setState(res.ok ? "ok" : "fail");
      await refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [token, refresh]);

  return (
    <AuthShell title="Email verification" subtitle="One moment…">
      <div className="text-center py-4 text-sm">
        {state === "pending" && <p className="text-ink-500">Verifying your email…</p>}
        {state === "ok" && (
          <p className="text-emerald-glow">
            Email verified — your account is fully active.{" "}
            <Link href="/" className="underline">
              Go to dashboard
            </Link>
          </p>
        )}
        {state === "fail" && <p className="text-red-300">That verification link is invalid or expired.</p>}
      </div>
    </AuthShell>
  );
}
