"use client";

import { useEffect, useRef, useState } from "react";
import type { Snapshot, Tab } from "@/lib/resume";
import styles from "./project-carousel.module.css";

type Props = {
  tabs: Tab[];
  active?: string;
  disabled: boolean;
  select: (id: string) => void;
};

function verifiedCount(p: Snapshot) {
  return Array.from({ length: 10 }, (_, i) => i + 1)
    .filter(n => p.tasks_state[n]?.verifiedAt || p.tasks.some(t => t.milestone === n && t.completed)).length;
}

// The list endpoint exposes the current label, not the verification history.
// Read the focused project's existing snapshot without selecting it.
function useProgress(tab: Tab) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const key = tab.id + ":" + tab.updated_at;
  const snapshot = "tasks_state" in tab ? tab as Snapshot : undefined;
  const known = snapshot ? verifiedCount(snapshot) : counts[key];
  useEffect(() => {
    if (known !== undefined || tab.current_milestone === 0) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/projects/" + tab.id + "/state", {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (data.id !== tab.id) throw new Error();
        const value = verifiedCount(data);
        setCounts(old => ({ ...old, [key]: value }));
      } catch {
        if (!controller.signal.aborted) setCounts(old => ({ ...old, [key]: -1 }));
      }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tab.id, tab.current_milestone, known, key]);
  return tab.current_milestone === 0 && !snapshot ? 0 : known;
}

export function ProjectCarousel({ tabs, active, disabled, select }: Props) {
  const [focus, setFocus] = useState(active);
  const [drag, setDrag] = useState(0);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const count = tabs.length;
  const index = Math.max(0, tabs.findIndex(t => t.id === focus));
  const current = tabs[index];
  const progress = useProgress(current);
  useEffect(() => { setFocus(active); }, [active]);

  function move(direction: number) {
    if (disabled || count < 2) return;
    setFocus(tabs[(index + direction + count) % count].id);
  }

  return (
    <section aria-label="My projects" aria-roledescription="carousel" tabIndex={0}
      className={styles.carousel} aria-busy={disabled}
      onKeyDown={event => {
        if (event.altKey || event.metaKey || event.ctrlKey || count < 2) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}>
      <div className={styles.stage}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0 || disabled || count < 2) return;
          suppressClick.current = false;
          pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={event => {
          const start = pointer.current;
          if (!start || start.id !== event.pointerId || !event.buttons) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (!suppressClick.current && (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(dy))) return;
          suppressClick.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag(Math.max(-74, Math.min(74, dx * .65)));
        }}
        onPointerCancel={() => { pointer.current = null; setDrag(0); }}
        onPointerUp={event => {
          const start = pointer.current;
          if (!start || start.id !== event.pointerId) return;
          pointer.current = null;
          setDrag(0);
          const dx = event.clientX - start.x;
          if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(event.clientY - start.y) * 1.25) {
            suppressClick.current = true;
            move(dx < 0 ? 1 : -1);
          }
        }}
        onClickCapture={event => {
          if (event.detail && suppressClick.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}>
        <div className={styles.track} style={{ transform: 'translateX(' + drag + 'px)', transition: drag ? 'none' : undefined }}>
          {tabs.map((tab, position) => {
            let side = position - index;
            if (Math.abs(side) > count / 2) side -= Math.sign(side) * count;
            if (Math.abs(side) > 1) return null;
            const verified = tab.status.startsWith("Verified") || tab.status === "Tasks completed";
            const state = verified ? "Verified" : !tab.current_milestone ? "Draft / Seed" : "In progress";
            const milestone = tab.current_milestone ? "Milestone " + tab.current_milestone + " of 10" : "Seed Contract";
            return (
              <article key={tab.id} aria-hidden={side !== 0} data-side={side}
                className={styles.card + " surface-porcelain"}>
                <div className={styles.meta}>
                  <span>{milestone}</span>
                  <span className={styles.status} data-verified={verified}>{state}</span>
                </div>
                <h3 title={tab.title}>{tab.title}</h3>
                {side === 0 && <>
                  <div className={styles.progress}>
                    <span>{progress === undefined ? "Checking progress…" : progress < 0 ? "Progress unavailable" : progress + " / 10 verified"}</span>
                    {["Generating","Retry","Verified · Retry","Review tasks","Feedback"].includes(tab.status) && <span>{tab.status}</span>}
                  </div>
                  <progress aria-label="Verified milestones" max={10} value={progress >= 0 ? progress : undefined} />
                  <button type="button" className={styles.action + " btn-gloss-primary"}
                    disabled={disabled} onClick={() => select(tab.id)}>
                    Resume project <span aria-hidden="true">→</span>
                  </button>
                </>}
              </article>
            );
          })}
        </div>
      </div>
      <div className={styles.controls}>
        {count > 1 && <button type="button" disabled={disabled} aria-label="Previous project" onClick={() => move(-1)}>‹</button>}
        <span aria-live="polite" aria-atomic="true">
          <span className="sr-only">{current.title}, </span>
          {index + 1} of {count} {count === 1 ? "project" : "projects"}
        </span>
        {count > 1 && <button type="button" disabled={disabled} aria-label="Next project" onClick={() => move(1)}>›</button>}
      </div>
    </section>
  );
}

export function EmptyProjects({ create }: { create: () => void }) {
  return <div className={styles.empty + " surface-midnight"}>
    <h3>Create your first project</h3>
    <button type="button" className={styles.action + " btn-gloss-primary"} onClick={create}>
      + New Project
    </button>
  </div>;
}
