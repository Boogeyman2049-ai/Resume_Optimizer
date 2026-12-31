"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
} from "lucide-react";

interface SkillGroup {
  category: string;
  items: string[];
}

interface ExperienceEntry {
  role: string;
  company: string;
  duration: string;
  bullets: string[];
}

interface ProjectEntry {
  name: string;
  tech: string;
  bullets: string[];
}

interface EducationEntry {
  degree: string;
  institution: string;
  duration: string;
  details?: string;
}

export interface GeneratedResumeData {
  full_name: string;
  contact_line: string;
  summary: string;
  skills: SkillGroup[];
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  education: EducationEntry[];
  certifications?: string[];
  changes_made: string[];
  estimated_new_score: number;
  verified_score?: number;
  remaining_gaps?: string[];
}

const GENERATING_STEPS = [
  "Tailoring summary for the target role...",
  "Rewriting bullet points for ATS clarity...",
  "Structuring skills and experience sections...",
  "Formatting your clean resume preview...",
];

function resumeToPlainText(r: GeneratedResumeData): string {
  const lines: string[] = [];
  lines.push(r.full_name.toUpperCase());
  if (r.contact_line) lines.push(r.contact_line);
  lines.push("");

  lines.push("PROFESSIONAL SUMMARY");
  lines.push(r.summary);
  lines.push("");

  if (r.skills.length > 0) {
    lines.push("SKILLS");
    r.skills.forEach((group) => {
      lines.push(`${group.category}: ${group.items.join(", ")}`);
    });
    lines.push("");
  }

  if (r.experience.length > 0) {
    lines.push("EXPERIENCE");
    r.experience.forEach((exp) => {
      lines.push(`${exp.role} — ${exp.company} (${exp.duration})`);
      exp.bullets.forEach((b) => lines.push(`• ${b}`));
      lines.push("");
    });
  }

  if (r.projects.length > 0) {
    lines.push("PROJECTS");
    r.projects.forEach((proj) => {
      lines.push(`${proj.name}${proj.tech ? ` | ${proj.tech}` : ""}`);
      proj.bullets.forEach((b) => lines.push(`• ${b}`));
      lines.push("");
    });
  }

  if (r.education.length > 0) {
    lines.push("EDUCATION");
    r.education.forEach((edu) => {
      lines.push(`${edu.degree} — ${edu.institution} (${edu.duration})`);
      if (edu.details) lines.push(edu.details);
    });
    lines.push("");
  }

  if (r.certifications && r.certifications.length > 0) {
    lines.push("CERTIFICATIONS");
    r.certifications.forEach((cert) => lines.push(`• ${cert}`));
  }

  return lines.join("\n").trim();
}

interface ResumeGeneratorProps {
  analysisId: string;
  matchScore: number;
}

