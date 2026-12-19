import { feedback } from "@/lib/feedback";

export const maxDuration = 60;

export function POST(request: Request) {
  return feedback(request, "advance");
}
