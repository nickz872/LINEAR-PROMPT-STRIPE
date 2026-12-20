import { apiError, apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";
import { snapshot, write, conflict, failure } from "@/lib/resume-server";
import { label, type Work } from "@/lib/resume";

type Context = { params: Promise<{ id: string }> };
const invalid = () => apiError(400, "INVALID_STATE");
const validText = (s: unknown, n: number) => typeof s === "string" && !s.includes("\0") && Array.from(s).length <= n;

async function state(request: Request, context: Context) {
  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return apiError(401, "UNAUTHORIZED");
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return invalid();
    const p = await snapshot(db,user.id,id);
    if (!p) return apiError(404,"PROJECT_NOT_FOUND");
    if (request.method === "GET") return apiSuccess(p);
    const b = await request.json().catch(() => null);
    if (!b) return invalid();
    if (b.select === true || b.select === false) {
      const { error } = await db.from("profiles").upsert({
        id: user.id, active_project_id: b.select ? p.id : null,
      }, { onConflict: "id" });
      if (error) throw error;
      return apiSuccess(p);
    }
    if (p.state_version !== b.version || p.generation_status === "generating") return conflict();
    // A disconnected browser may never have reached the generation route.
    // Only mark this attempt failed if no server lease or result superseded it.
    if (b.interrupted) {
      const valid = p.current_screen === "seed" ? ["seed","first"]
        : p.current_screen === "paste" ? ["extract"] : p.current_screen === "tasks" ? ["advance"] : [];
      if (!valid.includes(b.interrupted)) return invalid();
      const saved = await write(db, user.id, p, {
        generation_status: "failed", generation_action: b.interrupted, last_error: failure,
      });
      return saved ? apiSuccess(saved) : conflict();
    }
    const { step, screen } = b;
    const latest = p.prompts.at(-1)?.milestone ?? 0;
    const list = p.tasks.find(t => t.milestone === step);
    if (!Number.isInteger(step) || step < 0 || step > 10 ||
        (step !== 0 && !p.prompts.some(row => row.milestone === step)) ||
        !(step === 0 ? screen === "seed" :
          screen === "milestone" || (screen === "complete" && step === 10) ||
          (screen === "tasks" && !!list) || (screen === "paste" && step === latest && step < 10))) {
      return invalid();
    }
    if (b.work !== undefined) {
      if (!b.work || typeof b.work !== "object" || Array.isArray(b.work)) return invalid();
      const old = p.tasks_state[step] ?? {};
      if (step !== latest || !step || list?.completed || old.verifiedAt) return conflict();
      const { draft, checked = [], manual = [], notes = "", verify } = b.work ?? {};
      if (draft !== undefined && !validText(draft,30000) || !validText(notes,2000) ||
          !Array.isArray(checked) || checked.some(i => !Number.isInteger(i) || i < 0 || i >= (list?.items.length ?? 0)) ||
          !Array.isArray(manual) || manual.length > 100 ||
          manual.some(t => !validText(t?.text,500) || !t.text.trim() || typeof t.done !== "boolean")) return invalid();
      const work: Work = { draft, checked: [...new Set<number>(checked)], manual, notes };
      if (verify === true) {
        if (!list || draft !== undefined || old.draft !== undefined || screen !== "tasks" || work.checked?.length !== list.items.length ||
            manual.some(t => !t.done)) return invalid();
        work.verifiedAt = new Date().toISOString();
      }
      p.tasks_state[step] = work;
    }
    const patch = { current_milestone: step, current_screen: screen, tasks_state: p.tasks_state };
    const saved = await write(db,user.id,p,patch);
    if (!saved) return conflict();
    Object.assign(p,patch,saved);
    return apiSuccess({ ...saved, status: label(p), verifiedAt: p.tasks_state[step]?.verifiedAt });
  } catch {
    return apiError(500, "STATE_FAILED");
  }
}

export { state as GET, state as PATCH };
