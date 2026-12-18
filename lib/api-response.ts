import { NextResponse } from "next/server";

type ApiErrorStatus = 400 | 401 | 403 | 404 | 429 | 500 | 502;

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

// Pass a fixed, user-facing message. Log caught errors separately on the server.
export function apiError(status: ApiErrorStatus, code: string, message: string) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}
