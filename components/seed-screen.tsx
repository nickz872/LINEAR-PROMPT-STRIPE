"use client";

import { blockedBy, MilestoneCarousel3D, verified } from "./milestone-carousel";
import { MilestoneScreen } from "./milestone-screen";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { GenerationSpinner } from "./generation-spinner";
import { SeedReader } from "./seed-reader";

import { useResume, type Workspace } from "./use-resume";

export function SeedScreen(props: Workspace & { children: ReactNode; autoStart?: boolean }) {
  const resume = useResume(props);
  const { state, step, perform, saving, message, busy: operation } = resume;
  const busy = operation === "seed";
  const generating = operation === "first";
  const content = state.prompts.find(p => p.milestone === 0)?.content ?? "";
  const prompt = state.prompts.find(p => p.milestone === 1)?.content;
  const [lastContract, setLastContract] = useState(content);
  useEffect(() => {
    if (content.trim()) setLastContract(content);
  }, [content]);
  const seedFailed = state.generation_status === "failed" && state.generation_action === "seed";
  const displayed = !content.trim() && (seedFailed || busy || message) ? lastContract : content;
  // Only a newly created project may start automatically. Reopens and failures stay manual.
  const started = useRef(false);
  useEffect(() => {
    if (!props.autoStart || started.current || content || step || state.generation_status !== "idle") return;
    started.current = true;
    void perform("seed");
  }, [props.autoStart, content, step, state.generation_status, perform]);

  const generate = () => perform("seed");
  const openMilestone = () => prompt ? perform(undefined, "milestone", 1) : perform("first");

  const [preview, setPreview] = useState<number | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  useEffect(() => setPreview(null), [step, state.id]);
  const selected = preview ?? (step || 1);
  const saved = state.prompts.some(p => p.milestone === selected);
  const locked = blockedBy(state, step);
  const viewing = selected === (step || 1);
  const canAdvance = step < 10 && verified(state, step) && state.current_screen === "tasks";
  const action = saved ? "Open milestone" : selected === 1 ? "Generate Milestone 1" :
    selected === step + 1 && canAdvance ? "Generate Milestone " + selected :
    "Review Milestone " + (selected - 1) + " tasks";

  function openSelected() {
    if (blockedBy(state, selected) || operation) return;
    if (selected === step) {
      workspace.current?.focus({ preventScroll: true });
      workspace.current?.scrollIntoView({ block: "start" });
    } else if (saved) {
      void perform(undefined, "milestone", selected);
    } else if (selected === 1 && content.trim()) {
      void openMilestone();
    } else if (selected === step + 1 && canAdvance) {
      setPreview(null);
      void perform("advance");
    } else if (selected > 1) {
      setPreview(null);
      void perform(undefined, "tasks", selected - 1);
    }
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
    {(step > 0 || !!content.trim()) && <MilestoneCarousel3D project={state} selected={selected}
      select={setPreview} open={openSelected} action={action} />}
    <div ref={workspace} tabIndex={-1} hidden={!viewing || !!locked} className="space-y-4">
    {!locked && !seedFailed && state.generation_status === "failed" && state.generation_action && (state.generation_action === "advance" ? canAdvance : state.generation_action === "extract" ? state.current_screen === "paste" : !step) && (
      <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
        {state.last_error}
        <button disabled={!!operation} className="ml-2 min-h-11 font-semibold underline"
          onClick={() => perform(state.generation_action!)}>Retry</button>
      </div>
    )}
    {locked ? null : step ? <MilestoneScreen key={step} resume={resume} /> : (
    <div className="space-y-4">
    {props.children}
    {seedFailed && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
      {state.last_error || "Seed Contract generation failed."}
      {displayed.trim() ? " Your previous contract is still available. Use Regenerate to retry." : " Try generating again."}
    </p>}
    <SeedReader key={displayed} content={displayed} hasMilestone={!!prompt}
      operation={busy ? "seed" : generating ? "first" : null} generate={generate} advance={openMilestone} />
    {(busy || generating) && (
      <GenerationSpinner label={generating ? "Claude is writing Milestone #1…" : "Claude is writing your seed contract…"} />
    )}
    </div>)}
    </div>
    </fieldset>
    </>
  );
}
