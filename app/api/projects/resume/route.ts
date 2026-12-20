import { apiError, apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";
import { label, type Snapshot } from "@/lib/resume";

export async function GET() {
  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return apiError(401, "UNAUTHORIZED");
    const [profile, projects] = await Promise.all([
      db.from("profiles").select("active_project_id").eq("id", user.id).maybeSingle(),
      db.from("projects").select("id,title,current_milestone,current_screen,updated_at,generation_status,state_version,tasks_state,prompts!m3_prompt_owner(milestone),tasks(milestone,completed)")
        .eq("user_id", user.id).order("created_at", { ascending: false }),
    ]);
    if (profile.error || projects.error) return apiError(500, "LIST_FAILED");
    const tabs = projects.data.map(row => {
      const p = row as unknown as Snapshot;
      const latest = Math.max(0, ...p.prompts.map(x => x.milestone));
      if (!p.state_version && !p.current_milestone && latest) {
        p.current_milestone = latest;
        p.current_screen = p.tasks.some(t => t.milestone === latest && !t.completed) ? "tasks" : "milestone";
      }
      p.tasks_state ??= {};
      const { id, title, updated_at, current_milestone, current_screen, generation_status } = p;
      return { id, title, updated_at, current_milestone, current_screen, generation_status, status: label(p) };
    });
    const active = profile.data?.active_project_id;
    return apiSuccess({ tabs, active: tabs.some(t => t.id === active) ? active : null });
  } catch {
    return apiError(500, "LIST_FAILED");
  }
}
