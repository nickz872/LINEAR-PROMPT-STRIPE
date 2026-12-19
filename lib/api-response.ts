import { NextResponse } from "next/server";

type ApiErrorStatus = 400 | 401 | 403 | 404 | 429 | 500 | 502;

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

const messages = {
  missingSeed: "Generate the Seed Contract first.",
  milestone: "Only milestone 1 is supported.",
  generation: "Could not generate Milestone #1. Please try again later.",
  title: "Enter a project title of 1 to 120 characters.",
  blueprint: "Enter a blueprint of 1 to 20,000 characters.",
  uuid: "Enter a valid project ID.",
  400: "Check your request and try again.",
  401: "Please sign in to continue.",
  403: "You do not have permission to do that.",
  404: "The requested item was not found.",
  429: "Please wait before trying again.",
  500: "Something went wrong. Please try again.",
  502: "The service is temporarily unavailable.",
} as const;

export function apiError(
  status: ApiErrorStatus,
  code: string,
  message: (typeof messages)[keyof typeof messages] = messages[status],
) {
  const safeCode = /^[A-Z][A-Z0-9_]{0,63}$/.test(code) ? code : "REQUEST_FAILED";
  const safeMessage = Object.values(messages).includes(message) ? message : messages[status];
  return NextResponse.json(
    { ok: false, error: { code: safeCode, message: safeMessage } },
    { status },
  );
}
