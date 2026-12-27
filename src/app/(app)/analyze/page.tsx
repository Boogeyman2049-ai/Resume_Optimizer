import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AnalyzeWorkspace } from "@/components/analyze-workspace";
import type { ResumeRecord } from "@/components/resume-uploader";

async function AnalyzeContent({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  await connection();
  const { role } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let resumes: ResumeRecord[] = [];
  if (user) {
    const { data } = await supabase
      .from("resumes")
      .select(
        "id, file_name, file_path, file_size_bytes, extracted_text, created_at"
      )
      .order("created_at", { ascending: false });
    resumes = (data as ResumeRecord[] | null) ?? [];
  }

  return (
    <AnalyzeWorkspace
      initialResumes={resumes}
      initialRole={typeof role === "string" ? role : ""}
    />
  );
}

export default function AnalyzePage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
          Analyze
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
          New Resume Scan
        </h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Select your resume, enter a target role, and get an honest match score
          with actionable bullet rewrites.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-56 animate-pulse rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]" />
        }
      >
        <AnalyzeContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
