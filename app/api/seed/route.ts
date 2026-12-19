import { apiError, apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";
import { AnthropicError, generateText } from "@/lib/anthropic";
import { assembleSeed, seedSystemPrompt, wrapBlueprint } from "@/lib/prompts/seed";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const db = await createClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (authError || !user) return apiError(401, "UNAUTHORIZED");
    const body = await request.json().catch(() => null);
    const projectId = body?.projectId;
    if (typeof projectId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(projectId)) {
      return apiError(400, "INVALID_ID", "Enter a valid project ID.");
    }
    const { data: project, error } = await db.from("projects").select("id,blueprint")
      .eq("user_id", user.id).eq("id", projectId).maybeSingle();
    if (error) return apiError(500, "PROJECT_READ_FAILED");
    if (!project) return apiError(404, "PROJECT_NOT_FOUND");
    if (!project.blueprint?.trim() || Array.from(project.blueprint).length > 20000) {
      return apiError(400, "INVALID_BLUEPRINT", "Enter a blueprint of 1 to 20,000 characters.");
    }

    const draft = await generateText(seedSystemPrompt, wrapBlueprint(project.blueprint));
    const content = assembleSeed(draft);
    if (!content) {
      console.warn("Seed draft failed roadmap validation");
      throw new AnthropicError();
    }
    const { error: saveError } = await db.from("prompts").upsert({
      project_id: project.id, user_id: user.id, milestone: 0, content, architecture_summary: null,
    }, { onConflict: "project_id,milestone" });
    if (saveError) return apiError(500, "SEED_SAVE_FAILED");
    return apiSuccess({ projectId: project.id, milestone: 0, content });
  } catch (error) {
    if (error instanceof AnthropicError) return apiError(502, "SEED_UNAVAILABLE");
    return apiError(500, "SEED_FAILED");
  }
}
