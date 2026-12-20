"use client";

import { useRef, useState } from "react";
import type { Snapshot } from "@/lib/resume";
import styles from "./milestone-carousel.module.css";

const steps = Array.from({ length: 10 }, (_, i) => i + 1);

export function verified(project: Snapshot, n: number) {
  return !!project.tasks_state[n]?.verifiedAt ||
    project.tasks.some(task => task.milestone === n && task.completed);
}

export function blockedBy(project: Snapshot, n: number) {
  return steps.slice().reverse().find(i => i < n && !verified(project, i));
}

function title(project: Snapshot, n: number) {
  for (const index of [n, 0]) {
    const text = project.prompts.find(p => p.milestone === index)?.content;
    const match = text?.match(new RegExp("^[#* \\t]*Milestone[ \\t]+#?0?" + n +
      "(?: of 10)?[ \\t]*[—–:-][ \\t]*(.+)$", "im"));
    if (match) return match[1].replace(/\*+/g, "").trim();
  }
  return "Milestone " + n;
}

type Props = {
  project: Snapshot;
  selected: number;
  select: (n: number) => void;
  open: () => void;
  action: string;
};

export function MilestoneCarousel3D({ project, selected, select, open, action }: Props) {
  const count = steps.filter(n => verified(project, n)).length;
  const blocker = blockedBy(project, selected);
  const start = useRef<{ id: number; x: number } | null>(null);
  const [drag, setDrag] = useState(0);
  function move(delta: number) {
    select(Math.max(1, Math.min(10, selected + delta)));
  }
  function reset() {
    start.current = null;
    setDrag(0);
  }

  return (
    <section className={styles.roadmap} aria-label="Development roadmap" aria-roledescription="carousel"
      tabIndex={0} onKeyDown={e => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      }}>
      <header>
        <h2>Development roadmap</h2>
        <span aria-live="polite" data-progress={count > 0}>{count} / 10 verified</span>
      </header>
      <div className={styles.track} role="progressbar" aria-label="Verified milestones"
        aria-valuenow={count} aria-valuemin={0} aria-valuemax={10}>
        <div style={{ width: count * 10 + "%" }} />
      </div>
      <div className={styles.row}>
        <button type="button" aria-label="Previous milestone" disabled={selected === 1} onClick={() => move(-1)}>‹</button>
        <div className={styles.deck}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = { id: e.pointerId, x: e.clientX };
          }}
          onPointerMove={e => {
            if (start.current?.id === e.pointerId)
              setDrag(Math.max(-68, Math.min(68, (e.clientX - start.current.x) * 0.55)));
          }}
          onPointerUp={e => {
            if (start.current?.id !== e.pointerId) return;
            const dx = e.clientX - start.current.x;
            reset();
            if (Math.abs(dx) >= 36) move(dx < 0 ? 1 : -1);
          }}
          onLostPointerCapture={reset} onPointerCancel={reset}>
          {steps.map(n => {
            const offset = n - selected;
            const locked = blockedBy(project, n);
            const status = locked ? "Locked" : verified(project, n) ? "Verified" : "In progress";
            const side = Math.sign(offset);
            return (
              <article key={n} aria-hidden={offset !== 0} data-status={status}
                className={"surface-midnight " + styles.card}
                style={{
                  zIndex: 10 - Math.abs(offset),
                  opacity: offset === 0 ? 1 : Math.abs(offset) === 1 ? 0.62 : 0,
                  transition: drag ? "none" : undefined,
                  transform: "translateX(calc(" + side * (Math.abs(offset) > 1 ? 100 : 68) + "% + " + drag +
                    "px)) rotateY(" + side * -20 + "deg) scale(" + (offset ? 0.84 : 1) + ")",
                }}>
                <div className={styles.badge}>
                  {locked ? <svg width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <rect x="1" y="7" width="12" height="8" rx="2"/><path d="M4 7V4a3 3 0 0 1 6 0v3"/>
                  </svg> : status === "Verified" ? "✓ " : "● "}
                  {status}
                </div>
                <strong>{String(n).padStart(2, "0")}</strong>
                <h3>{title(project, n)}</h3>
                <small>Milestone {n} of 10</small>
              </article>
            );
          })}
        </div>
        <button type="button" aria-label="Next milestone" disabled={selected === 10} onClick={() => move(1)}>›</button>
      </div>
      <div className={styles.controls}>
        <p role="status">{blocker ? "Verify Milestone " + blocker + " to unlock" :
          "Milestone " + selected + (verified(project, selected) ? " · Verified" : " · In progress")}</p>
        <button type="button" disabled={!!blocker} onClick={() => { if (!blocker) open(); }}>
          {blocker ? "Locked" : action}
        </button>
        {selected !== (project.current_milestone || 1) &&
          <button type="button" onClick={() => select(project.current_milestone || 1)}>Return to workspace</button>}
      </div>
    </section>
  );
}
