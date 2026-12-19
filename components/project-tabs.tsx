"use client";

import { useEffect, useRef, useState } from "react";
import { SeedScreen } from "./seed-screen";
import { BlueprintInput } from "./blueprint-input";

type Tab = { id: string; title: string };
export type Project = Tab & { blueprint: string; seedContent?: string | null; current_milestone: number; current_screen: string };

export function ProjectTabs() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [active, setActive] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/projects" + (active ? "/" + active : ""), {
          cache: "no-store", signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !result.ok) {
          setError(response.status === 401 ? "Please sign in again." : "Couldn’t load your project data.");
        } else if (active) setProject(result.data);
        else setTabs(result.data);
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t connect. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [active, attempt]);

  function select(id: string) {
    setError("");
    setLoading(true);
    setProject(null);
    setActive(id);
    setAttempt(n => n + 1);
  }

  const summary = Array.from(project?.blueprint ?? "");
  const details = project && (
    <>
      <h3 className="text-2xl font-semibold">{project.title}</h3>
      <p className="text-sm text-slate-600">Milestone {project.current_milestone} · Screen: {project.current_screen}</p>
      <p className="whitespace-pre-wrap text-slate-700">{summary.slice(0, 320).join("")}{summary.length > 320 && "…"}</p>
    </>
  );
  return (
    <section aria-label="Project workspace" className="border-t border-slate-200 px-5 py-7 sm:px-14">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Projects</h2>
        <span className="text-xs text-slate-500">Credits —</span>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => select("")} disabled={!active && !error}
          className="min-h-11 shrink-0 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white">
          + New Project
        </button>
        <div ref={bar} className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain py-1">
          {tabs.map(tab => (
            <button key={tab.id} aria-pressed={active === tab.id} title={tab.title}
              onClick={event => {
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                select(tab.id);
              }}
              className="min-h-11 max-w-48 shrink-0 truncate rounded-xl bg-slate-100 px-4 text-sm font-medium aria-pressed:bg-blue-100 aria-pressed:text-blue-900">
              {tab.title}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-6 text-red-800">{error} <button className="underline" onClick={() => select(active)}>Retry</button></p>
      ) : loading ? <p role="status" className="mt-6">Loading…</p> : project ? (
        <article className="mt-7 space-y-4 wrap-anywhere">
          {project.current_milestone === 0 && project.current_screen === "seed" ? (
            <SeedScreen key={project.id} projectId={project.id} title={project.title} initialContent={project.seedContent}>
              {details}
            </SeedScreen>
          ) : details}
        </article>
      ) : (
        <BlueprintInput onCreate={created => {
          setTabs(previous => [{ id: created.id, title: created.title }, ...previous]);
          setLoading(true);
          setProject(created);
          setActive(created.id);
          if (bar.current) bar.current.scrollLeft = 0;
        }} />
      )}
    </section>
  );
}
