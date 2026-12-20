import { useEffect, useRef, useState, type RefObject } from "react";
import type { Action, Screen, Snapshot, Tab, Work } from "@/lib/resume";

export type Workspace = {
  project: Snapshot;
  flush: RefObject<() => Promise<boolean>>;
  lock: (busy: boolean) => void;
  onLoad: (data: Snapshot) => void;
  onSave: (data: Partial<Tab>) => void;
};

export function useResume({ project, flush, lock, onLoad, onSave }: Workspace) {
  const [state, setState] = useState(project);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState("Saved");
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const current = useRef(project);
  const version = useRef(project.state_version);
  const queue = useRef(Promise.resolve(true));
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const savingId = useRef(0);
  const running = useRef(false);
  const path = "/api/projects/" + project.id + "/state";
  const step = state.current_milestone;
  const work = state.tasks_state[step] ?? {};
  const checkpoint = state.tasks.find(t => t.milestone === step);
  const answer = work.draft ?? state.codex_responses.find(r => r.milestone === step)?.content ?? "";

  function display(p: Snapshot) {
    current.current = p;
    setState(p);
  }

  async function reload() {
    const response = await fetch(path, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error();
    version.current = result.data.state_version;
    display(result.data);
    onLoad(result.data);
    setSaving("Saved");
  }

  // Serialize writes and reject stale versions rather than overwriting another tab.
  function save(verify = false) {
    window.clearTimeout(timer.current);
    if (!dirty.current && !verify) return queue.current;
    dirty.current = false;
    const id = ++savingId.current;
    const p = current.current;
    const n = p.current_milestone;
    const changes = { ...p.tasks_state[n], verify };
    setSaving("Saving…");
    queue.current = queue.current.then(async () => {
      try {
        const response = await fetch(path, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: version.current, step: n, screen: p.current_screen, work: changes }),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) {
          if (response.status === 409) setMessage("Another session changed this project. Copy unsaved text before reloading.");
          throw new Error();
        }
        version.current = result.data.state_version;
        if (result.data.verifiedAt) display({ ...current.current, status: result.data.status, tasks_state: {
          ...current.current.tasks_state, [n]: { ...changes, verifiedAt: result.data.verifiedAt },
        } });
        onSave({ updated_at: result.data.updated_at, status: result.data.status });
        if (id === savingId.current && !dirty.current) setSaving("Saved");
        return true;
      } catch {
        if (id === savingId.current) {
          dirty.current = true;
          setSaving("Unsaved — retry save");
        }
        return false;
      }
    });
    return queue.current;
  }

  function edit(part: Partial<Work>, immediate = false) {
    const p = current.current;
    display({ ...p, tasks_state: { ...p.tasks_state, [step]: { ...p.tasks_state[step], ...part } } });
    dirty.current = true;
    setSaving("Saving…");
    window.clearTimeout(timer.current);
    if (immediate) void save();
    else timer.current = window.setTimeout(() => void save(), 350);
  }

  useEffect(() => {
    flush.current = save;
    const hide = () => { if (document.hidden) void save(); };
    function warn(e: BeforeUnloadEvent) {
      if (dirty.current || saving === "Saving…") { e.preventDefault(); e.returnValue = true; }
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", warn);
    };
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (state.generation_status !== "generating" || busy) return;
    const poll = window.setTimeout(() => {
      void reload().catch(() => setMessage("Connection interrupted. Reload this project."));
    }, 2500);
    return () => window.clearTimeout(poll);
  }, [state, busy]);

  async function perform(action?: Action, screen?: Screen, n = step, verify = false) {
    if (running.current || state.generation_status === "generating") return;
    running.current = true;
    setMoving(true);
    lock(true);
    setMessage("");
    setBusy(action ?? null);
    try {
      if (!(await save(verify))) return;
      if (screen) {
        const response = await fetch(path, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: version.current, step: n, screen }),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error();
        version.current = result.data.state_version;
        display({ ...current.current, ...result.data, current_screen: screen, current_milestone: n });
        onSave({ current_milestone: n, current_screen: screen, status: result.data.status, updated_at: result.data.updated_at });
      }
      if (!action) return;
      const routes = { seed: "/api/seed", first: "/api/milestone", extract: "/api/tasks/extract", advance: "/api/milestone/next" };
      const response = await fetch(routes[action], {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, stateVersion: version.current,
          milestone: action === "first" ? 1 : step,
          ...(action === "extract" ? { answer } : {}),
          ...(action === "advance" ? { confirmed: true, revision: state.codex_responses.find(r => r.milestone === step)?.revision } : {}),
        }),
      }).catch(() => null);
      const attemptVersion = version.current;
      await reload();
      if ((!response || response.status >= 500) && version.current === attemptVersion) {
        // The server rejects this write if generation already started or finished.
        await fetch(path, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: version.current, interrupted: action }),
        });
        await reload();
      }
      if (response && !response.ok && current.current.generation_status !== "failed")
        setMessage(response.status === 401 ? "Please sign in again." : "Couldn’t complete the request. Check the current step.");
    } catch {
      try {
        await reload();
        if (current.current.generation_status !== "failed")
          setMessage("Connection interrupted. Check the saved step before continuing.");
      } catch { setMessage("Connection interrupted. Reconnect and reload before retrying."); }
    } finally {
      setBusy(null);
      lock(false);
      running.current = false;
      setMoving(false);
    }
  }

  return { moving, state, step, work, checkpoint, answer, edit, save, perform, message, saving,
    busy: busy ?? (state.generation_status === "generating" ? state.generation_action : null) };
}
