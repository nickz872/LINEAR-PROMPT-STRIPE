import { begin, conflict } from "@/lib/resume-server";
import { apiSuccess } from "@/lib/api-response";
import { createClient } from "@/lib/supabase/server";
import { AnthropicError } from "@/lib/anthropic";
import { extractTasks, nextPrompt } from "@/lib/prompts/feedback";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fail = (status: number, message: string) =>
  Response.json({ ok: false, error: { code: "FEEDBACK_" + status, message } }, { status });

export async function feedback(request: Request, action: "extract" | "advance") {
  let lease: Awaited<ReturnType<typeof begin>> = null;
  try {
    const db = await createClient();
    const { data: { user }, error: authError } = await db.auth.getUser();
    if (!user || authError) return Response.json({ error: "unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => null);
    const { projectId, milestone, answer, revision, confirmed } = body ?? {};
    if (typeof projectId !== "string" || !uuid.test(projectId) ||
        !Number.isInteger(milestone) || milestone < 1 || milestone > 9) {
      return fail(400, "Select a valid project and a milestone from 1 through 9.");
    }
    if (action === "extract" && (typeof answer !== "string" || !answer.trim() ||
        answer.includes("\0") || Array.from(answer).length > 30000)) {
      return fail(400, "Paste a Codex response of 1 to 30,000 characters.");
    }
    if (action === "advance" && (confirmed !== true || typeof revision !== "string" || !uuid.test(revision))) {
      return fail(400, "Confirm the current checklist first.");
    }

    const { data: project, error: projectError } = await db.from("projects")
      .select("id,blueprint").eq("user_id", user.id).eq("id", projectId).maybeSingle();
    if (projectError) throw projectError;
    if (!project) return fail(404, "Project unavailable.");
    const scope = { project_id: project.id, user_id: user.id };
    const key = { ...scope, milestone };
    const { data: previous, error: promptError } = await db.from("prompts")
      .select("content,architecture_summary").match(key).maybeSingle();
    if (promptError) throw promptError;
    if (!previous) return fail(400, "Generate the active milestone first.");

    const stale = () => fail(409, "This checkpoint changed. Return to your pasted response and extract again.");
    if (action === "extract") {
      lease = await begin(db, user.id, project.id, action, milestone, body.stateVersion, answer);
      if (!lease) return conflict();
      const tasks = await extractTasks(answer);
      await lease.finish({ answer, items: tasks, previous: previous.content });
      const { data: saved } = await db.from("codex_responses").select("revision").match(key).single();
      return saved ? apiSuccess({ tasks, revision: saved.revision }) : stale();
    }

    const [response, checklist, seed] = await Promise.all([
      db.from("codex_responses").select("content").match({ ...key, revision }).maybeSingle(),
      db.from("tasks").select("items,completed").match(key).maybeSingle(),
      db.from("prompts").select("content").match({ ...scope, milestone: 0 }).maybeSingle(),
    ]);
    if (response.error || checklist.error || seed.error) throw new Error();
    if (!seed.data) return fail(400, "Generate the Seed Contract first.");
    if (!response.data || !checklist.data) return stale();
    if (checklist.data.completed) {
      const saved = await db.from("prompts").select("content").match({ ...scope, milestone: milestone + 1 }).maybeSingle();
      if (saved.error || !saved.data) throw new Error();
      return apiSuccess({ projectId, milestone: milestone + 1, content: saved.data.content });
    }
    lease = await begin(db, user.id, project.id, action, milestone, body.stateVersion);
    if (!lease) return conflict();
    const { manual = [], notes } = lease.work;
    const { content, summary } = await nextPrompt({
      step: milestone, blueprint: project.blueprint, seed: seed.data.content,
      previous: previous.content, summary: previous.architecture_summary ?? "",
      answer: response.data.content, tasks: [...checklist.data.items, ...manual.map(item => item.text)], notes,
    });
    await lease.finish({ revision, previous: previous.content, content, summary });
    return apiSuccess({ projectId, milestone: milestone + 1, content });
  } catch (error) {
    await lease?.fail();
    if (error instanceof AnthropicError) return fail(502, "Claude couldn’t finish the request. Your response is still here. Try again.");
    return fail(500, "Couldn’t load or save this checkpoint. Please try again.");
  }
}
