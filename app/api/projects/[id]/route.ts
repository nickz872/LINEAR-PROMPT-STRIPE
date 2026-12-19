import { apiError, apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const db = await createClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError || !user) return apiError(401, "UNAUTHORIZED");
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
      return apiError(400, "INVALID_ID", "Enter a valid project ID.");
    const { data, error } = await db.from("projects")
      .select("id,title,blueprint,current_milestone,current_screen,created_at,updated_at")
      .eq("user_id", user.id).eq("id", id).maybeSingle();
    if (error) return apiError(500, "FETCH_FAILED");
    if (!data) return apiError(404, "PROJECT_NOT_FOUND");
    if (data.current_milestone !== 0 || data.current_screen !== "seed") return apiSuccess(data);
    const { data: seed, error: seedError } = await db.from("prompts").select("content")
      .eq("project_id", data.id).eq("user_id", user.id).eq("milestone", 0).maybeSingle();
    if (seedError) return apiError(500, "SEED_READ_FAILED");
    return apiSuccess({ ...data, seedContent: seed?.content ?? null });
  } catch {
    return apiError(500, "FETCH_FAILED");
  }
}
