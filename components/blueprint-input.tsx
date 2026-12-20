"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Project } from "./project-tabs";
import styles from "./blueprint-input.module.css";

const limit = 20_000;
const tooLong = "Master Blueprint exceeds 20,000 characters.";
const length = (s: string) => Array.from(s).length;

type Props = {
  onCreate: (project: Project) => Promise<void>;
  onBack: () => void;
};

export function BlueprintInput({ onCreate, onBack }: Props) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const [saved, setSaved] = useState<Project | null>(null);
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const running = useRef(false);
  const count = length(text);
  const over = count > limit;
  const invalidTitle = length(title.trim()) > 120 || title.includes("\0");
  const invalid = !title.trim() || invalidTitle || !text.trim() || text.includes("\0") || over || !!fileError;

  async function read(file: File) {
    if (running.current || saved) return;
    setError("");
    setFileError("");
    if (!/\.(txt|md)$/i.test(file.name)) return setFileError("Choose a TXT or Markdown (.md) file.");
    if (file.size > 80003) return setFileError(tooLong);
    running.current = true;
    setBusy("read");
    try {
      const value = (await file.text()).replace(/\r\n?/g, "\n");
      if (length(value) > limit) return setFileError(tooLong);
      if (!value.trim() || value.includes("\0")) return setFileError("Choose a nonempty text file.");
      if (text && !window.confirm("Replace the current Master Blueprint with the imported file?")) return;
      setText(value);
    } catch {
      setFileError("Couldn’t read this file. Try another file or paste its text.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current || invalid) return;
    running.current = true;
    setBusy("save");
    setError("");
    let created = saved;
    try {
      if (!created) {
        const response = await fetch("/api/projects", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: title.trim(), blueprint: text }),
        });
        const result = await response.json();
        if (!response.ok || !result.ok || !result.data?.id) {
          setError(result.error?.message || "Couldn’t create this project. Please try again.");
          return;
        }
        created = result.data as Project;
        setSaved(created);
      }
      await onCreate(created);
    } catch {
      setError(created ? "Project saved. Retry opening its Seed Contract."
        : "Connection interrupted. Check My projects before retrying.");
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  return (
    <form className={styles.editor + " surface-porcelain"} onSubmit={submit} aria-busy={!!busy}>
      <button type="button" className={styles.back} onClick={onBack} disabled={!!busy}>‹ My projects</button>
      <fieldset disabled={!!busy || !!saved}>
        <label htmlFor="project-title">Project title</label>
        <input id="project-title" required value={title} placeholder="Name your project"
          aria-invalid={invalidTitle} onChange={e => { setTitle(e.target.value); setError(""); }} />
        {invalidTitle && <p role="alert">Enter a valid title of up to 120 characters.</p>}
        <label htmlFor="master-blueprint">Master Blueprint</label>
        <textarea id="master-blueprint" required rows={10} value={text}
          aria-describedby="blueprint-count" aria-invalid={over || text.includes("\0")}
          placeholder="Describe what you’re building, who it’s for, and how it should work."
          onChange={e => { setText(e.target.value); setFileError(""); setError(""); }} />
        <div className={styles.tools}>
          <label className={styles.importFile}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4" />
            </svg>
            {busy === "read" ? "Reading…" : "Import .txt or .md"}
            <input type="file" accept=".txt,.md" onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void read(file);
            }} />
          </label>
          <output id="blueprint-count" data-level={over ? "error" : count >= 18000 ? "warn" : "normal"}>
            {count.toLocaleString("en-US")} / 20,000
          </output>
        </div>
        {over && <p role="alert">Remove {(count - limit).toLocaleString("en-US")} excess characters.</p>}
        {text.includes("\0") && <p role="alert">Remove invalid characters from your blueprint.</p>}
        {fileError && <p role="alert">{fileError} {text && <button type="button"
          className={styles.back} onClick={() => setFileError("")}>Keep current blueprint</button>}</p>}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <button className={styles.create + " btn-gloss-primary"} type="submit" disabled={!!busy || invalid}>
        {busy === "save" ? saved ? "Opening Seed Contract…" : "Creating project…" :
          saved ? "Open Seed Contract" : "Create project"}
      </button>
    </form>
  );
}
