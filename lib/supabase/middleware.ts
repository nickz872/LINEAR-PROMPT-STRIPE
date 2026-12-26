import { isAuthConfigured } from "@/lib/supabase/config";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { pathname } = request.nextUrl;

  if (!isAuthConfigured()) {
    if (pathname === "/") {
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (pathname === "/auth/callback") {
      return new NextResponse(null, {
        status: 303,
        headers: { Location: "/", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
      });
    }
    return NextResponse.json(
      { ok: false, error: { code: "AUTH_UNAVAILABLE", message: "Sign-in is temporarily unavailable." } },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (pathname === "/auth/callback") {
    return response;
  }

  const refreshHeaders = new Headers();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }

          const updatedResponse = NextResponse.next({ request });
          for (const cookie of response.cookies.getAll()) {
            updatedResponse.cookies.set(cookie);
          }
          for (const { name, value, options } of cookiesToSet) {
            updatedResponse.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            refreshHeaders.set(name, value);
          }
          refreshHeaders.forEach((value, name) => updatedResponse.headers.set(name, value));
          response = updatedResponse;
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();

  // API handlers enforce authentication with their own JSON responses.
  if (data?.claims?.sub || pathname === "/" || pathname.startsWith("/api/")) {
    return response;
  }

  const redirect = NextResponse.redirect(new URL("/", request.url));
  redirect.headers.set("Cache-Control", "private, no-store");
  refreshHeaders.forEach((value, name) => redirect.headers.set(name, value));
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}
