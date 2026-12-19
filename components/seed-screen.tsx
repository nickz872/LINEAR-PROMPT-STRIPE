"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";

type Props = { projectId: string; initialContent?: string | null };

export function SeedScreen({ projectId, initialContent }: Props) {
  const [content, setContent] = useState(initialContent ?? "");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function generate() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setCopied(false);
    try {
      const response = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      if (!response.ok) {
        const messages: Record<number, string> = {
          400: "Check your project and blueprint, then try again.",
          401: "Please sign in again to generate a contract.",
          404: "This project is unavailable. Select a different project.",
          502: "The generator couldn’t complete the contract. Please try again later.",
        };
        setError(messages[response.status] ?? "Couldn’t save the contract. Please try again.");
        return;
      }
      const result = await response.json();
      if (!result.ok || result.data?.projectId !== projectId || !result.data.content) {
        setError("Couldn’t load the contract. Reopen the project.");
        return;
      }
      setContent(result.data.content);
    } catch {
      setError("Connection interrupted. Reopen the project to check whether the contract was saved.");
    } finally {
      setBusy(false);
    }
  }

  function copy() {
    const pending = copyText(content);
    window.clearTimeout(timer.current);
    setNotice("");
    pending.then(success => {
      setCopied(success);
      if (success) timer.current = window.setTimeout(() => setCopied(false), 2000);
      else setNotice("Select the contract text and copy it manually.");
    });
  }

  return (
    <section className="mt-6 space-y-4 border-t border-slate-200 pt-6" aria-label="Seed prompt">
      <h4 className="text-xl font-semibold">Seed Contract</h4>
      {content ? (
        <>
          <pre tabIndex={0} className="max-h-[48dvh] overflow-y-auto rounded-2xl bg-slate-950 p-5 font-mono text-sm leading-6 whitespace-pre-wrap text-slate-100 select-text">
            {content}
          </pre>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={copy} aria-live="polite"
              className="min-h-12 flex-1 rounded-xl bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800">
              {copied ? "Copied!" : "Copy"}
            </button>
            <button type="button" onClick={() => setNotice("Milestone #1 generator will be wired in Milestone #5")}
              className="min-h-12 rounded-xl border border-blue-200 px-5 font-semibold text-blue-800 hover:bg-blue-50">
              Generate Milestone #1
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm text-slate-600">Turn your blueprint into a development contract and a ten-milestone roadmap.</p>
      )}
      <button type="button" onClick={generate} disabled={busy}
        className={content
          ? "min-h-11 text-sm font-medium text-blue-800 underline disabled:opacity-60"
          : "min-h-12 w-full rounded-xl bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"}>
        {busy ? "Generating contract…" : content ? "Regenerate Seed Contract" : "Generate Seed Contract"}
      </button>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="text-sm text-blue-900">{notice}</p>}
    </section>
  );
}
