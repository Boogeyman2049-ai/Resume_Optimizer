"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy } from "lucide-react";

export interface RewriteSuggestionItem {
  original: string;
  improved: string;
  reason: string;
}

function AnimatedCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="print:hidden inline-flex items-center gap-1 rounded-md border border-[#E7E5E4] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#57534E] transition-colors hover:text-[#1C1917]"
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="copied"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center gap-1 text-[#059669]"
          >
            <Check className="h-3.5 w-3.5" />
            Copied!
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center gap-1"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export function RewriteCards({ rewrites }: { rewrites: RewriteSuggestionItem[] }) {
  if (rewrites.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6 text-sm text-[#57534E]">
        No rewrite suggestions were generated for this scan.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {rewrites.map((item, idx) => (
        <motion.article
          key={`${idx}-${item.original.slice(0, 16)}`}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.35,
            delay: idx * 0.06,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="break-inside-avoid space-y-4 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] p-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Original
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                {item.original}
              </p>
            </div>

            <div className="rounded-xl border border-[#059669]/25 bg-[#ECFDF5]/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#059669]">
                  Improved
                </p>
                <AnimatedCopyButton text={item.improved} />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
                {item.improved}
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#57534E]">
            <span className="font-semibold text-[#1C1917]">Why:</span>{" "}
            {item.reason}
          </p>
        </motion.article>
      ))}
    </div>
  );
}
