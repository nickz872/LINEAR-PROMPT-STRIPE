import { apiError, apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";
import { AnthropicError, generateText } from "@/lib/anthropic";
import { assembleMilestone, milestoneInput, milestoneSystemPrompt } from "@/lib/prompts/milestone";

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
    if (body.milestone !== 1) {
      return apiError(400, "INVALID_MILESTONE", "Only milestone 1 is supported.");
    }

    const { data: project, error: projectError } = await db.from("projects")
      .select("id,blueprint").eq("user_id", user.id).eq("id", projectId).maybeSingle();
    if (projectError) return apiError(500, "PROJECT_READ_FAILED");
    if (!project) return apiError(404, "PROJECT_NOT_FOUND");
    if (!project.blueprint?.trim() || Array.from(project.blueprint).length > 20000) {
      return apiError(400, "INVALID_BLUEPRINT", "Enter a blueprint of 1 to 20,000 characters.");
    }

    const { data: seed, error: seedError } = await db.from("prompts")
      .select("content").eq("user_id", user.id).eq("project_id", project.id)
      .eq("milestone", 0).maybeSingle();
    if (seedError) return apiError(500, "SEED_READ_FAILED");
    if (!seed?.content?.trim()) {
      return apiError(400, "SEED_REQUIRED", "Generate the Seed Contract first.");
    }

    const draft = await generateText(milestoneSystemPrompt, milestoneInput(project.blueprint, seed.content), undefined, "milestone_generation");
    if (!/\bGoal\b[\s\S]+Required Deliverables[\s\S]+Out[- ]of[- ]Bounds[\s\S]+Verification Test[\s\S]+\w/i.test(draft)) {
      console.warn("Milestone 1 draft missing required sections");
      throw new AnthropicError();
    }
    const content = assembleMilestone(draft);
    const { error: saveError } = await db.from("prompts").upsert({
      project_id: project.id,
      user_id: user.id,
      milestone: 1,
      content,
      architecture_summary: "Milestone 1 generated: initial setup and foundation.",
    }, { onConflict: "project_id,milestone" });
    if (saveError) return apiError(500, "MILESTONE_SAVE_FAILED");
    return apiSuccess({ projectId: project.id, milestone: 1, content });
  } catch (error) {
    if (error instanceof AnthropicError) {
      return apiError(502, "MILESTONE_UNAVAILABLE", "Could not generate Milestone #1. Please try again later.");
    }
    return apiError(500, "MILESTONE_FAILED");
  }
}
