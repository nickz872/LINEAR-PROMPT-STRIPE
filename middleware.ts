import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/|api/health(?:/|$)|.*\\.(?:avif|css|gif|ico|jpe?g|js|png|svg|webp|woff2?|txt|xml|webmanifest)$).*)",
  ],
};
