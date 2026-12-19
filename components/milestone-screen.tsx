"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";

type Props = {
  title: string;
  milestone: 1;
  content: string;
  onPrevious: () => void;
};

export function MilestoneScreen({ title, milestone, content, onPrevious }: Props) {
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    return () => window.clearTimeout(timer.current);
  }, []);

  function copy() {
    const pending = copyText(content);
    window.clearTimeout(timer.current);
    setNotice("");
    pending.then(success => {
      setCopied(success);
      if (success) timer.current = window.setTimeout(() => setCopied(false), 2000);
      else setNotice("Select the prompt text and copy it manually.");
    });
  }

  const button = "min-h-12 rounded-xl px-1 text-sm font-semibold sm:text-base focus-visible:outline-2 focus-visible:outline-offset-2";
  return (
    <section className="space-y-4" aria-label="Active milestone prompt">
      <span className="inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">
        Milestone #{milestone} of 10
      </span>
      <h3 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">{title}</h3>
      <pre tabIndex={0} aria-label="Milestone prompt"
        className="max-h-[48dvh] overflow-y-auto rounded-2xl bg-slate-950 p-5 font-mono text-sm leading-6 whitespace-pre-wrap text-slate-100 select-text">
        {content}
      </pre>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={onPrevious} className={button + " border border-blue-200 text-blue-800"}>Previous</button>
        <button type="button" onClick={copy} aria-live="polite" className={button + " bg-blue-700 text-white hover:bg-blue-800"}>
          {copied ? "Copied!" : "Copy"}
        </button>
        <button type="button" className={button + " bg-blue-50 text-blue-900"}
          onClick={() => setNotice("Codex response paste & Tasks to complete checkpoint will be wired in Milestone #6")}>
          Next
        </button>
      </div>
      <p role="status" className="text-sm text-blue-900">{notice}</p>
    </section>
  );
}
