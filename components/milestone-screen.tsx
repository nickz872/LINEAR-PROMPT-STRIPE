"use client";

import { useEffect, useRef, useState } from "react";
import { GenerationSpinner } from "./generation-spinner";
import { copyText } from "@/lib/clipboard";

type Props = {
  projectId: string;
  title: string;
  milestone: 1;
  content: string;
  onPrevious: () => void;
};

type Checkpoint = { revision: string; tasks: string[] };
const secondary = "min-h-12 rounded-xl border border-blue-200 px-2 text-sm font-semibold text-blue-800 disabled:opacity-50";
const primary = "min-h-12 rounded-xl bg-blue-700 px-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60";

export function MilestoneScreen({ projectId, title, milestone, content, onPrevious }: Props) {
  const [history, setHistory] = useState([content]);
  const [step, setStep] = useState<number>(milestone);
  const [screen, setScreen] = useState<"prompt" | "paste" | "tasks">("prompt");
  const [answer, setAnswer] = useState("");
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [finished, setFinished] = useState(false);
  const lock = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const count = Array.from(answer).length;

  useEffect(() => {
    heading.current?.focus();
    setCopied(false);
    return () => window.clearTimeout(timer.current);
  }, [screen, step]);

  function copy() {
    const pending = copyText(history[step - 1]);
    window.clearTimeout(timer.current);
    setError("");
    pending.then(success => {
      setCopied(success);
      if (!success) return setError("Select the prompt and copy it manually.");
      if (step === 10) setFinished(true);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    });
  }

  function navigate(direction: number) {
    setError("");
    if (direction === -1 && step === 1) onPrevious();
    else if (step + direction <= history.length) setStep(step + direction);
    else setScreen("paste");
  }

  async function submit() {
    if (lock.current || step !== history.length || step >= 10) return;
    const extracting = screen === "paste";
    if (extracting && (!answer.trim() || count > 30000)) {
      setError("Paste a Codex response of 1 to 30,000 characters.");
      return;
    }
    if (!extracting && !checkpoint) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await fetch(extracting ? "/api/tasks/extract" : "/api/milestone/next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId, milestone: step,
          ...(extracting ? { answer } : { confirmed: true, revision: checkpoint?.revision }),
        }),
      });
      const body = await result.json();
      if (!result.ok || !body?.ok) {
        setError(result.status === 401 ? "Please sign in again." :
          body?.error?.message || "Couldn’t process your response. Please retry.");
        return;
      }
      const data = body.data;
      if (extracting) {
        if (!Array.isArray(data.tasks) || !data.revision) throw new Error();
        setCheckpoint(data);
        setScreen("tasks");
      } else {
        if (data.projectId !== projectId || data.milestone !== step + 1 ||
            typeof data.content !== "string" || !data.content.trim()) throw new Error();
        setHistory(previous => [...previous, data.content]);
        setStep(step + 1);
        setAnswer("");
        setCheckpoint(null);
        setScreen("prompt");
      }
    } catch {
      setError("Couldn’t finish the request. Your response is still here. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4" aria-busy={busy} aria-label="Milestone workspace">
      <span className="inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">
        {step === 10 ? "Milestone 10 of 10 (Production Ready)" : `Milestone #${step} of 10`}
      </span>
      <h3 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
        {screen === "tasks" ? "Tasks to complete" : screen === "paste" ? "Paste Codex’s response" : title}
      </h3>
      {screen === "prompt" && (
        <>
          <pre key={step} tabIndex={0} aria-label="Milestone prompt"
            className="max-h-[48dvh] overflow-y-auto rounded-2xl bg-slate-950 p-5 font-mono text-sm leading-6 whitespace-pre-wrap text-slate-100 select-text">
            {history[step - 1]}
          </pre>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => navigate(-1)} className={secondary}>Previous</button>
            <button type="button" onClick={copy} aria-live="polite" className={primary}>{copied ? "Copied!" : "Copy"}</button>
            {step < 10 ? (
              <button type="button" className={secondary} onClick={() => navigate(1)}>Next</button>
            ) : (
              <span role="status" className="self-center text-center text-sm font-semibold text-emerald-800">
                {finished ? "Complete · 10 of 10" : "Final prompt"}
              </span>
            )}
          </div>
        </>
      )}
      {screen === "paste" && (
        <>
          <p className="text-sm text-slate-600">Remove secrets before submitting. The response is saved and sent to Claude for task extraction.</p>
          <textarea rows={9} aria-label="Codex response" disabled={busy} value={answer}
            onChange={event => { setAnswer(event.target.value); setError(""); }}
            placeholder="Paste the answer, output or status from Codex…"
            className="w-full rounded-xl border border-slate-300 p-3 text-base focus:outline-blue-600" />
          <p className={count > 30000 ? "text-red-700" : "text-right text-sm text-slate-600"}>
            {count.toLocaleString("en-US")} / 30,000
          </p>
          <div className="flex gap-2">
            <button type="button" className={secondary} disabled={busy}
              onClick={() => { setError(""); setScreen("prompt"); }}>Back</button>
            <button type="button" disabled={busy} className={primary + " flex-1"} onClick={submit}>
              {busy ? "Extracting tasks…" : "Extract Tasks & Continue"}
            </button>
          </div>
        </>
      )}
      {screen === "tasks" && checkpoint && (
        <>
          {checkpoint.tasks.length ? (
            <ol className="list-decimal space-y-3 rounded-2xl bg-blue-50 py-4 pr-4 pl-10 text-slate-800">
              {checkpoint.tasks.map((task, index) => <li className="pl-1 whitespace-pre-wrap" key={index}>{task}</li>)}
            </ol>
          ) : (
            <p>No manual developer tasks were found in Codex's response — you're clear to continue.</p>
          )}
          <p className="text-sm text-slate-600">Review the list. Continue when all required actions are complete.</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} className={secondary}
              onClick={() => { setError(""); setScreen("paste"); }}>Back</button>
            <button type="button" disabled={busy} className={primary + " flex-1"} onClick={submit}>
              {busy ? `Generating Milestone #${step + 1}…` : "Tasks Completed"}
            </button>
          </div>
        </>
      )}
      {busy && (
        <GenerationSpinner label={screen === "paste" ? "Claude is reviewing your response…" : `Claude is writing Milestone #${step + 1}…`} />
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    </section>
  );
}
