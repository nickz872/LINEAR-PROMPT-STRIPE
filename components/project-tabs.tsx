"use client";

import { useEffect, useRef, useState } from "react";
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
  const bar = useRef<HTMLDivElement>(null);
  const flush = useRef<() => Promise<boolean>>(async () => true);

  function update(p: Snapshot) {
    setProject(p);
    setTabs(previous => [p, ...previous.filter(t => t.id !== p.id)]);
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

  async function select(id: string) {
    if (loading || locked || id === project?.id) return;
    setLoading(true);
    setError("");
    try {
      if (project && !(await flush.current())) return;
      const target = id || project?.id;
      if (!target) return;
      const saved = await read("/api/projects/" + target + "/state", !!id);
      if (id) update(saved);
      else setProject(null);
      if (bar.current) bar.current.scrollLeft = 0;
    } catch {
      setError("Couldn’t switch projects. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  const summary = Array.from(project?.blueprint ?? "");
  return (
    <section aria-label="Project workspace" className="border-t border-slate-200 px-5 py-7 sm:px-14">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Projects</h2>
        <span className="text-xs text-slate-500">Credits —</span>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => select("")} disabled={!project || loading || locked}
          className="min-h-11 shrink-0 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white">
          + New Project
        </button>
        <div ref={bar} className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain py-1">
          {tabs.map(tab => (
            <button key={tab.id} aria-pressed={project?.id === tab.id} title={tab.title}
              disabled={loading || locked} onClick={() => select(tab.id)}
              className="min-h-11 max-w-56 shrink-0 rounded-xl bg-slate-100 px-4 py-2 text-left text-sm font-medium aria-pressed:bg-blue-100 aria-pressed:text-blue-900">
              <span className="block truncate">{tab.title}</span>
              <span className="rounded-lg bg-white/80 px-1 text-xs">{tab.current_milestone ? "M" + tab.current_milestone : "Seed"} · {tab.status}</span>
              <time className="block text-xs text-slate-600" dateTime={tab.updated_at}>{tab.updated_at && new Date(tab.updated_at).toLocaleString()}</time>
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="mt-6 text-red-800">{error} <button className="underline" onClick={() => {
        setError(""); setLoading(true); setRetry(n => n + 1);
      }}>Reload</button></p>}
      {loading && <p role="status">Loading…</p>}
      {project ? (
        <fieldset disabled={loading} className="mt-7 min-w-0 space-y-4 wrap-anywhere">
          <SeedScreen key={project.id} project={project} flush={flush} lock={setLocked}
            onLoad={update} onSave={changes => setTabs(old => old.map(t => t.id === project.id ? { ...t, ...changes } : t))}>
            <h3 className="text-2xl font-semibold">{project.title}</h3>
            <p className="whitespace-pre-wrap text-slate-700">{summary.slice(0, 320).join("")}{summary.length > 320 && "…"}</p>
          </SeedScreen>
        </fieldset>
      ) : !loading && !error && <BlueprintInput onCreate={created => void select(created.id)} />}
    </section>
  );
}