export function ResumeGenerator({
  analysisId,
  matchScore,
}: ResumeGeneratorProps) {
  const [loadingMode, setLoadingMode] = useState<"improve" | "rebuild" | null>(
    null
  );
  const [lastMode, setLastMode] = useState<"improve" | "rebuild">("rebuild");
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedResumeData | null>(null);
  const [copied, setCopied] = useState(false);
  const generatingRef = useRef(false);

  const isLoading = loadingMode !== null;

  useEffect(() => {
    if (!isLoading) {
      setStepIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setStepIdx((prev) =>
        prev < GENERATING_STEPS.length - 1 ? prev + 1 : prev
      );
    }, 2200);
    return () => clearInterval(timer);
  }, [isLoading]);

  const generate = async (mode: "improve" | "rebuild") => {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setError(null);
    setLoadingMode(mode);
    setLastMode(mode);

    try {
      const response = await fetch("/api/resumes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId, mode }),
      });

      let payload: { resume?: GeneratedResumeData; error?: string } = {};
      try {
        payload = (await response.json()) as typeof payload;
      } catch {
        payload = {};
      }

      if (!response.ok || !payload.resume) {
        setError(
          payload.error ||
            `Could not generate resume (HTTP ${response.status}). Please try again.`
        );
        return;
      }

      setGenerated(payload.resume);
    } catch {
      setError("Network error while generating resume. Please try again.");
    } finally {
      setLoadingMode(null);
      generatingRef.current = false;
    }
  };

  const handleCopyPlainText = async () => {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(resumeToPlainText(generated));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handlePrintResume = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* CTA Card */}
      {matchScore < 90 ? (
        <div className="print:hidden rounded-2xl border-2 border-[#059669]/40 bg-[#ECFDF5]/60 p-5 sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
                <Sparkles className="h-3.5 w-3.5" />
                Automatic Optimization
              </div>
              <h2 className="text-lg font-bold text-[#1C1917]">
                Your score is below 90 — let&apos;s optimize your resume
              </h2>
              <p className="max-w-xl text-sm text-[#57534E]">
                Generate a clean, ATS-friendly version tailored to this job
                description using only your real experience—with clear{" "}
                <span className="font-mono text-xs">[add metric]</span>{" "}
                placeholders where numbers are missing.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:shrink-0">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void generate("rebuild")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
              >
                {loadingMode === "rebuild" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Generate New Optimized Resume
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => void generate("improve")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#FAFAF9] disabled:opacity-60"
              >
                {loadingMode === "improve" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                Polish Existing Version
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-4 sm:p-5">
          <div>
            <p className="text-sm font-semibold text-[#1C1917]">
              Passes 90+ threshold! Want a clean, exportable copy?
            </p>
            <p className="text-xs text-[#57534E]">
              Generate a polished ATS-friendly version formatted for PDF print.
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void generate("improve")}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-4 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:border-[#059669]/50 hover:text-[#059669] disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Generate Polished Version
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="print:hidden flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading skeleton / progress */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="print:hidden space-y-4 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6"
          >
            <div className="flex items-center gap-3 text-sm font-medium text-[#059669]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{GENERATING_STEPS[stepIdx]}</span>
            </div>
            <div className="space-y-2.5 animate-pulse">
              <div className="h-5 w-48 rounded bg-[#E7E5E4]" />
              <div className="h-3.5 w-72 max-w-full rounded bg-[#E7E5E4]/80" />
              <div className="pt-3 h-3 w-full rounded bg-[#E7E5E4]/70" />
              <div className="h-3 w-5/6 rounded bg-[#E7E5E4]/70" />
              <div className="pt-3 h-3 w-2/3 rounded bg-[#E7E5E4]/70" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Generated Resume Preview */}
      {generated && !isLoading && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-4"
        >
          {/* Summary of changes & actions */}
          <div className="print:hidden space-y-4 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base font-semibold text-[#1C1917]">
                  Optimized Resume Ready
                </h3>
                <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#059669]">
                  Target 90+ &middot; Est. {Math.round(generated.verified_score ?? generated.estimated_new_score)}/100
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyPlainText}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAFAF9]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#059669]" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Plain Text
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handlePrintResume}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Download / Print PDF
                </button>

                <button
                  type="button"
                  onClick={() => void generate(lastMode)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-3 py-2 text-xs font-semibold text-[#57534E] transition-colors hover:text-[#1C1917]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regenerate
                </button>
              </div>
            </div>

            {generated.changes_made.length > 0 && (
              <div className="border-t border-[#E7E5E4] pt-3">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  What Changed
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#57534E]">
                  {generated.changes_made.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
                {generated.remaining_gaps &&
                  generated.remaining_gaps.length > 0 && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                        Remaining Honest Gaps
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-amber-900">
                        {generated.remaining_gaps.map((gap, idx) => (
                          <li key={idx}>{gap}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Crisp ATS-friendly resume sheet */}
          <article
            id="printable-resume"
            className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6 text-[#1C1917] shadow-xs sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
          >
            {/* Header */}
            <header className="border-b border-[#1C1917]/15 pb-4 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[#1C1917]">
                {generated.full_name}
              </h2>
              {generated.contact_line && (
                <p className="mt-1 text-xs text-[#57534E] sm:text-sm">
                  {generated.contact_line}
                </p>
              )}
            </header>

            {/* Summary */}
            <section className="mt-5">
              <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                Professional Summary
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1C1917]">
                {generated.summary}
              </p>
            </section>

            {/* Skills */}
            {generated.skills.length > 0 && (
              <section className="mt-5">
                <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                  Skills
                </h3>
                <div className="mt-2 space-y-1 text-sm leading-relaxed">
                  {generated.skills.map((group, idx) => (
                    <p key={idx}>
                      <span className="font-semibold text-[#1C1917]">
                        {group.category}:
                      </span>{" "}
                      <span className="text-[#57534E]">
                        {group.items.join(", ")}
                      </span>
                    </p>
                  ))}
                </div>
              </section>
            )}

            {/* Experience */}
            {generated.experience.length > 0 && (
              <section className="mt-5">
                <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                  Experience
                </h3>
                <div className="mt-2.5 space-y-4">
                  {generated.experience.map((exp, idx) => (
                    <div key={idx} className="break-inside-avoid">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-bold text-[#1C1917]">
                          {exp.role}{" "}
                          <span className="font-medium text-[#57534E]">
                            — {exp.company}
                          </span>
                        </p>
                        <p className="font-mono text-xs text-[#57534E]">
                          {exp.duration}
                        </p>
                      </div>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#1C1917]">
                        {exp.bullets.map((bullet, bIdx) => (
                          <li key={bIdx}>{bullet}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Projects */}
            {generated.projects.length > 0 && (
              <section className="mt-5">
                <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                  Projects
                </h3>
                <div className="mt-2.5 space-y-3.5">
                  {generated.projects.map((proj, idx) => (
                    <div key={idx} className="break-inside-avoid">
                      <p className="text-sm font-bold text-[#1C1917]">
                        {proj.name}
                        {proj.tech && (
                          <span className="font-mono text-xs font-normal text-[#57534E]">
                            {" "}
                            | {proj.tech}
                          </span>
                        )}
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#1C1917]">
                        {proj.bullets.map((bullet, bIdx) => (
                          <li key={bIdx}>{bullet}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Education */}
            {generated.education.length > 0 && (
              <section className="mt-5">
                <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                  Education
                </h3>
                <div className="mt-2 space-y-2">
                  {generated.education.map((edu, idx) => (
                    <div key={idx} className="break-inside-avoid">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-bold text-[#1C1917]">
                          {edu.degree}{" "}
                          <span className="font-medium text-[#57534E]">
                            — {edu.institution}
                          </span>
                        </p>
                        <p className="font-mono text-xs text-[#57534E]">
                          {edu.duration}
                        </p>
                      </div>
                      {edu.details && (
                        <p className="mt-0.5 text-xs text-[#57534E]">
                          {edu.details}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Certifications */}
            {generated.certifications && generated.certifications.length > 0 && (
              <section className="mt-5">
                <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider text-[#1C1917]">
                  Certifications
                </h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#1C1917]">
                  {generated.certifications.map((cert, idx) => (
                    <li key={idx}>{cert}</li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        </motion.div>
      )}
    </div>
  );
}
