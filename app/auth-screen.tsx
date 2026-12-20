"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { GenerationSpinner } from "@/components/generation-spinner";

const deadlineKey = "email-code-resend-until";
const addressKey = "email-code-pending";
const primary = "mt-3 min-h-12 w-full rounded-xl bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800 disabled:opacity-60";

export function AuthScreen({ signedIn, email, callbackFailed }: {
  signedIn: boolean;
  email?: string;
  callbackFailed: boolean;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<"send" | "verify" | "logout" | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState(callbackFailed && !signedIn
    ? "That link couldn’t sign you in. Request a new security code." : "");
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const deadline = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  function remember(value: string) {
    try {
      if (value) sessionStorage.setItem(addressKey, value);
      else sessionStorage.removeItem(addressKey);
    } catch { /* The form also works without storage. */ }
  }

  useEffect(() => {
    setReady(true);
    if (signedIn) {
      remember("");
      return;
    }
    try {
      deadline.current = Number(sessionStorage.getItem(deadlineKey)) || 0;
      const saved = sessionStorage.getItem(addressKey);
      if (saved && !callbackFailed) {
        setAddress(saved);
        setSent(true);
      }
    } catch { /* Use in-memory state. */ }
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [signedIn, callbackFailed]);

  useEffect(() => {
    if (sent && !pending) input.current?.focus();
  }, [sent, pending]);

  function cooldown(duration: number) {
    deadline.current = Date.now() + duration * 1000;
    setSeconds(duration);
    try { sessionStorage.setItem(deadlineKey, String(deadline.current)); } catch { /* In memory only. */ }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (locked.current || deadline.current > Date.now()) return;
    const recipient = address.trim();
    if (recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      setError("Enter a valid email address.");
      return;
    }
    locked.current = true;
    setPending("send");
    setError("");
    setNotice("");
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: recipient,
        options: {
          shouldCreateUser: true,
          // Keep previously configured email links usable during the template change.
          emailRedirectTo: window.location.origin + "/auth/callback",
        },
      });
      if (!error) {
        setCode("");
        setAddress(recipient);
        remember(recipient);
        setSent(true);
        cooldown(60);
        if (sent) setNotice("A new code was sent. Use the most recent email.");
      } else if (error.status === 429) {
        cooldown(60);
        setError("Too many requests. Wait before requesting another email.");
      } else if (error.code === "email_address_invalid" || error.code === "validation_failed") {
        setError("Enter a valid email address.");
      } else {
        setError("We couldn’t send your security code. Try again later.");
      }
    } catch {
      setError("Check your connection and try again.");
    } finally {
      locked.current = false;
      setPending(null);
    }
  }

  async function verify(token: string) {
    if (locked.current || !sent || !/^\d{6}$/.test(token)) return;
    locked.current = true;
    setPending("verify");
    setError("");
    setNotice("");
    try {
      const { data, error } = await createClient().auth.verifyOtp({ email: address, token, type: "email" });
      if (error || !data.session) {
        if (error?.status === 429) {
          setError("Too many attempts. Wait a moment before trying again.");
        } else if (error && error.status && error.status >= 500) {
          setError("Verification is unavailable. Try again in a moment.");
        } else {
          setCode("");
          setError("That code is incorrect or expired. Enter the latest code or request another.");
        }
      } else {
        remember("");
        setCode("");
        window.location.replace("/");
        return;
      }
    } catch {
      setError("Check your connection and try verifying again.");
    }
    locked.current = false;
    setPending(null);
  }

  function enter(value: string) {
    if (locked.current) return;
    const digits = value.replace(/[^0-9]/g, "");
    if (digits.length > 6) {
      setCode("");
      setError("Enter the six digits from your email.");
      return;
    }
    setError("");
    setCode(digits);
    if (digits.length === 6) void verify(digits);
  }

  async function signOut() {
    if (locked.current) return;
    locked.current = true;
    setPending("logout");
    setError("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.refresh();
    } catch {
      setError("We couldn’t sign you out. Please try again.");
    } finally {
      locked.current = false;
      setPending(null);
    }
  }

  const countdown = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  return (
    <div className="mt-8 sm:mt-10">
      {signedIn ? (
        <>
          <p className="break-all text-base text-slate-700">Signed in as <strong>{email}</strong></p>
          <button type="button" onClick={signOut} disabled={!ready || !!pending}
            className="mt-5 min-h-12 w-full rounded-xl border border-blue-200 px-4 font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60 sm:w-auto">
            {pending ? "Signing out…" : "Sign Out"}
          </button>
        </>
      ) : !sent ? (
        <form onSubmit={send} noValidate>
          <h2 className="text-xl font-semibold">Sign in or create an account</h2>
          <label htmlFor="email" className="mt-5 mb-2 block text-sm font-semibold">Email address</label>
          <input id="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none"
            spellCheck={false} maxLength={254} required disabled={!!pending} value={address}
            onChange={e => { setAddress(e.target.value); setError(""); }}
            className="block min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base focus:outline-blue-700" />
          <button type="submit" disabled={!ready || !!pending || seconds > 0} className={primary}>
            {pending ? "Sending…" : seconds ? "Send code in " + countdown : "Send security code"}
          </button>
        </form>
      ) : (
        <form onSubmit={e => { e.preventDefault(); void verify(code); }}>
          <h2 className="text-xl font-semibold">Enter your security code</h2>
          <p className="mt-2 text-sm text-slate-600">Check <strong className="break-all">{address}</strong> for your six-digit code. If the email contains a sign-in link instead, open it in this browser.</p>
          <label className="relative mx-auto my-5 grid max-w-sm grid-cols-6 gap-1.5 rounded-xl focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-4">
            <span className="sr-only">Six-digit security code</span>
            <input ref={input} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
              value={code} readOnly={!!pending} onChange={e => enter(e.target.value)}
              onPaste={e => { e.preventDefault(); enter(e.clipboardData.getData("text")); }}
              onClick={e => e.currentTarget.setSelectionRange(code.length, code.length)}
              className="absolute inset-0 z-10 h-full w-full cursor-text text-base opacity-0" />
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} aria-hidden="true" className={"grid h-14 place-items-center rounded-xl border text-2xl font-semibold shadow-inner " +
                (i === code.length ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-slate-50")}>{code[i]}</span>
            ))}
          </label>
          {pending === "verify" ? <GenerationSpinner label="Verifying your code…" /> :
            code.length === 6 ? <button className={primary} disabled={!!pending}>Verify again</button> :
            <p className="text-sm text-slate-600">Verification starts automatically after the sixth digit.</p>}
          <div className="mt-4 flex flex-wrap justify-between gap-x-5 text-sm font-semibold text-blue-700">
            <button type="button" className="min-h-12 disabled:text-slate-500" disabled={!!pending || seconds > 0}
              onClick={send}>{pending === "send" ? "Sending…" : seconds ? "Resend in " + countdown : "Resend security code"}</button>
            <button type="button" className="min-h-12" disabled={!!pending} onClick={() => {
              remember(""); setSent(false); setCode(""); setError(""); setNotice("");
            }}>Change email address</button>
          </div>
        </form>
      )}
      {notice && <p role="status" className="mt-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    </div>
  );
}
