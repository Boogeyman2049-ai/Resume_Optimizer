"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, History, Search, Sparkles } from "lucide-react";

export interface HistorySummaryItem {
  id: string;
  job_title: string;
  company_name: string | null;
  match_score: number;
  created_at: string;
}

function getBadgeStyle(score: number): string {
  if (score >= 75) return "bg-[#ECFDF5] text-[#059669]";
  if (score >= 50) return "bg-amber-50 text-amber-700";
  return "bg-rose-50 text-rose-700";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function HistoryList({ items }: { items: HistorySummaryItem[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.job_title.toLowerCase().includes(q) ||
        (item.company_name?.toLowerCase().includes(q) ?? false)
    );
  }, [items, query]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-10 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAFAF9] text-[#57534E]">
          <History className="h-6 w-6" />
        </span>
        <h2 className="mt-4 text-base font-semibold text-[#1C1917]">
          No scans yet — run your first resume match
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#57534E]">
          Upload your resume and compare it against a job description to see
          your match score, skill gaps, and bullet rewrites saved here.
        </p>
        <Link
          href="/analyze"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
        >
          <Sparkles className="h-4 w-4" />
          Start Your First Scan
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by job title or company..."
          aria-label="Search past analyses"
          className="w-full rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] py-2.5 pl-10 pr-4 text-sm text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-8 text-center text-sm text-[#57534E]">
          No scans match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="divide-y divide-[#E7E5E4] rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]">
          {filtered.map((item) => (
            <Link
              key={item.id}
              href={`/history/${item.id}`}
              className="group flex items-center justify-between gap-4 p-4 transition-colors hover:bg-[#FAFAF9] sm:p-5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1C1917] sm:text-base">
                  {item.job_title}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#57534E]">
                  {item.company_name ? `${item.company_name} · ` : ""}
                  {formatDate(item.created_at)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <span
                  className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold ${getBadgeStyle(
                    item.match_score
                  )}`}
                >
                  {item.match_score}%
                </span>
                <ArrowRight className="h-4 w-4 text-[#57534E] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1C1917]" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
