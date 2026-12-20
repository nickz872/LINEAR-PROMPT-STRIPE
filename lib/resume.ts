export type Screen = "seed" | "milestone" | "paste" | "tasks" | "complete";
export type Action = "seed" | "first" | "extract" | "advance";
export type Work = {
  draft?: string;
  checked?: number[];
  manual?: { text: string; done: boolean }[];
  notes?: string;
  verifiedAt?: string;
};
export type Tab = {
  id: string; title: string; current_milestone: number; current_screen: Screen;
  updated_at: string; generation_status: "idle" | "generating" | "failed" | "succeeded";
  status: string;
};
export type Snapshot = Tab & {
  blueprint: string;
  state_version: number;
  engineering_declaration_version: string;
  generation_action: Action | null;
  last_error: string | null;
  tasks_state: Record<number, Work>;
  prompts: { milestone: number; content: string }[];
  tasks: { milestone: number; items: string[]; completed: boolean }[];
  codex_responses: { milestone: number; content: string; revision: string }[];
};

export function label(p: Snapshot) {
  const n = p.current_milestone;
  if (p.generation_status === "generating") return "Generating";
  if (p.generation_status === "failed") return p.tasks_state[n]?.verifiedAt ? "Verified · Retry" : "Retry";
  if (!n) return "Seed";
  if (p.tasks_state[n]?.verifiedAt) return "Verified";
  if (p.tasks.some(t => t.milestone === n && t.completed)) return "Tasks completed";
  if (p.current_screen === "tasks") return "Review tasks";
  if (p.current_screen === "paste") return "Feedback";
  return p.current_screen === "complete" ? "Copied" : "Generated";
}
