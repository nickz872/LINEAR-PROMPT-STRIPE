"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { GenerationSpinner } from "@/components/generation-spinner";
import { createClient } from "@/lib/supabase/client";

type Feedback = { kind: "error" | "success"; text: string };
const rateLimitStorageKey = "email-code-rate-limit-until";
const challengeKey = "pending-email-code";

export function AuthScreen({
  signedIn,
  email,
  callbackFailed,
}: {
  signedIn: boolean;
  email?: string;
  callbackFailed: boolean;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [address, setAddress] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(
    callbackFailed && !signedIn
      ? { kind: "error", text: "This link could not sign you in. Request a security code instead." }
      : null,
  );

  useEffect(() => {
    setReady(true);
    try {
      if (signedIn) {
        window.sessionStorage.removeItem(challengeKey);
        return;
      }
      const saved = window.sessionStorage.getItem(challengeKey);
      if (saved) {
        setAddress(saved);
        setSentTo(saved);
      }
      const storedUntil = Number(window.sessionStorage.getItem(rateLimitStorageKey));
      if (storedUntil > Date.now()) setCooldownUntil(storedUntil);
    } catch {
      // Storage can be unavailable in restricted browser contexts.
    }
  }, [signedIn]);

  useEffect(() => {
    if (!cooldownUntil) return;

    const updateCooldown = () => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(remaining);
      if (remaining === 0) {
        setCooldownUntil(0);
        try {
          window.sessionStorage.removeItem(rateLimitStorageKey);
        } catch {
          // The in-memory cooldown still expires normally.
        }
      }
    };

    updateCooldown();
    const intervalId = window.setInterval(updateCooldown, 1000);
    return () => window.clearInterval(intervalId);
  }, [cooldownUntil]);

  function challenge(value: string) {
    setSentTo(value);
    setCode("");
    setFeedback(null);
    try {
      if (value) window.sessionStorage.setItem(challengeKey, value);
      else window.sessionStorage.removeItem(challengeKey);
    } catch {
      // The current page still works without tab storage.
    }
  }

  function startCooldown(seconds: number) {
    const until = Date.now() + seconds * 1000;
    setCooldownUntil(until);
    setCooldownSeconds(seconds);
    try {
      window.sessionStorage.setItem(rateLimitStorageKey, String(until));
    } catch {
      // Keep the countdown in memory.
    }
  }

  async function sendCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy.current || cooldownSeconds > 0) return;
    const recipient = sentTo || address.trim();
    if (recipient.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(recipient)) {
      setFeedback({ kind: "error", text: "Enter a valid email address." });
      return;
    }
    busy.current = true;
    setPending(true);
    setFeedback(null);
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: recipient,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (!error) {
        challenge(recipient);
        startCooldown(60);
        if (sentTo) setFeedback({ kind: "success", text: "New code sent. Use the latest email." });
      } else if (error.status === 429) {
        startCooldown(error.code === "over_email_send_rate_limit" ? 3600 : 60);
        setFeedback({ kind: "error", text: "Too many requests. Wait for the countdown before requesting another code." });
      } else {
        setFeedback({ kind: "error", text: "We couldn’t send a code. Check the email address and try again." });
      }
    } catch {
      setFeedback({ kind: "error", text: "Check your connection and try sending again." });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function enterCode(value: string) {
    if (busy.current || !sentTo) return;
    const token = value.replace(/[\s-]/g, "");
    if (!/^\d{0,6}$/.test(token)) {
      setFeedback({ kind: "error", text: "Enter exactly six digits." });
      return;
    }
    setFeedback(null);
    setCode(token);
    if (token.length !== 6) return;
    busy.current = true;
    setVerifying(true);
    try {
      const { data, error } = await createClient().auth.verifyOtp({
        email: sentTo,
        token,
        type: "email",
      });
      if (data.session && !error) {
        try {
          window.sessionStorage.removeItem(challengeKey);
        } catch {
          // Session cookies are managed by Supabase.
        }
        window.location.replace("/");
        return;
      }
      setFeedback({
        kind: "error",
        text: error?.status === 429
          ? "Too many attempts. Wait a minute before trying again."
          : error?.code === "otp_expired" || error?.status === 403
            ? "That code is invalid or expired. Try the latest code or request a new one."
            : "We couldn’t verify the code. Check the digits and try again.",
      });
    } catch {
      setFeedback({ kind: "error", text: "Check your connection, then enter the code again." });
    }
    setCode("");
    busy.current = false;
    setVerifying(false);
  }

  async function signOut() {
    if (pending) return;

    setPending(true);
    setFeedback(null);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "We couldn’t sign you out. Please try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-8 sm:mt-10">
      {signedIn ? (
        <>
          <p className="break-all text-base text-slate-700">Signed in as <strong>{email}</strong></p>
          <button
            type="button"
            onClick={signOut}
            disabled={!ready || pending}
            className="mt-5 min-h-12 w-full rounded-xl border border-blue-200 px-4 font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60 sm:w-auto"
          >
            {pending ? "Signing out…" : "Sign Out"}
          </button>
        </>
      ) : sentTo ? (
        <section aria-labelledby="code-title" aria-busy={verifying}>
          <h2 id="code-title" className="text-2xl font-semibold tracking-tight">Enter your security code</h2>
          <p className="mt-2 text-slate-600">
            We sent a one-time code to <strong className="break-all">{sentTo}</strong>.
          </p>
          <div className="relative my-5 max-w-sm">
            <input
              autoFocus
              aria-label="Six-digit security code"
              aria-describedby="code-hint"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              value={code}
              readOnly={pending || verifying}
              onClick={(event) => event.currentTarget.setSelectionRange(code.length, code.length)}
              onChange={(event) => void enterCode(event.currentTarget.value)}
              onPaste={(event) => {
                event.preventDefault();
                void enterCode(event.clipboardData.getData("text"));
              }}
              className="peer absolute inset-0 z-10 h-full w-full cursor-text rounded-xl bg-transparent text-base text-transparent caret-transparent outline-none"
            />
            <div aria-hidden="true" className="grid grid-cols-6 gap-1.5 rounded-xl peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-4 sm:gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className={`grid h-14 place-items-center rounded-xl border text-2xl font-semibold tabular-nums ${i === code.length ? "border-blue-600 bg-blue-50" : "border-slate-300 bg-slate-50"}`}>
                  {code[i]}
                </span>
              ))}
            </div>
          </div>
          <p id="code-hint" className="text-sm text-slate-600">Verifies automatically after the sixth digit.</p>
          {verifying && <GenerationSpinner label="Verifying your code…" />}
          <button
            type="button"
            disabled={pending || verifying || cooldownSeconds > 0}
            onClick={() => void sendCode()}
            className="mt-5 min-h-12 w-full rounded-xl bg-blue-700 px-3 font-semibold text-white disabled:opacity-60"
          >
            {pending ? "Sending…" : cooldownSeconds ? `Resend in ${cooldownSeconds}s` : "Resend security code"}
          </button>
          <button
            type="button"
            disabled={pending || verifying}
            onClick={() => challenge("")}
            className="mt-2 min-h-12 w-full font-semibold text-blue-700 disabled:opacity-60"
          >
            Change email address
          </button>
        </section>
      ) : (
        <form method="post" onSubmit={sendCode} noValidate>
          <label htmlFor="auth-email" className="mb-2 block text-sm font-semibold">
            Email address
          </label>
          <input
            id="auth-email"
            name="email"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={254}
            required
            className="block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-offset-1 focus:outline-blue-700"
          />
          <button
            type="submit"
            disabled={!ready || pending || cooldownSeconds > 0}
            className="mt-3 min-h-12 w-full rounded-xl bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
          >
            {pending
              ? "Sending…"
              : cooldownSeconds > 0
                ? `Try again in ${Math.floor(cooldownSeconds / 60)}:${String(cooldownSeconds % 60).padStart(2, "0")}`
                : "Send security code"}
          </button>
        </form>
      )}
      {feedback && (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`mt-4 text-sm leading-relaxed ${feedback.kind === "error" ? "text-red-800" : "text-emerald-900"}`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
