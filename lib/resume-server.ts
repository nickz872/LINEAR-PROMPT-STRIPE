import type { createClient } from "./supabase/server";
import { label, type Snapshot, type Action } from "./resume";

type DB = Awaited<ReturnType<typeof createClient>>;
export const conflict = () => Response.json({ ok: false, error: {
  code: "STATE_CONFLICT", message: "This project changed. Reopen it before continuing.",
} }, { status: 409 });

export const failure = "Generation didn’t finish. Your saved work is safe. Retry when ready.";

export async function snapshot(db: DB, user: string, id: string): Promise<Snapshot | null> {
  const { data, error } = await db.from("projects")
    .select("id,title,blueprint,current_screen,current_milestone,updated_at,state_version,engineering_declaration_version,tasks_state,generation_status,generation_started_at,generation_action,last_error,prompts!m3_prompt_owner(milestone,content),tasks(milestone,items,completed),codex_responses(milestone,content,revision)")
    .eq("id", id).eq("user_id", user).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const p = data as Snapshot & { generation_started_at: string };
  p.tasks_state ??= {};
  p.engineering_declaration_version ??= "legacy-v1";
  p.generation_status ??= "idle";
  p.state_version ??= 0;
  p.prompts.sort((a,b) => a.milestone - b.milestone);
  const latest = p.prompts.at(-1)?.milestone ?? 0;
  if ((!p.state_version && !p.current_milestone && latest) ||
      !p.prompts.some(row => row.milestone === p.current_milestone)) {
    p.current_milestone = latest;
    p.current_screen = latest ? "milestone" : "seed";
    if (p.tasks.some(t => t.milestone === latest && !t.completed)) p.current_screen = "tasks";
  }
  // A terminated function cannot release its lease. Reclaim after the route deadline.
  if (p.generation_status === "generating" &&
      (!p.generation_started_at || Date.now() - Date.parse(p.generation_started_at) > 120000)) {
    const saved = await write(db, user, p, { generation_status: "failed", last_error: failure });
    if (!saved) return snapshot(db, user, id) as Promise<Snapshot | null>;
    Object.assign(p, saved);
  }
  p.status = label(p);
  return p;
}

export async function write(db: DB, user: string, p: Pick<Snapshot, "id" | "state_version">, patch: object) {
  const query = db.from("projects")
    .update({ ...patch, updated_at: new Date().toISOString(), state_version: p.state_version + 1 })
    .eq("id", p.id).eq("user_id", user);
  const { data, error } = await (p.state_version === 0
    ? query.or("state_version.eq.0,state_version.is.null")
    : query.eq("state_version", p.state_version))
    .select("state_version,updated_at,generation_status,last_error").maybeSingle();
  if (error) throw error;
  return data;
}

export async function begin(db: DB, user: string, id: string, action: Action, step: number,
  version?: number, answer?: string) {
  const p = await snapshot(db,user,id);
  if (!p || p.generation_status === "generating" ||
      (version !== undefined && version !== p.state_version)) return null;
  const latest = p.prompts.at(-1)?.milestone ?? 0;
  const work = p.tasks_state[step] ?? {};
  if (action === "first" && (latest > 1 || p.tasks.length || p.tasks_state[1]?.verifiedAt)) return null;
  if (action === "advance" && work.draft !== undefined) return null;
  if (action === "extract" && (work.verifiedAt || p.tasks.some(t => t.milestone === step && t.completed))) return null;
  if ((action === "advance" || action === "extract") && latest !== step) return null;
  const screen = action === "advance" ? "tasks" : action === "extract" ? "paste" : "seed";
  const lease = await write(db,user,p,{
    current_milestone: step, current_screen: screen, generation_action: action,
    generation_status: "generating", generation_started_at: new Date().toISOString(), last_error: null,
    ...(answer !== undefined ? { tasks_state: { ...p.tasks_state, [step]: { ...work, draft: answer } } } : {}),
  });
  if (!lease) return null;
  return {
    work,
    async finish(result: object) {
      const { data, error } = await db.rpc("m7_finish", {
        p_project: id, p_version: lease.state_version, p_result: result,
      });
      if (error || !data) throw new Error("Save failed");
    },
    async fail() {
      await write(db,user,{ id, state_version: lease.state_version },
        { generation_status: "failed", last_error: failure }).catch(() => null);
    },
  };
}
