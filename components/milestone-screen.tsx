"use client";

import { useEffect, useRef, useState } from "react";
import { GenerationSpinner } from "./generation-spinner";
import { copyText } from "@/lib/clipboard";

import { blockedBy, verified } from "./milestone-carousel";
import type { useResume } from "./use-resume";

const secondary = "min-h-12 rounded-xl border border-blue-200 px-2 text-sm font-semibold text-blue-800 disabled:opacity-50";
const primary = "min-h-12 rounded-xl bg-blue-700 px-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60";

export function MilestoneScreen({ resume }: { resume: ReturnType<typeof useResume> }) {
  const { state, step, answer, checkpoint, work, edit, perform, busy } = resume;
  const { title } = state;
  const history = state.prompts.filter(p => p.milestone > 0);
  const latest = history.at(-1)?.milestone ?? 0;
  const screen = state.current_screen === "paste" ? "paste" :
    state.current_screen === "tasks" && checkpoint ? "tasks" : "prompt";
  const [manual, setManual] = useState("");
  const checked = work.checked ?? [];
  const extra = work.manual ?? [];
  const frozen = !!work.verifiedAt || !!checkpoint?.completed || step < latest;
  const finished = verified(state, step);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const count = Array.from(answer).length;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    setCopied(false);
    return () => window.clearTimeout(timer.current);
  }, [screen, step]);

  function copy() {
    const pending = copyText(history.find(p => p.milestone === step)?.content ?? "");
    window.clearTimeout(timer.current);
    setError("");
    pending.then(success => {
      setCopied(success);
      if (!success) return setError("Select the prompt and copy it manually.");
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    });
  }

  function navigate(direction: number) {
    setError("");
    const next = step + direction;
    if (next === 0) return perform(undefined, "seed", 0);
    if (next <= latest && blockedBy(state, next)) return;
    if (next <= latest) return perform(undefined, "milestone", next);
    return perform(undefined, checkpoint && work.draft === undefined ? "tasks" : "paste");
  }

  function submit() {
    if (screen === "tasks" && (!finished || step >= 10)) return;
    if (screen === "paste" && (!answer.trim() || count > 30000)) {
      setError("Paste a Codex response of 1 to 30,000 characters.");
      return;
    }
    setError("");
    return perform(screen === "paste" ? "extract" : "advance");
  }

  return (
    <section className="space-y-4" aria-busy={!!busy} aria-label="Milestone workspace">
      <span className="inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">
        {step === 10 ? "Milestone 10 of 10" : `Milestone #${step} of 10`}
      </span>
      <h3 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
        {screen === "tasks" ? "Tasks to complete" : screen === "paste" ? "Paste Codex’s response" : title}
      </h3>
      {screen === "prompt" && (
        <>
          <pre key={step} tabIndex={0} aria-label="Milestone prompt"
            className="max-h-[48dvh] overflow-y-auto rounded-2xl bg-slate-950 p-5 font-mono text-sm leading-6 whitespace-pre-wrap text-slate-100 select-text">
            {history.find(p => p.milestone === step)?.content ?? ""}
          </pre>
          {checkpoint && work.draft === undefined && <button className="min-h-11 text-sm text-blue-800 underline"
            onClick={() => perform(undefined, "tasks")}>Review saved tasks</button>}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" disabled={!!busy} onClick={() => navigate(-1)} className={secondary}>Previous</button>
            <button type="button" onClick={copy} aria-live="polite" className={primary}>{copied ? "Copied!" : "Copy"}</button>
            {step < 10 ? (
              <button type="button" className={secondary} disabled={!!busy || (step < latest && !!blockedBy(state, step + 1))} onClick={() => navigate(1)}>Next</button>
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
          <p className="text-sm text-slate-600">Remove secrets before pasting. Drafts save automatically. Submit to send the response to Claude.</p>
          <textarea rows={9} aria-label="Codex response" disabled={!!busy} value={answer}
            onChange={event => { edit({ draft: event.target.value }); setError(""); }}
            placeholder="Paste the answer, output or status from Codex…"
            className="w-full rounded-xl border border-slate-300 p-3 text-base focus:outline-blue-600" />
          <p className={count > 30000 ? "text-red-700" : "text-right text-sm text-slate-600"}>
            {count.toLocaleString("en-US")} / 30,000
          </p>
          <div className="flex gap-2">
            <button type="button" className={secondary} disabled={!!busy}
              onClick={() => { setError(""); void perform(undefined, "milestone"); }}>Back</button>
            <button type="button" disabled={!!busy} className={primary + " flex-1"} onClick={submit}>
              {busy ? "Extracting tasks…" : "Extract Tasks & Continue"}
            </button>
          </div>
        </>
      )}
      {screen === "tasks" && checkpoint && (
        <>
          <fieldset className="min-w-0 space-y-4" disabled={!!busy || frozen}>
            {checkpoint.items.length === 0 && !extra.length && (
              <p>No manual developer tasks were found in Codex's response — you're clear to continue.</p>
            )}
            <div className="space-y-2 rounded-2xl bg-blue-50 p-4">
              {checkpoint.items.map((task, index) => (
                <label className="flex min-h-11 items-start gap-3 whitespace-pre-wrap" key={index}>
                  <input type="checkbox" className="mt-1 size-5 shrink-0"
                    checked={checked.includes(index)}
                    onChange={e => edit({ checked: e.target.checked ? [...checked, index] : checked.filter(i => i !== index) }, true)} />
                  {task}
                </label>
              ))}
              {extra.map((task, index) => (
                <label key={index} className="flex min-h-11 items-start gap-3">
                  <input type="checkbox" className="mt-1 size-5 shrink-0" checked={task.done}
                    onChange={() => edit({ manual: extra.map((t,i) => i === index ? { ...t, done: !t.done } : t) }, true)} />
                  {task.text}
                </label>
              ))}
            </div>
            {!frozen && <div className="flex gap-2">
              <input aria-label="Manual task" placeholder="Manual task" maxLength={500} value={manual}
                onChange={e => setManual(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-base" />
              <button className={secondary} disabled={!manual.trim() || extra.length >= 100} onClick={() => {
                edit({ manual: [...extra, { text: manual.trim(), done: false }] }, true);
                setManual("");
              }}>+ Add Task</button>
            </div>}
            <label className="block text-sm font-semibold">Implementation notes
              <textarea rows={3} maxLength={2000} value={work.notes ?? ""}
                onChange={e => edit({ notes: e.target.value })}
                className="mt-2 block w-full rounded-xl border border-slate-300 p-3 text-base font-normal" />
            </label>
            {!frozen && <button className={secondary}
              disabled={checked.length !== checkpoint.items.length || extra.some(t => !t.done) || !!manual.trim()}
              onClick={() => perform(undefined, undefined, step, true)}>
              Confirm Codex VERIFIED and lock my checklist
            </button>}
          </fieldset>
          {work.verifiedAt && <p className="text-sm text-emerald-800">Verification confirmed by you · {new Date(work.verifiedAt).toLocaleString()}</p>}
          <p className="text-sm text-slate-600">Review the list. Continue when all required actions are complete.</p>
          <div className="flex gap-2">
            <button type="button" className={secondary} disabled={!!busy}
              onClick={() => perform(undefined, frozen ? "milestone" : "paste")}>Back</button>
            {!checkpoint.completed && step === latest && step < 10 && <button type="button" disabled={!finished || !!busy || !!manual.trim()} className={primary + " flex-1"} onClick={submit}>
              {busy ? `Generating Milestone #${step + 1}…` : "Tasks Completed"}
            </button>}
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
