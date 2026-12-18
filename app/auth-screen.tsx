"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Feedback = { kind: "error" | "success"; text: string };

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
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(
    callbackFailed && !signedIn
      ? { kind: "error", text: "This link could not sign you in. Request a new one and open it in this browser." }
      : null,
  );

  useEffect(() => {
    setReady(true);
  }, []);

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const address = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(address)) {
      setFeedback({ kind: "error", text: "Enter a valid email address." });
      return;
    }

    setPending(true);
    setFeedback(null);
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });

      if (!error) {
        setFeedback({ kind: "success", text: "Check your email for the magic link. Open it in this browser." });
      } else if (error.status === 429) {
        setFeedback({ kind: "error", text: "Too many requests. Wait a minute before requesting another link. If you reached the hourly email limit, try again later." });
      } else if (error.code === "email_address_invalid" || error.code === "validation_failed") {
        setFeedback({ kind: "error", text: "Enter a valid email address." });
      } else {
        setFeedback({ kind: "error", text: "We couldn’t send a magic link. Try again in a moment." });
      }
    } catch {
      setFeedback({ kind: "error", text: "We couldn’t reach the sign-in service. Try again in a moment." });
    } finally {
      setPending(false);
    }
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
      ) : (
        <form method="post" onSubmit={sendMagicLink} noValidate>
          <label htmlFor="auth-email" className="mb-2 block text-sm font-semibold">
            Email address
          </label>
          <input
            id="auth-email"
            name="email"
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
            disabled={!ready || pending}
            className="mt-3 min-h-12 w-full rounded-xl bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
          >
            {pending ? "Sending…" : "Send Magic Link"}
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
