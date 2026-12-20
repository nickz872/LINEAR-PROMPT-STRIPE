"use client";

import { useRef } from "react";
import type { Tab } from "@/lib/resume";
import styles from "./project-carousel.module.css";

type Props = {
  tabs: Tab[];
  active?: string;
  disabled: boolean;
  select: (id: string) => void;
};

export function ProjectCarousel({ tabs, active, disabled, select }: Props) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const count = tabs.length;
  const index = Math.max(0, tabs.findIndex(t => t.id === active));
  const at = (offset: number) => tabs[(index + offset + count) % count];
  const move = (offset: number) => {
    if (!disabled && count > 1) select(at(offset).id);
  };

  return (
    <section aria-label="Projects" aria-roledescription="carousel"
      className={styles.carousel} aria-busy={disabled}
      onKeyDown={e => {
        if (e.target instanceof HTMLSelectElement || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          if (e.cancelable) e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}>
      <div className={styles.stage}
        onTouchStart={e => {
          const t = e.touches[0];
          touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={e => {
          const start = touch.current;
          touch.current = null;
          if (!start) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            if (e.cancelable) e.preventDefault();
            move(dx < 0 ? 1 : -1);
          }
        }}>
        {(count > 1 ? [-1, 0, 1] : [0]).map(offset => {
          const tab = at(offset);
          return (
            <div key={count === 2 && offset < 0 ? "mirror-" + tab.id : tab.id}
              className={styles.card} data-side={offset} aria-hidden={offset !== 0}>
              <button type="button" disabled={disabled || offset !== 0}
                aria-pressed={active === tab.id} title={tab.title}
                onClick={() => select(tab.id)}>
                <span className={styles.badge}>
                  {tab.current_milestone ? "M" + tab.current_milestone : "Seed"} · {tab.status}
                </span>
                <strong>{tab.title}</strong>
                {tab.updated_at && <time dateTime={tab.updated_at}>
                  {new Date(tab.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </time>}
              </button>
            </div>
          );
        })}
        {count > 1 && [-1, 1].map(direction => (
          <button key={direction} type="button" className={styles.arrow}
            aria-label={direction < 0 ? "Previous project" : "Next project"}
            aria-disabled={disabled} onClick={() => move(direction)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d={direction < 0 ? "M15 5L8 12l7 7" : "M9 5l7 7-7 7"}
                stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ))}
      </div>
      <span className="sr-only" aria-live="polite">{active && tabs[index].title}</span>
      {(count > 1 || !active) && (
        <label className={styles.jump}>
          {active ? `Project ${index + 1} of ${count}` : "Open a project"}
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <select aria-label="Choose project" value={active ?? ""} disabled={disabled}
            onChange={e => select(e.target.value)}>
            <option value="" disabled>Open a project</option>
            {tabs.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
