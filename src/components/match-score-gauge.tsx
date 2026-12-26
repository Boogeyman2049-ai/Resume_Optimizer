"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface MatchScoreGaugeProps {
  score: number;
}

export function MatchScoreGauge({ score }: MatchScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const [displayScore, setDisplayScore] = useState(0);

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 75
      ? { stroke: "#059669", bg: "#ECFDF5", text: "text-[#059669]", label: "Strong Match" }
      : clamped >= 50
        ? { stroke: "#D97706", bg: "#FFFBEB", text: "text-amber-700", label: "Moderate Match" }
        : { stroke: "#E11D48", bg: "#FFF1F2", text: "text-rose-700", label: "Needs Work" };

  useEffect(() => {
    const durationMs = 700;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(clamped * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clamped]);

  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div className="relative h-32 w-32 sm:h-36 sm:w-36">
        <svg
          viewBox="0 0 128 128"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={`Match score ${clamped} percent`}
        >
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="#E7E5E4"
            strokeWidth="10"
          />
          <motion.circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke={color.stroke}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: targetOffset }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`font-mono text-3xl font-bold ${color.text}`}>
            {displayScore}%
          </span>
          <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#57534E]">
            match
          </span>
        </div>
      </div>

      <span
        style={{ backgroundColor: color.bg }}
        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${color.text}`}
      >
        {color.label}
      </span>
    </div>
  );
}
