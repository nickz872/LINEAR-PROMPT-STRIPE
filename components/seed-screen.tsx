"use client";

import { MilestoneScreen } from "./milestone-screen";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { GenerationSpinner } from "./generation-spinner";
import { copyText } from "@/lib/clipboard";

import { useResume, type Workspace } from "./use-resume";

export function SeedScreen(props: Workspace & { children: ReactNode; autoStart?: boolean }) {
  const resume = useResume(props);
  const { state, step, perform, saving, message, busy: operation } = resume;
  const busy = operation === "seed";
  const generating = operation === "first";
  const content = state.prompts.find(p => p.milestone === 0)?.content ?? "";
  const prompt = state.prompts.find(p => p.milestone === 1)?.content;
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Only a newly created project may start automatically. Reopens and failures stay manual.
  const started = useRef(false);
  useEffect(() => {
    if (!props.autoStart || started.current || content || step || state.generation_status !== "idle") return;
    started.current = true;
    void perform("seed");
  }, [props.autoStart, content, step, state.generation_status, perform]);

  const generate = () => perform("seed");
  const openMilestone = () => prompt ? perform(undefined, "milestone", 1) : perform("first");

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
    <>
    <fieldset disabled={resume.moving || state.generation_status === "generating"} className="min-w-0 space-y-4">
    <div className="flex items-center justify-between text-xs text-slate-600">
      <span>{state.status} · {state.engineering_declaration_version}</span>
      {saving.startsWith("Unsaved") ?
        <button className="min-h-11 text-red-800 underline" onClick={() => void resume.save()}>{saving}</button>
        : <span role="status">{saving}</span>}
    </div>
    {message && <p role="alert" className="text-red-800">{message}</p>}
    {state.generation_status === "failed" && state.generation_action && (state.generation_action === "advance" ? state.current_screen === "tasks" : state.generation_action === "extract" ? state.current_screen === "paste" : !step) && (
      <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
        {state.last_error}
        <button disabled={!!operation} className="ml-2 min-h-11 font-semibold underline"
          onClick={() => perform(state.generation_action!)}>Retry</button>
      </div>
    )}
    {step ? <MilestoneScreen key={step} resume={resume} /> : (
    <div className="space-y-4">
    {props.children}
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
            <button type="button" onClick={openMilestone} disabled={busy || generating}
              className="min-h-12 rounded-xl border border-blue-200 px-5 font-semibold text-blue-800 hover:bg-blue-50">
              {generating ? "Generating Milestone #1…" : prompt ? "View Milestone #1" : "Generate Milestone #1"}
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm text-slate-600">Turn your blueprint into a development contract and a ten-milestone roadmap.</p>
      )}
      <button type="button" onClick={generate} disabled={busy || generating}
        className={content
          ? "min-h-11 text-sm font-medium text-blue-800 underline disabled:opacity-60"
          : "min-h-12 w-full rounded-xl bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"}>
        {busy ? "Generating contract…" : content ? "Regenerate Seed Contract" : "Generate Seed Contract"}
      </button>
      {(busy || generating) && (
        <GenerationSpinner label={generating ? "Claude is writing Milestone #1…" : "Claude is writing your seed contract…"} />
      )}

      {notice && <p role="status" className="text-sm text-blue-900">{notice}</p>}
    </section>
    </div>)}
    </fieldset>
    </>
  );
}
