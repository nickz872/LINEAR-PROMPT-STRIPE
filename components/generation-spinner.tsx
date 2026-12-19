"use client";

import { useEffect, useId, useRef } from "react";
import styles from "./generation-spinner.module.css";

export function GenerationSpinner({ label }: { label: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, []);

  return (
    <div ref={ref} className={styles.panel} role="status" aria-live="polite" aria-atomic="true">
      <svg className={styles.icon} viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id={id + "color"} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#12ccff" />
            <stop offset=".45" stopColor="#1265ff" />
            <stop offset=".78" stopColor="#3941ed" />
            <stop offset="1" stopColor="#9264ff" />
          </linearGradient>
          <radialGradient id={id + "glaze"} gradientUnits="userSpaceOnUse" cx="60" cy="60" r="53">
            <stop offset=".52" stopColor="#06195f" stopOpacity=".9" />
            <stop offset=".6" stopColor="#0b176c" stopOpacity=".52" />
            <stop offset=".72" stopColor="#fff" stopOpacity="0" />
            <stop offset=".81" stopColor="#fff" stopOpacity=".3" />
            <stop offset=".91" stopColor="#fff" stopOpacity=".03" />
            <stop offset="1" stopColor="#071d8e" stopOpacity=".68" />
          </radialGradient>
        </defs>
        <g className={styles.rotor} fill="none" strokeLinecap="round">
          <path d="M101 60 A41 41 0 1 1 60 19" stroke={`url(#${id}color)`} strokeWidth="24" />
          <path d="M101 60 A41 41 0 1 1 60 19" stroke={`url(#${id}glaze)`} strokeWidth="24" />
          <path d="M22 36 Q35 15 59 15 M105 60 Q105 71 99 82" stroke="white" strokeOpacity=".74" strokeWidth="3.6" />
          <path d="M17 48 L16 52 M40 100 Q54 107 69 104" stroke="white" strokeOpacity=".46" strokeWidth="2.5" />
          <circle cx="89" cy="31" r="7" fill="#339aff" />
          <circle cx="87" cy="29" r="2.5" fill="white" fillOpacity=".8" />
        </g>
        <path className={styles.spark} fill="#2856df" d="M60 43 Q62 58 77 60 Q62 62 60 77 Q58 62 43 60 Q58 58 60 43Z" />
      </svg>
      <span>{label}</span>
    </div>
  );
}
