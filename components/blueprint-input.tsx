"use client";

import { useState, type FormEvent } from "react";
import type { Project } from "./project-tabs";

export function BlueprintInput({ onCreate }: { onCreate: (project: Project) => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const count = Array.from(text).length;
  const limit = "Your blueprint exceeds 20,000 characters.";
  const field = "mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3 text-base font-normal focus:outline-blue-600";

  function read(file: File) {
    setError("");
    if (!/\.(txt|md)$/i.test(file.name)) return setError("Choose a .txt or .md file.");
    if (file.size > 80003) return setError(limit);
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result);
      if (Array.from(value).length > 20000) setError(limit);
      else if (!value.trim() || value.includes("\0")) setError("Choose a nonempty text file.");
      else setText(value);
    };
    reader.onerror = () => setError("Couldn’t read that file. Try pasting its text.");
    reader.onloadend = () => setBusy(null);
    setBusy("read");
    reader.readAsText(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!title.trim() || Array.from(title).length > 120) return setError("Enter a title of 1 to 120 characters.");
    if (!text.trim()) return setError("Enter your master blueprint.");
    if (count > 20000) return setError(limit);
    setBusy("save");
    setError("");
    try {
      const response = await fetch("/api/projects", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, blueprint: text }),
      });
      const result = await response.json();
      if (response.ok && result.ok) onCreate(result.data);
      else setError(result.error?.message || "Couldn’t save this project.");
    } catch {
      setError("Connection interrupted. Check your project list before retrying.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <form onSubmit={submit} className="mt-7">
      <fieldset disabled={!!busy} className="min-w-0 space-y-5">
        <label className="block text-sm font-semibold">Project Title
          <input className={field} value={title} placeholder="Name your project"
            onChange={e => { setTitle(e.target.value); setError(""); }} />
        </label>
        <label className="block text-sm font-semibold">Master Blueprint
          <textarea rows={8} className={field} value={text} placeholder="Paste your blueprint here…"
            onChange={e => { setText(e.target.value); setError(""); }} />
        </label>
        <div className="flex flex-wrap-reverse items-center justify-between gap-3 text-sm">
          <label className="relative cursor-pointer rounded-xl bg-blue-50 px-4 py-3 font-semibold text-blue-800 focus-within:ring-2">
            Import .txt or .md
            <input type="file" accept=".txt,.md" className="absolute inset-0 w-full cursor-pointer opacity-0"
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) read(file);
              }} />
          </label>
          <span className={count > 20000 ? "text-red-700" : "text-slate-600"}>
            {count.toLocaleString("en-US")} / 20,000
          </span>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button className="min-h-12 w-full rounded-xl bg-blue-700 font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
          {busy === "read" ? "Reading…" : busy ? "Saving…" : "Create Prompts"}
        </button>
      </fieldset>
    </form>
  );
}
