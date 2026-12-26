"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Copy, Sparkles } from "lucide-react";

const BEFORE_SCORE = 62;
const AFTER_SCORE = 89;

const SAMPLE_SKILLS_MATCHED = ["React", "TypeScript", "REST APIs", "Git"];
const SAMPLE_SKILLS_ADDED = ["CI/CD", "Core Web Vitals", "SQL"];

export function HeroPreviewCard() {
  const [optimized, setOptimized] = useState(true);
  const [displayScore, setDisplayScore] = useState(AFTER_SCORE);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const target = optimized ? AFTER_SCORE : BEFORE_SCORE;
    const start = optimized ? BEFORE_SCORE : AFTER_SCORE;
    const durationMs = 450;
    const startTime = performance.now();

    let rafId = 0;
    const step = (now: number) => {
      const progress = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(start + (target - start) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [optimized]);

  const afterText =
    "Engineered a responsive Next.js dashboard with TypeScript and CI/CD pipelines, improving Core Web Vitals LCP by 38% and cutting API latency across 12k+ monthly active users.";
  const beforeText =
    "Worked on the frontend dashboard using React and fixed bugs for the team's web application.";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(afterText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <motion.div
      id="preview"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="w-full rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-sm sm:p-6"
    >
      {/* Header row with role + animated match score */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E7E5E4] pb-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-[#57534E]">
            Live Match Preview
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-[#1C1917] sm:text-base">
            Frontend Software Engineer
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-baseline gap-1 rounded-xl border border-[#E7E5E4] bg-[#ECFDF5] px-3 py-1.5">
            <span className="font-mono text-xl font-bold text-[#059669] sm:text-2xl">
              {displayScore}%
            </span>
            <span className="font-mono text-[11px] font-medium text-[#059669]/80">
              match
            </span>
          </div>
        </div>
      </div>

      {/* Mode toggle */}
      <div className="mt-4 flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Preview state"
          className="inline-flex rounded-lg border border-[#E7E5E4] bg-[#FAFAF9] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!optimized}
            onClick={() => setOptimized(false)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-opacity ${
              !optimized
                ? "bg-[#FFFFFF] text-[#1C1917] shadow-xs"
                : "text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            Before ({BEFORE_SCORE}%)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={optimized}
            onClick={() => setOptimized(true)}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-opacity ${
              optimized
                ? "bg-[#059669] text-white shadow-xs"
                : "text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            After ({AFTER_SCORE}%)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOptimized((prev) => !prev)}
          className="hidden items-center gap-1 text-xs font-medium text-[#059669] transition-opacity hover:opacity-80 sm:inline-flex"
        >
          {optimized ? "View original" : "Upgrade bullet"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Animated bullet diff card */}
      <div className="mt-4 min-h-[126px] rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] p-4">
        <AnimatePresence mode="wait">
          {optimized ? (
            <motion.div
              key="after"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#059669]">
                  +27% score jump
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E7E5E4] bg-[#FFFFFF] px-2 py-1 text-xs font-medium text-[#57534E] transition-colors hover:text-[#1C1917]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#059669]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[#1C1917]">
                {afterText}
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="before"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              <span className="inline-flex items-center rounded-full border border-[#E7E5E4] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#57534E]">
                Original draft
              </span>
              <p className="text-sm leading-relaxed text-[#57534E]">
                {beforeText}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Matched & newly surfaced skill tags */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {SAMPLE_SKILLS_MATCHED.map((skill) => (
          <span
            key={skill}
            className="rounded-md border border-[#E7E5E4] bg-[#FFFFFF] px-2 py-1 font-mono text-[11px] font-medium text-[#57534E]"
          >
            {skill}
          </span>
        ))}
        {SAMPLE_SKILLS_ADDED.map((skill) => (
          <span
            key={skill}
            className={`rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-opacity duration-300 ${
              optimized
                ? "bg-[#ECFDF5] text-[#059669] opacity-100"
                : "border border-dashed border-[#E7E5E4] text-[#57534E]/60 opacity-70"
            }`}
          >
            {optimized ? `✓ ${skill}` : `? ${skill}`}
          </span>
        ))}
      </div>
    </motion.div>
  );
}
