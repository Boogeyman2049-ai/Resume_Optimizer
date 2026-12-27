import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, History, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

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

async function DashboardStats() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let totalScans = 0;
  let avgScore: number | null = null;
  let bestScore: number | null = null;
  let recentScans: {
    id: string;
    job_title: string;
    company_name: string | null;
    match_score: number;
    created_at: string;
  }[] = [];

  if (user) {
    const { data: analyses } = await supabase
      .from("analyses")
      .select("id, job_title, company_name, match_score, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (analyses && analyses.length > 0) {
      totalScans = analyses.length;
      const sum = analyses.reduce((acc, row) => acc + row.match_score, 0);
      avgScore = Math.round(sum / analyses.length);
      bestScore = Math.max(...analyses.map((row) => row.match_score));
      recentScans = analyses.slice(0, 3);
    }
  }

  return (
    <div className="space-y-8">
      {/* Real stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <p className="text-xs font-medium text-[#57534E]">Total Scans</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#1C1917]">
            {totalScans}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <p className="text-xs font-medium text-[#57534E]">
            Average Match Score
          </p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#059669]">
            {avgScore !== null ? `${avgScore}%` : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <p className="text-xs font-medium text-[#57534E]">Best Score</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#1C1917]">
            {bestScore !== null ? `${bestScore}%` : "—"}
          </p>
        </div>
      </div>

      {/* 3 Most Recent Analyses */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#1C1917]">
            Recent Scans
          </h2>
          {recentScans.length > 0 && (
            <Link
              href="/history"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:opacity-80"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {recentScans.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-8 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAFAF9] text-[#57534E]">
              <History className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-[#1C1917]">
              No scans yet — run your first resume match
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              Your latest 3 analyses will appear here once you complete a scan.
            </p>
            <Link
              href="/analyze"
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Start First Scan
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[#E7E5E4] rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]">
            {recentScans.map((scan) => (
              <Link
                key={scan.id}
                href={`/history/${scan.id}`}
                className="group flex items-center justify-between gap-4 p-4 transition-colors hover:bg-[#FAFAF9]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1C1917]">
                    {scan.job_title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#57534E]">
                    {scan.company_name ? `${scan.company_name} · ` : ""}
                    {formatDate(scan.created_at)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold ${getBadgeStyle(
                      scan.match_score
                    )}`}
                  >
                    {scan.match_score}%
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#57534E] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1C1917]" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
            Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
            Your Resume Workspace
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Upload a resume, match it against a role, and track your
            improvements over time.
          </p>
        </div>

        <Link
          href="/analyze"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
        >
          <Sparkles className="h-4 w-4" />
          New Resume Scan
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]" />
        }
      >
        <DashboardStats />
      </Suspense>
    </div>
  );
}
