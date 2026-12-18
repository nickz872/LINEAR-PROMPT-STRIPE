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

export function HealthBadge() {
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
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${badge.surface}`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${badge.dot}`} />
      {badge.label}
    </span>
  );
}
