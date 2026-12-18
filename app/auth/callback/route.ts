import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const redirectUrl = new URL("/", request.url);
  const headers = { "Cache-Control": "private, no-store" };

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(redirectUrl, { headers });
    } catch {
      console.error("Could not finish the Supabase session exchange.");
    }
  }

  redirectUrl.searchParams.set("error", "auth_callback");
  return NextResponse.redirect(redirectUrl, { headers });
}
