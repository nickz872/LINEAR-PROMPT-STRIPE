import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const knownCodes = new Set([
  "bad_code_verifier", "bad_json", "bad_jwt", "flow_state_expired",
  "flow_state_not_found", "invalid_credentials", "invalid_grant",
  "otp_expired", "over_request_rate_limit", "pkce_verifier_not_found",
  "request_timeout", "session_not_found", "unexpected_failure",
  "user_banned", "user_not_found", "validation_failed",
]);

function recordCallback(
  outcome: "missing_code" | "exchange_error" | "exception" | "success",
  error?: unknown,
) {
  const details = error && typeof error === "object" ? error : null;
  const code = details && "code" in details ? details.code : null;
  const status = details && "status" in details ? details.status : null;
  const entry = JSON.stringify({
    event: "auth_callback",
    outcome,
    hasCode: outcome !== "missing_code",
    errorCode: typeof code === "string" ? (knownCodes.has(code) ? code : "other") : null,
    status: typeof status === "number" && Number.isInteger(status) &&
      status >= 400 && status <= 599 ? status : null,
  });
  if (outcome === "success") console.info(entry);
  else console.warn(entry);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  let location = "/?error=auth_callback";

  if (!code) {
    recordCallback("missing_code");
  } else {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        recordCallback("exchange_error", error);
      } else {
        recordCallback("success");
        location = "/";
      }
    } catch (error) {
      recordCallback("exception", error);
    }
  }

  // Keep the browser on the exact origin that holds its session cookies.
  return new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
}
