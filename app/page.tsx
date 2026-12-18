"use client";

import { useEffect, useState } from "react";

const healthBadges = {
  checking: {
    label: "Checking API…",
    surface: "bg-slate-100 text-slate-700",
    dot: "bg-slate-500",
  },
  up: {
    label: "API is up",
    surface: "bg-emerald-100 text-emerald-900",
    dot: "bg-emerald-600",
  },
  unavailable: {
    label: "API unavailable",
    surface: "bg-red-100 text-red-900",
    dot: "bg-red-600",
  },
};

export default function HomePage() {
  const [status, setStatus] = useState<keyof typeof healthBadges>("checking");

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
      setStatus("unavailable");
    }, 5000);

    async function checkHealth() {
      try {
        const response = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = response.ok ? await response.json() : null;

        if (!controller.signal.aborted) {
          setStatus(body?.ok === true && body.data?.status === "up" ? "up" : "unavailable");
        }
      } catch {
        if (!controller.signal.aborted) {
          setStatus("unavailable");
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    }

    void checkHealth();

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, []);

  const badge = healthBadges[status];

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-xl overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-blue-950/25">
        <div className="px-8 py-12 sm:px-14 sm:py-16">
          <h1 className="max-w-[12ch] text-4xl leading-[1.04] font-semibold tracking-[-0.055em] sm:text-6xl">
            Lineator Prompt Machine
          </h1>
        </div>
        <div className="border-t border-slate-200 px-8 py-5 sm:px-14">
          <span
            role="status"
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${badge.surface}`}
          >
            <span aria-hidden="true" className={`size-2 rounded-full ${badge.dot}`} />
            {badge.label}
          </span>
        </div>
      </div>
    </main>
  );
}
