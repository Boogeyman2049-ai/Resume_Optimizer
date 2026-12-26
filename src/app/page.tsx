import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { HeroPreviewCard } from "@/components/hero-preview-card";
import { HowItWorks } from "@/components/how-it-works";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF9] text-[#1C1917]">
      <Navbar />

      <main className="flex-1">
        {/* Hero section */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E7E5E4] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#059669]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                AI Resume Optimization & Job Matching
              </div>

              <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight text-[#1C1917] sm:text-5xl sm:leading-[1.1]">
                Tailor every resume to the job you actually want.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#57534E] sm:text-lg">
                Compare your resume against any job description, uncover missing
                skills instantly, and rewrite weak bullet points with AI—without
                fabricating experience.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 py-3 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
                >
                  Start Optimizing Free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-6 py-3 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#E7E5E4]/40"
                >
                  See How It Works
                </a>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#57534E]">
                <span className="font-mono">PDF &amp; DOCX ≤ 5 MB</span>
                <span>•</span>
                <span className="font-mono">Instant Match %</span>
                <span>•</span>
                <span>Private &amp; Secure</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroPreviewCard />
            </div>
          </div>
        </section>

        {/* How It Works */}
        <HowItWorks />
      </main>

      {/* Minimal footer */}
      <footer className="border-t border-[#E7E5E4] bg-[#FAFAF9] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#57534E] sm:flex-row sm:px-6 lg:px-8">
          <p className="font-medium text-[#1C1917]">
            Resume Optimizer{" "}
            <span className="font-normal text-[#57534E]">
              — Resume Optimisation &amp; Job Application Matching Assistant
            </span>
          </p>
          <p>&copy; 2026 Resume Optimizer. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
