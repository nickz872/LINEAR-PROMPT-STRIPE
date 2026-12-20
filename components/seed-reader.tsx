"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";
import styles from "./seed-reader.module.css";

type Props = {
  content: string;
  operation: "seed" | "first" | null;
  hasMilestone: boolean;
  generate: () => void;
  advance: () => void;
};

const heading = /^(Strict Linear Engineering Contract|Project overview|Project objectives|Deliverables|Technical requirements|Development boundaries|10-milestone roadmap|Ten sequential milestones|Verification requirements):?$/i;

function DocumentBody({ content }: { content: string }) {
  return (
    <article className={styles.paper + " select-text"} tabIndex={0} aria-label="Seed Contract text">
      {content.split(/\r?\n/).map((line, i) => {
        const text = line.trim();
        if (!text) return <div key={i} className={styles.space} />;
        if (heading.test(text) || /^#{1,6}\s/.test(text)) {
          return <h5 key={i}>{text.replace(/^#{1,6}\s+/, "")}</h5>;
        }
        if (/^Milestone #?\d+\b/i.test(text)) return <h6 key={i}>{line}</h6>;
        const field = line.match(/^(Dependency:|Deliverable:|Verification:|Out-of-Bounds:|\d+\. [^—]+ —)(.*)$/i);
        return <p key={i} className={/^([-*•]|\d+\.)\s/.test(text) ? styles.item : undefined}>
          {field ? <><strong>{field[1]}</strong>{field[2]}</> : line}
        </p>;
      })}
    </article>
  );
}

export function SeedReader({ content, operation, hasMilestone, generate, advance }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const ready = !!content.trim();

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!expanded) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = previous; };
  }, [expanded]);

  async function copy() {
    const ok = await copyText(content);
    window.clearTimeout(timer.current);
    setFeedback(ok ? "copied" : "failed");
    if (ok) timer.current = window.setTimeout(() => setFeedback(null), 2000);
  }

  function regenerate() {
    const note = hasMilestone ? " Existing milestone prompts will stay unchanged." : "";
    if (window.confirm("Replace this Seed Contract with a newly generated version?" + note)) generate();
  }

  const header = (
    <header className={styles.header}>
      <div><h4>Seed Contract</h4><p>Engineering foundation</p></div>
      {ready && <span className={styles.badge}>Generated</span>}
    </header>
  );

  function controls(full: boolean) {
    return <>
      <div className={styles.tools}>
        <button type="button" onClick={copy} data-copied={feedback === "copied"} aria-live="polite">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            {feedback === "copied" ? <path d="m4 12 5 5L20 6"/> :
              <><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/></>}
          </svg>
          {feedback === "copied" ? "Copied" : "Copy contract"}
        </button>
        <button type="button" onClick={() => {
          if (full) dialog.current?.close();
          else {
            dialog.current?.showModal();
            setExpanded(true);
          }
        }}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d={full ? "M5 5l14 14M5 19 19 5" : "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"}/>
          </svg>
          {full ? "Close" : "Expand"}
        </button>
      </div>
      {feedback === "failed" && <p role="alert">Clipboard unavailable. Select the contract text and copy it manually.</p>}
    </>;
  }

  return (
    <section aria-label="Seed prompt" className={styles.reader + " surface-porcelain"}>
      {header}
      {ready ? <>
        {controls(false)}
        <DocumentBody content={content} />
        <dialog ref={dialog} className={styles.full} aria-label="Full-screen Seed Contract"
          onClose={() => setExpanded(false)}>
          <div className={styles.frame}>
            {header}
            {controls(true)}
            {expanded && <DocumentBody content={content} />}
          </div>
        </dialog>
      </> : <p className={styles.empty}>Generate your engineering contract and ten-milestone roadmap from the saved blueprint.</p>}
      <button type="button" className={styles.primary + " btn-gloss-primary"} disabled={!!operation}
        onClick={ready ? advance : generate}>
        {!ready ? operation === "seed" ? "Generating contract…" : "Generate Seed Contract" :
          operation === "first" ? "Generating Milestone 1…" : hasMilestone ? "View Milestone 1" : "Generate Milestone 1"}
      </button>
      {ready && <button type="button" className={styles.secondary} disabled={!!operation} onClick={regenerate}>
        {operation === "seed" ? "Regenerating…" : "Regenerate"}
      </button>}
    </section>
  );
}
