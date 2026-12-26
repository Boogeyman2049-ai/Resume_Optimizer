"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Sparkles } from "lucide-react";
import {
  ResumeUploader,
  type ResumeRecord,
} from "@/components/resume-uploader";

const LOADING_STEPS = [
  "Comparing skills against the job description...",
  "Identifying missing keywords & gaps...",
  "Drafting truthful bullet-point rewrites...",
  "Calculating your match score...",
];

interface AnalyzeWorkspaceProps {
  initialResumes: ResumeRecord[];
}

export function AnalyzeWorkspace({ initialResumes }: AnalyzeWorkspaceProps) {
  const router = useRouter();
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(
    initialResumes[0]?.id ?? null
  );
  const [jobTitle, setJobTitle] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStepIndex, setLoadingStepIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAnalyzing) {
      setLoadingStepIndex(0);
      return;
    }

    const timer = setInterval(() => {
      setLoadingStepIndex((prev) =>
        prev < LOADING_STEPS.length - 1 ? prev + 1 : prev
      );
    }, 2200);

    return () => clearInterval(timer);
  }, [isAnalyzing]);

  const handleAnalyze = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!selectedResumeId) {
      setError("Please upload or select a resume first.");
      return;
    }
    if (jobTitle.trim().length < 2) {
      setError("Please enter the target job title.");
      return;
    }
    if (jobDescription.trim().length < 30) {
      setError("Please paste the job description (at least 30 characters).");
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: selectedResumeId,
          jobTitle: jobTitle.trim(),
          companyName: companyName.trim() || null,
          jobDescription: jobDescription.trim(),
        }),
      });

      let payload: { id?: string; error?: string } = {};
      try {
        payload = (await response.json()) as { id?: string; error?: string };
      } catch {
        payload = {};
      }

      if (!response.ok || !payload.id) {
        setError(
          payload.error ||
            `Analysis failed (HTTP ${response.status}). Please try again.`
        );
        setIsAnalyzing(false);
        return;
      }

      router.push(`/history/${payload.id}`);
      router.refresh();
    } catch {
      setError("Network error while analyzing. Please try again.");
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Step 1: Resume Upload / Picker */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#ECFDF5] font-mono text-xs font-semibold text-[#059669]">
            1
          </span>
          <h2 className="text-base font-semibold text-[#1C1917]">
            Choose Your Resume
          </h2>
        </div>

        <ResumeUploader
          initialResumes={initialResumes}
          onSelectResume={(id) => setSelectedResumeId(id)}
        />
      </section>

      {/* Step 2: Job Description Form */}
      <section className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#ECFDF5] font-mono text-xs font-semibold text-[#059669]">
            2
          </span>
          <h2 className="text-base font-semibold text-[#1C1917]">
            Target Job Description
          </h2>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="job-title"
                className="block text-sm font-medium text-[#1C1917]"
              >
                Job Title <span className="text-red-600">*</span>
              </label>
              <input
                id="job-title"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Frontend Software Engineer"
                disabled={isAnalyzing}
                className="mt-1.5 w-full rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
                required
              />
            </div>

            <div>
              <label
                htmlFor="company-name"
                className="block text-sm font-medium text-[#1C1917]"
              >
                Company Name{" "}
                <span className="text-xs font-normal text-[#57534E]">
                  (optional)
                </span>
              </label>
              <input
                id="company-name"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Vercel"
                disabled={isAnalyzing}
                className="mt-1.5 w-full rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="job-description"
              className="block text-sm font-medium text-[#1C1917]"
            >
              Job Description <span className="text-red-600">*</span>
            </label>
            <textarea
              id="job-description"
              rows={8}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full job description here (responsibilities, required skills, qualifications)..."
              disabled={isAnalyzing}
              className="mt-1.5 w-full resize-y rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isAnalyzing && (
            <div
              role="status"
              className="flex items-center gap-3 rounded-xl border border-[#059669]/30 bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#059669]"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              <span>{LOADING_STEPS[loadingStepIndex]}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isAnalyzing || !selectedResumeId}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 py-3 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isAnalyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {isAnalyzing ? "Analyzing Match..." : "Analyze Match"}
          </button>
        </form>
      </section>
    </div>
  );
}
