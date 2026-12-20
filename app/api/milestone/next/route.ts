import { feedback } from "@/lib/feedback";

export const maxDuration = 105;

export function POST(request: Request) {
  return feedback(request, "advance");
}
