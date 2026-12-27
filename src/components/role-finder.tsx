"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  ExternalLink,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";

const DOMAIN_SUGGESTIONS = [
  "B.Tech / CSE",
  "M.Tech",
  "MBBS",
  "BBA / MBA",
  "B.Com",
  "B.Des",
  "Law / LLB",
  "Other",
];

const EXPERIENCE_OPTIONS = [
  "Fresher (0 years)",
  "1–3 years",
  "4–6 years",
  "7–10 years",
  "10+ years",
];

interface RecommendedRole {
  title: string;
  fit_score: number;
  why_it_fits: string;
  skills_to_highlight: string[];
  skills_to_add: string[];
}

interface RecommendedCompany {
  name: string;
  category: string;
  why_consider: string;
  careers_hint: string;
}

interface RecommendResult {
  roles: RecommendedRole[];
  companies: RecommendedCompany[];
}

export function RoleFinder() {
  const [skills, setSkills] = useState("");
  const [domain, setDomain] = useState("");
  const [experience, setExperience] = useState(EXPERIENCE_OPTIONS[0]);
  const [preferences, setPreferences] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResult | null>(null);
  const submittingRef = useRef(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (skills.trim().length < 2) {
      setError("Please enter at least a few skills.");
      return;
    }
    if (domain.trim().length < 2) {
      setError("Please enter your domain or degree.");
      return;
    }

    submittingRef.current = true;
    setIsLoading(true);
    try {
      const response = await fetch("/api/build/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skills: skills.trim(),
          domain: domain.trim(),
          experience,
          preferences: preferences.trim() || null,
        }),
      });

      const payload = (await response.json()) as Partial<RecommendResult> & {
        error?: string;
      };

      if (!response.ok || !payload.roles) {
        setError(
          payload.error ||
            `Could not fetch recommendations (HTTP ${response.status}). Please try again.`
        );
        return;
      }

      setResult({
        roles: payload.roles,
        companies: payload.companies ?? [],
      });
    } catch {
      setError("Network error while finding roles. Please try again.");
    } finally {
      setIsLoading(false);
      submittingRef.current = false;
    }
  };

  const topRoleTitle = result?.roles[0]?.title || domain || "jobs";

  return (
    <div className="space-y-8">
      <AnimatePresence mode="wait">
        {!result ? (
          <motion.form
            key="form"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            noValidate
            className="space-y-6 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 shadow-xs sm:p-7"
          >
            {/* 1. Skills */}
            <div>
              <label
                htmlFor="rf-skills"
                className="block text-sm font-semibold text-[#1C1917]"
              >
                1. Your Skills <span className="text-red-600">*</span>
              </label>
              <input
                id="rf-skills"
                type="text"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="e.g. Python, React, SQL, Data Analysis"
                disabled={isLoading}
                className="mt-2 w-full rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
                required
              />
              <p className="mt-1 text-xs text-[#57534E]">
                Separate skills with commas — technical or non-technical.
              </p>
            </div>

            {/* 2. Domain / Degree */}
            <div>
              <label
                htmlFor="rf-domain"
                className="block text-sm font-semibold text-[#1C1917]"
              >
                2. Your Domain / Degree <span className="text-red-600">*</span>
              </label>
              <input
                id="rf-domain"
                type="text"
                list="domain-suggestions"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="e.g. B.Tech / CSE, MBBS, BBA / MBA"
                disabled={isLoading}
                className="mt-2 w-full rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
                required
              />
              <datalist id="domain-suggestions">
                {DOMAIN_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DOMAIN_SUGGESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setDomain(item)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      domain === item
                        ? "border-[#059669] bg-[#ECFDF5] text-[#059669]"
                        : "border-[#E7E5E4] bg-[#FAFAF9] text-[#57534E] hover:border-[#059669]/50 hover:text-[#1C1917]"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Years of Experience */}
            <div>
              <label
                htmlFor="rf-experience"
                className="block text-sm font-semibold text-[#1C1917]"
              >
                3. Years of Experience <span className="text-red-600">*</span>
              </label>
              <select
                id="rf-experience"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                disabled={isLoading}
                className="mt-2 w-full rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1917] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60 sm:max-w-xs"
              >
                {EXPERIENCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Preferences & Specifics */}
            <div>
              <label
                htmlFor="rf-preferences"
                className="block text-sm font-semibold text-[#1C1917]"
              >
                4. Preferences &amp; Specifics{" "}
                <span className="text-xs font-normal text-[#57534E]">
                  (optional)
                </span>
              </label>
              <textarea
                id="rf-preferences"
                rows={3}
                value={preferences}
                onChange={(e) => setPreferences(e.target.value)}
                placeholder="e.g. Remote-friendly startup, focused on AI/ML, strong mentorship..."
                disabled={isLoading}
                className="mt-2 w-full resize-y rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#57534E]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20 disabled:opacity-60"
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

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 py-3 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {isLoading
                ? "Finding Best Roles & Companies..."
                : "Find Best Roles & Companies"}
            </button>
          </motion.form>
        ) : (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#57534E]">
                  Matches for{" "}
                  <span className="font-semibold text-[#1C1917]">{domain}</span>{" "}
                  &middot; {experience}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAFAF9]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Edit Inputs / Start Over
              </button>
            </div>

            {/* Best-Fit Roles */}
            <section className="space-y-4">
              <h2 className="text-lg font-bold tracking-tight text-[#1C1917]">
                Best-Fit Roles
              </h2>
              <div className="space-y-4">
                {result.roles.map((role, idx) => (
                  <article
                    key={`${role.title}-${idx}`}
                    className="rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] font-mono text-xs font-bold text-[#059669]">
                          #{idx + 1}
                        </span>
                        <h3 className="text-base font-bold text-[#1C1917] sm:text-lg">
                          {role.title}
                        </h3>
                      </div>

                      <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 font-mono text-xs font-bold text-[#059669]">
                        {role.fit_score}% fit
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
                      {role.why_it_fits}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {role.skills_to_highlight.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-[#ECFDF5] px-2.5 py-1 font-mono text-[11px] font-medium text-[#059669]"
                        >
                          ✓ {skill}
                        </span>
                      ))}
                      {role.skills_to_add.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md border border-[#E7E5E4] bg-[#FAFAF9] px-2.5 py-1 font-mono text-[11px] font-medium text-[#57534E]"
                        >
                          + {skill}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 border-t border-[#E7E5E4] pt-3">
                      <Link
                        href={`/analyze?role=${encodeURIComponent(role.title)}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] hover:opacity-80"
                      >
                        Analyze Resume for This Role
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Companies to Target */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#059669]" />
                <h2 className="text-lg font-bold tracking-tight text-[#1C1917]">
                  Companies to Target
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {result.companies.map((company, idx) => {
                  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(
                    `${company.name} ${topRoleTitle} careers`
                  )}`;
                  return (
                    <article
                      key={`${company.name}-${idx}`}
                      className="flex flex-col justify-between rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#1C1917]">
                            {company.name}
                          </h3>
                          <span className="shrink-0 rounded-full border border-[#E7E5E4] bg-[#FAFAF9] px-2 py-0.5 font-mono text-[10px] font-medium text-[#57534E]">
                            {company.category}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
                          {company.why_consider}
                        </p>
                        <p className="mt-2 text-[11px] text-[#57534E]/80">
                          {company.careers_hint}
                        </p>
                      </div>

                      <a
                        href={searchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] hover:opacity-80"
                      >
                        Search Jobs
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </article>
                  );
                })}
              </div>

              <p className="rounded-xl border border-[#E7E5E4] bg-[#FAFAF9] px-4 py-3 text-xs text-[#57534E]">
                Company suggestions are based on typical hiring patterns—check
                each company&apos;s official careers page for currently open
                listings.
              </p>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading skeleton */}
      {isLoading && (
        <div
          aria-busy="true"
          className="space-y-4 rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6 animate-pulse"
        >
          <div className="h-4 w-44 rounded bg-[#E7E5E4]" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="h-24 rounded-xl bg-[#FAFAF9] border border-[#E7E5E4]" />
            <div className="h-24 rounded-xl bg-[#FAFAF9] border border-[#E7E5E4]" />
          </div>
        </div>
      )}
    </div>
  );
}
