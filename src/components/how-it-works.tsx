"use client";

import { motion } from "framer-motion";
import { ClipboardList, Sparkles, Upload } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Upload Resume",
    description:
      "Drop your PDF or DOCX resume (up to 5 MB). We extract the text cleanly without breaking your structure.",
    icon: Upload,
  },
  {
    number: "02",
    title: "Paste Job Description",
    description:
      "Add the target role you want to apply for so our matching engine can map required skills, tools, and phrasing.",
    icon: ClipboardList,
  },
  {
    number: "03",
    title: "Get Score & Rewrites",
    description:
      "See your instant match percentage, uncover missing keywords, and copy stronger, truthful bullet-point rewrites.",
    icon: Sparkles,
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="border-t border-[#E7E5E4] bg-[#FFFFFF] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
            How It Works
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
            From generic draft to tailored application in three steps
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#57534E]">
            Built to keep your editing fast, grounded, and ATS-friendly—without
            fabricating experience.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.article
                key={step.number}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: "some" }}
                transition={{
                  duration: 0.45,
                  delay: index * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex flex-col rounded-2xl border border-[#E7E5E4] bg-[#FAFAF9] p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#57534E]">
                    {step.number}
                  </span>
                </div>

                <h3 className="mt-5 text-lg font-semibold text-[#1C1917]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                  {step.description}
                </p>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
