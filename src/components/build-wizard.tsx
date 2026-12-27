"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Printer,
  RotateCcw,
  Sparkles,
} from "lucide-react";

interface QaEntry {
  question: string;
  selectedOption: string;
  category: string;
}

interface BatchQuestion {
  category: string;
  question: string;
  options: string[];
  allowOther: boolean;
}

interface RecommendedRole {
  title: string;
  fit_percentage: number;
  reason: string;
  skills_to_strengthen: string[];
}

interface BuiltResume {
  full_name: string;
  contact_line: string;
  summary: string;
  skills: { category: string; items: string[] }[];
  experience: {
    role: string;
    company: string;
    duration: string;
    bullets: string[];
  }[];
  projects: { name: string; tech: string; bullets: string[] }[];
  education: {
    degree: string;
    institution: string;
    duration: string;
    details?: string;
  }[];
  certifications?: string[];
}

interface BuildResult {
  recommended_roles: RecommendedRole[];
  resume: BuiltResume;
  verified_score: number;
}

function builtResumeToText(r: BuiltResume): string {
  const lines: string[] = [r.full_name.toUpperCase()];
  if (r.contact_line) lines.push(r.contact_line);
  lines.push("", "PROFESSIONAL SUMMARY", r.summary, "");

  if (r.skills.length > 0) {
    lines.push("SKILLS");
    r.skills.forEach((g) => lines.push(`${g.category}: ${g.items.join(", ")}`));
    lines.push("");
  }
  if (r.experience.length > 0) {
    lines.push("EXPERIENCE");
    r.experience.forEach((e) => {
      lines.push(`${e.role} — ${e.company} (${e.duration})`);
      e.bullets.forEach((b) => lines.push(`• ${b}`));
      lines.push("");
    });
  }
  if (r.projects.length > 0) {
    lines.push("PROJECTS");
    r.projects.forEach((p) => {
      lines.push(`${p.name}${p.tech ? ` | ${p.tech}` : ""}`);
      p.bullets.forEach((b) => lines.push(`• ${b}`));
      lines.push("");
    });
  }
  if (r.education.length > 0) {
    lines.push("EDUCATION");
    r.education.forEach((ed) => {
      lines.push(`${ed.degree} — ${ed.institution} (${ed.duration})`);
      if (ed.details) lines.push(ed.details);
    });
    lines.push("");
  }
  if (r.certifications && r.certifications.length > 0) {
    lines.push("CERTIFICATIONS");
    r.certifications.forEach((c) => lines.push(`• ${c}`));
  }
  return lines.join("\n").trim();
}

