import { apiError, apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const db = await createClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError || !user) return apiError(401, "UNAUTHORIZED");
    const { data, error } = await db.from("projects")
      .select("id,title,current_milestone,current_screen,created_at,updated_at")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    return error ? apiError(500, "LIST_FAILED") : apiSuccess(data);
  } catch {
    return apiError(500, "LIST_FAILED");
  }
}

export async function POST(request: Request) {
  try {
    const db = await createClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError || !user) return apiError(401, "UNAUTHORIZED");
    const body = await request.json().catch(() => null);
    const { title, blueprint } = body ?? {};
    if (typeof title !== "string" || !title.trim() || title.includes("\0") || Array.from(title).length > 120)
      return apiError(400, "INVALID_TITLE", "Enter a project title of 1 to 120 characters.");
    if (typeof blueprint !== "string" || !blueprint.trim() || blueprint.includes("\0") || Array.from(blueprint).length > 20000)
      return apiError(400, "INVALID_BLUEPRINT", "Enter a blueprint of 1 to 20,000 characters.");
    const { data, error } = await db.from("projects").insert({
      title: title.trim(), blueprint, user_id: user.id, current_milestone: 0, current_screen: "seed",
    }).select("id,title,blueprint,current_milestone,current_screen,created_at,updated_at").single();
    return error ? apiError(500, "CREATE_FAILED") : apiSuccess(data, 201);
  } catch {
    return apiError(500, "CREATE_FAILED");
  }
}
