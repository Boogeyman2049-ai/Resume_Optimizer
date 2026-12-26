import { createClient } from "@/lib/supabase/server";
import { AnalyzeWorkspace } from "@/components/analyze-workspace";
import type { ResumeRecord } from "@/components/resume-uploader";

export default async function AnalyzePage() {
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
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
          Analyze
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
          New Resume Scan
        </h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Select your resume, paste a target job description, and get an honest
          match score with actionable bullet rewrites.
        </p>
      </div>

      <AnalyzeWorkspace initialResumes={resumes} />
    </div>
  );
}