export function BuildWizard() {
  const [answers, setAnswers] = useState<QaEntry[]>([]);
  const [batchQueue, setBatchQueue] = useState<BatchQuestion[]>([]);
  const [otherText, setOtherText] = useState("");
  const [showOtherInput, setShowOtherInput] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<BuildResult | null>(null);
  const [selectedRoleIdx, setSelectedRoleIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const currentQ = batchQueue[0] ?? null;

  const fetchNextBatch = async (history: QaEntry[]) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setLoadingNext(true);
    setError(null);
    setShowOtherInput(false);
    setOtherText("");

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await fetch("/api/build/next-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: history }),
        signal: controller.signal,
      });

      let payload: {
        isComplete?: boolean;
        questions?: BatchQuestion[];
        error?: string;
      } = {};

      try {
        payload = (await response.json()) as typeof payload;
      } catch {
        payload = {};
      }

      if (!response.ok) {
        setError(
          payload.error ||
            `Could not load questions (HTTP ${response.status}). Please retry.`
        );
        return;
      }

      if (payload.isComplete || !payload.questions?.length) {
        busyRef.current = false;
        await generateFinalResume(history);
        return;
      }

      setBatchQueue(payload.questions);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Taking longer than expected. Click Retry Question to try again.");
      } else {
        setError("Network error while loading questions. Please retry.");
      }
    } finally {
      clearTimeout(timeoutId);
      setLoadingNext(false);
      busyRef.current = false;
    }
  };

  const generateFinalResume = async (finalAnswers: QaEntry[]) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setGenerating(true);
    setError(null);
    try {
      const response = await fetch("/api/build/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: finalAnswers }),
      });
      const payload = (await response.json()) as BuildResult & { error?: string };
      if (!response.ok || !payload.resume) {
        setError(payload.error || "Could not generate your resume.");
        return;
      }
      setResult(payload);
      setSelectedRoleIdx(0);
    } catch {
      setError("Network error while generating your resume.");
    } finally {
      setGenerating(false);
      busyRef.current = false;
    }
  };

  useEffect(() => {
    void fetchNextBatch([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectOption = (optionText: string) => {
    if (!currentQ || loadingNext || generating || busyRef.current) return;
    const updated: QaEntry[] = [
      ...answers,
      {
        question: currentQ.question,
        selectedOption: optionText,
        category: currentQ.category,
      },
    ];
    setAnswers(updated);
    setShowOtherInput(false);
    setOtherText("");

    const remaining = batchQueue.slice(1);
    if (remaining.length > 0) {
      // Instant transition — no API call!
      setBatchQueue(remaining);
    } else if (updated.length >= 16) {
      setBatchQueue([]);
      void generateFinalResume(updated);
    } else {
      setBatchQueue([]);
      void fetchNextBatch(updated);
    }
  };

  const handleBack = () => {
    if (answers.length === 0 || loadingNext || generating) return;
    const last = answers[answers.length - 1];
    const trimmed = answers.slice(0, -1);
    setAnswers(trimmed);
    setBatchQueue((prev) => [
      {
        category: last.category,
        question: last.question,
        options: [],
        allowOther: true,
      },
      ...prev,
    ]);
    void fetchNextBatch(trimmed);
  };

  const handleRetake = () => {
    setResult(null);
    setAnswers([]);
    setBatchQueue([]);
    setError(null);
    void fetchNextBatch([]);
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(builtResumeToText(result.resume));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (generating) {
    return (
      <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-10 text-center space-y-3">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
          <Loader2 className="h-6 w-6 animate-spin" />
        </span>
        <h2 className="text-lg font-semibold text-[#1C1917]">
          Building your personalized resume &amp; role matches...
        </h2>
        <p className="mx-auto max-w-md text-sm text-[#57534E]">
          We&apos;re analyzing your skills and psychometric profile to recommend
          your top 3 best-fit roles and verify your ATS-friendly resume.
        </p>
      </div>
    );
  }

  if (result) {
    const activeRole =
      result.recommended_roles[selectedRoleIdx] ?? result.recommended_roles[0];
    const r = result.resume;

    return (
      <div className="space-y-6">
        {/* Top 3 Recommended Roles */}
        <section className="print:hidden space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[#1C1917]">
              Your Top 3 Best-Fit Job Roles
            </h2>
            <span className="rounded-full bg-[#ECFDF5] px-3 py-1 font-mono text-xs font-semibold text-[#059669]">
              Verified Score: {Math.round(result.verified_score)}/100
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {result.recommended_roles.map((role, idx) => {
              const active = idx === selectedRoleIdx;
              return (
                <button
                  key={role.title}
                  type="button"
                  onClick={() => setSelectedRoleIdx(idx)}
                  className={`rounded-2xl border p-4 text-left transition-colors ${
                    active
                      ? "border-[#059669] bg-[#ECFDF5]/60"
                      : "border-[#E7E5E4] bg-[#FFFFFF] hover:border-[#059669]/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#1C1917]">
                      {idx === 0 ? "#1 " : ""}
                      {role.title}
                    </p>
                    <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#059669]">
                      {role.fit_percentage}%
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#57534E]">
                    {role.reason}
                  </p>
                </button>
              );
            })}
          </div>

          {activeRole && (
            <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-4 text-sm">
              <p className="font-semibold text-[#1C1917]">
                Why {activeRole.title} fits you:
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {activeRole.reason}
              </p>
              {activeRole.skills_to_strengthen.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[#57534E]">
                    Keep strengthening:
                  </span>
                  {activeRole.skills_to_strengthen.map((s) => (
                    <span
                      key={s}
                      className="rounded-md border border-[#E7E5E4] bg-[#FAFAF9] px-2 py-0.5 font-mono text-[11px] text-[#57534E]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Actions */}
        <div className="print:hidden flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#FAFAF9]"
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
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            <Printer className="h-3.5 w-3.5" />
            Download / Print PDF
          </button>

          <button
            type="button"
            onClick={handleRetake}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-3.5 py-2 text-xs font-semibold text-[#57534E] hover:text-[#1C1917]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retake Questionnaire
          </button>
        </div>

        {/* ATS Resume Preview Sheet */}
        <article className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6 text-[#1C1917] shadow-xs sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <header className="border-b border-[#1C1917]/15 pb-4 text-center">
            <h2 className="text-2xl font-bold tracking-tight">{r.full_name}</h2>
            {r.contact_line && (
              <p className="mt-1 text-xs text-[#57534E] sm:text-sm">
                {r.contact_line}
              </p>
            )}
          </header>

          <section className="mt-5">
            <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider">
              Professional Summary
            </h3>
            <p className="mt-2 text-sm leading-relaxed">{r.summary}</p>
          </section>

          {r.skills.length > 0 && (
            <section className="mt-5">
              <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider">
                Skills
              </h3>
              <div className="mt-2 space-y-1 text-sm">
                {r.skills.map((g, i) => (
                  <p key={i}>
                    <span className="font-semibold">{g.category}:</span>{" "}
                    <span className="text-[#57534E]">{g.items.join(", ")}</span>
                  </p>
                ))}
              </div>
            </section>
          )}

          {r.experience.length > 0 && (
            <section className="mt-5">
              <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider">
                Experience
              </h3>
              <div className="mt-2.5 space-y-4">
                {r.experience.map((e, i) => (
                  <div key={i} className="break-inside-avoid">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-bold">
                        {e.role}{" "}
                        <span className="font-medium text-[#57534E]">
                          — {e.company}
                        </span>
                      </p>
                      <p className="font-mono text-xs text-[#57534E]">
                        {e.duration}
                      </p>
                    </div>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                      {e.bullets.map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {r.projects.length > 0 && (
            <section className="mt-5">
              <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider">
                Projects
              </h3>
              <div className="mt-2.5 space-y-3.5">
                {r.projects.map((p, i) => (
                  <div key={i} className="break-inside-avoid">
                    <p className="text-sm font-bold">
                      {p.name}
                      {p.tech && (
                        <span className="font-mono text-xs font-normal text-[#57534E]">
                          {" "}
                          | {p.tech}
                        </span>
                      )}
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                      {p.bullets.map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {r.education.length > 0 && (
            <section className="mt-5">
              <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider">
                Education
              </h3>
              <div className="mt-2 space-y-2">
                {r.education.map((ed, i) => (
                  <div key={i} className="break-inside-avoid">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-bold">
                        {ed.degree}{" "}
                        <span className="font-medium text-[#57534E]">
                          — {ed.institution}
                        </span>
                      </p>
                      <p className="font-mono text-xs text-[#57534E]">
                        {ed.duration}
                      </p>
                    </div>
                    {ed.details && (
                      <p className="mt-0.5 text-xs text-[#57534E]">
                        {ed.details}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {r.certifications && r.certifications.length > 0 && (
            <section className="mt-5">
              <h3 className="border-b border-[#E7E5E4] pb-1 text-xs font-bold uppercase tracking-wider">
                Certifications
              </h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
                {r.certifications.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </section>
          )}
        </article>
      </div>
    );
  }

  const progressPct = Math.min(100, Math.round(((answers.length + 1) / 18) * 100));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
          <span>
            Question {answers.length + 1} of ~15–18
          </span>
          <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#059669]">
            {currentQ?.category ?? "Assessment"}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E7E5E4]">
          <motion.div
            initial={false}
            animate={{ scaleX: progressPct / 100 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: "left" }}
            className="h-full w-full rounded-full bg-[#059669]"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchNextBatch(answers)}
            disabled={loadingNext}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry Question
          </button>
        </div>
      )}

      {/* Question Card */}
      <div className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6 sm:p-8">
        <AnimatePresence mode="wait">
          {loadingNext || !currentQ ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center gap-3 py-12 text-sm text-[#57534E]"
            >
              <Loader2 className="h-6 w-6 animate-spin text-[#059669]" />
              <span>Preparing your next tailored question...</span>
            </motion.div>
          ) : (
            <motion.div
              key={`${answers.length}-${currentQ.question.slice(0, 12)}`}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              <h2 className="text-xl font-bold leading-snug text-[#1C1917] sm:text-2xl">
                {currentQ.question}
              </h2>

              <div className="grid grid-cols-1 gap-3">
                {currentQ.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className="w-full rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-4 py-3.5 text-left text-sm font-medium text-[#1C1917] transition-colors hover:border-[#059669] hover:bg-[#ECFDF5]/60"
                  >
                    {opt}
                  </button>
                ))}

                {currentQ.allowOther && !showOtherInput && (
                  <button
                    type="button"
                    onClick={() => setShowOtherInput(true)}
                    className="w-fit rounded-full border border-dashed border-[#E7E5E4] px-3.5 py-1.5 text-xs font-medium text-[#57534E] hover:border-[#059669] hover:text-[#059669]"
                  >
                    + Other / specify
                  </button>
                )}

                {showOtherInput && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={otherText}
                      onChange={(e) => setOtherText(e.target.value)}
                      placeholder="Type your answer..."
                      className="flex-1 rounded-xl border border-[#E7E5E4] px-3.5 py-2 text-sm focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        otherText.trim() && handleSelectOption(otherText.trim())
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Continue
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-6 flex items-center justify-between border-t border-[#E7E5E4] pt-4">
          <button
            type="button"
            onClick={handleBack}
            disabled={answers.length === 0 || loadingNext}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57534E] hover:text-[#1C1917] disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          {answers.length >= 15 && !loadingNext && (
            <button
              type="button"
              onClick={() => void generateFinalResume(answers)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Finish &amp; Generate Resume
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
