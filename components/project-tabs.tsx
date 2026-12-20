"use client";

import { useEffect, useRef, useState } from "react";
import { EmptyProjects, ProjectCarousel } from "./project-carousel";
import { SeedScreen } from "./seed-screen";
import { BlueprintInput } from "./blueprint-input";
import type { Snapshot, Tab } from "@/lib/resume";

export type Project = { id: string; title: string; blueprint: string; current_milestone: number; current_screen: string };

async function read(path: string, select?: boolean) {
  const response = await fetch(path, select === undefined ? { cache: "no-store" } : {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ select }),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error();
  return result.data;
}

export function ProjectTabs() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [project, setProject] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [retry, setRetry] = useState(0);
  const [creating, setCreating] = useState(false);
  const [newId, setNewId] = useState<string>();
  const workspace = useRef<HTMLDivElement>(null);
  const flush = useRef<() => Promise<boolean>>(async () => true);

  function update(p: Snapshot) {
    setProject(p);
    setTabs(previous => previous.some(t => t.id === p.id)
      ? previous.map(t => t.id === p.id ? p : t)
      : [p, ...previous]);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { tabs, active } = await read("/api/projects/resume");
        const saved = active ? await read("/api/projects/" + active + "/state") : null;
        if (cancelled) return;
        setTabs(tabs);
        if (saved) update(saved);
        else setProject(null);
      } catch {
        if (!cancelled) setError("Couldn’t load your projects.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [retry]);

  function revealWorkspace() {
    requestAnimationFrame(() => {
      workspace.current?.focus({ preventScroll: true });
      workspace.current?.scrollIntoView({ block: "start" });
    });
  }

  async function select(id: string) {
    if (loading || locked) return;
    if (id === project?.id || (!id && !project)) {
      setCreating(!id);
      revealWorkspace();
      return;
    }
    setNewId(undefined);
    setLoading(true);
    setError("");
    try {
      if (project && !(await flush.current())) return;
      const target = id || project?.id;
      if (!target) return;
      const saved = await read("/api/projects/" + target + "/state", !!id);
      if (id) update(saved);
      else setProject(null);
      setCreating(!id);
      revealWorkspace();
    } catch {
      setError("Couldn’t switch projects. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  async function openCreated(created: Project) {
    const saved: Snapshot = await read("/api/projects/" + created.id + "/state", true);
    if (saved.id !== created.id) throw new Error("Unexpected project");
    setNewId(created.id);
    update(saved);
    setCreating(false);
    revealWorkspace();
  }

  const summary = Array.from(project?.blueprint ?? "");
  return (
    <section aria-label="Project workspace" className="border-t border-slate-200 px-4 py-5 sm:px-14">
      {creating ? (
        <div ref={workspace} tabIndex={-1} className="scroll-mt-4 focus:outline-none">
          <BlueprintInput onCreate={openCreated} onBack={() => {
            setCreating(false);
            setLoading(true);
            setRetry(n => n + 1);
          }} />
        </div>
      ) : <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">My projects</h2>
          <a href="/account" target="_blank" rel="noopener"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-700 underline-offset-4 hover:underline">
            Account &amp; plan
            <span className="sr-only"> (opens in a new tab)</span>
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none">
              <path d="M4 12l8-8M5 4h7v7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
        </div>
        {tabs.length > 0 && <button onClick={() => select("")} disabled={loading || locked}
          className="min-h-11 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm disabled:bg-blue-100 disabled:text-blue-800">
          + New Project
        </button>}
      </div>
      {tabs.length > 0 && <ProjectCarousel tabs={tabs} active={project?.id}
        disabled={loading || locked} select={select} />}
      {error && <p role="alert" className="mt-6 text-red-800">{error} <button className="underline" onClick={() => {
        setError(""); setLoading(true); setRetry(n => n + 1);
      }}>Reload</button></p>}
      {loading && !tabs.length && <p role="status">Loading…</p>}
      {!loading && !error && !tabs.length && <EmptyProjects create={() => select("")} />}
      <div ref={workspace} tabIndex={-1} className="scroll-mt-4 focus:outline-none">
      {project && (
        <fieldset disabled={loading} className="mt-1 min-w-0 space-y-4 wrap-anywhere">
          <SeedScreen key={project.id} project={project} autoStart={newId === project.id} flush={flush} lock={setLocked}
            onLoad={update} onSave={changes => setTabs(old => old.map(t => t.id === project.id ? { ...t, ...changes } : t))}>
            <h3 className="text-2xl font-semibold">{project.title}</h3>
            <p className="whitespace-pre-wrap text-slate-700">{summary.slice(0, 320).join("")}{summary.length > 320 && "…"}</p>
          </SeedScreen>
        </fieldset>
      )}
      </div>
      </>}
    </section>
  );
}
