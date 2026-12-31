import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { MatchScoreGauge } from "@/components/match-score-gauge";
import { AnalysisActions } from "@/components/analysis-actions";
import { ResumeGenerator } from "@/components/resume-generator";
import { AtsReportCard } from "@/components/ats-report-card";
import {
  inspectDocxAts,
  inspectPdfAts,
  type AtsReport,
} from "@/lib/ats-check";
import {
  RewriteCards,
  type RewriteSuggestionItem,
} from "@/components/rewrite-cards";

async function AnalysisDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    notFound();
  }

  const { data: analysis } = await supabase
    .from("analyses")
    .select(
      "id, resume_id, job_title, company_name, job_description, match_score, matched_skills, missing_skills, rewrite_suggestions, summary_feedback, created_at"
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!analysis) {
    notFound();
  }

  let atsReport: AtsReport | null = null;
  if (analysis.resume_id) {
    const { data: resumeRow } = await supabase
      .from("resumes")
      .select("file_name, file_path, extracted_text")
      .eq("id", analysis.resume_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resumeRow?.file_path) {
      const { data: blob } = await supabase.storage
        .from("resumes")
        .download(resumeRow.file_path);

      if (blob) {
        const lowerName = (resumeRow.file_name || "").toLowerCase();
        if (lowerName.endsWith(".pdf")) {
          const ab = await blob.arrayBuffer();
          atsReport = await inspectPdfAts(ab, resumeRow.extracted_text || "");
        } else if (lowerName.endsWith(".docx")) {
          const buf = Buffer.from(await blob.arrayBuffer());
          atsReport = await inspectDocxAts(buf, resumeRow.extracted_text || "");
        }
      }
    }
  }

  const matchedSkills = Array.isArray(analysis.matched_skills)
    ? (analysis.matched_skills as string[])
    : [];
  const missingSkills = Array.isArray(analysis.missing_skills)
    ? (analysis.missing_skills as string[])
    : [];
  const rewrites = Array.isArray(analysis.rewrite_suggestions)
    ? (analysis.rewrite_suggestions as RewriteSuggestionItem[])
    : [];

  const formattedDate = new Date(analysis.created_at).toLocaleDateString(
    "en-US",
    {
      month: "long",
      day: "numeric",
      year: "numeric",
    }
  );

  return (
    <div className="space-y-6">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] transition-colors hover:text-[#1C1917]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to History
        </Link>

        <AnalysisActions analysisId={analysis.id} />
      </div>

      {/* Match Score Gauge & Summary Feedback card */}
      <div className="print:hidden rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
              Match Report &middot; {formattedDate}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917]">
              {analysis.job_title}
            </h1>
            {analysis.company_name && (
              <p className="mt-0.5 text-sm font-medium text-[#57534E]">
                {analysis.company_name}
              </p>
            )}
            {analysis.summary_feedback && (
              <p className="mt-4 text-sm leading-relaxed text-[#57534E]">
                {analysis.summary_feedback}
              </p>
            )}
          </div>

          <MatchScoreGauge score={analysis.match_score} />
        </div>
      </div>

      {/* Automatic Resume Generator */}
      <ResumeGenerator
        analysisId={analysis.id}
        matchScore={analysis.match_score}
      />

      {/* Real ATS Format & Template Check */}
      {atsReport && <AtsReportCard report={atsReport} />}

      {/* Skills breakdown */}
      <div className="print:hidden grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="break-inside-avoid rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#059669]" />
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Matched Skills ({matchedSkills.length})
            </h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {matchedSkills.length > 0 ? (
              matchedSkills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 font-mono text-xs font-medium text-[#059669]"
                >
                  {skill}
                </span>
              ))
            ) : (
              <p className="text-sm text-[#57534E]">No direct matches listed.</p>
            )}
          </div>
        </div>

        <div className="break-inside-avoid rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-rose-600" />
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Missing Skills ({missingSkills.length})
            </h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {missingSkills.length > 0 ? (
              missingSkills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-lg bg-rose-50 px-2.5 py-1 font-mono text-xs font-medium text-rose-700"
                >
                  {skill}
                </span>
              ))
            ) : (
              <p className="text-sm text-[#57534E]">
                No major skill gaps detected!
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Before / After Rewrite Suggestions */}
      <div className="print:hidden space-y-4">
        <h2 className="text-lg font-semibold text-[#1C1917]">
          Before &amp; After Rewrite Suggestions
        </h2>
        <RewriteCards rewrites={rewrites} />
      </div>

      {/* Collapsible Role Benchmark Used */}
      {analysis.job_description && (
        <details className="print:hidden group rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
          <summary className="cursor-pointer list-none text-sm font-semibold text-[#1C1917] flex items-center justify-between">
            <span>View Role Requirements Used</span>
            <span className="font-mono text-xs font-normal text-[#57534E] group-open:hidden">
              Show
            </span>
            <span className="font-mono text-xs font-normal text-[#57534E] hidden group-open:inline">
              Hide
            </span>
          </summary>
          <p className="mt-3 whitespace-pre-wrap border-t border-[#E7E5E4] pt-3 text-sm leading-relaxed text-[#57534E]">
            {analysis.job_description}
          </p>
        </details>
      )}
    </div>
  );
}

export default function AnalysisDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF]" />
      }
    >
      <AnalysisDetailContent params={params} />
    </Suspense>
  );
}
