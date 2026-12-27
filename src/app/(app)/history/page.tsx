import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  HistoryList,
  type HistorySummaryItem,
} from "@/components/history-list";

async function HistoryContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let items: HistorySummaryItem[] = [];
  if (user) {
    const { data } = await supabase
      .from("analyses")
      .select("id, job_title, company_name, match_score, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    items = (data as HistorySummaryItem[] | null) ?? [];
  }

  return <HistoryList items={items} />;
}

export default function HistoryPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
            History
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
            Past Scans
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Revisit your saved resume match reports, skill gaps, and bullet
            rewrites.
          </p>
        </div>

        <Link
          href="/analyze"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
        >
          <Sparkles className="h-4 w-4" />
          New Scan
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]" />
        }
      >
        <HistoryContent />
      </Suspense>
    </div>
  );
}
