import { BuildWizard } from "@/components/build-wizard";

export default function BuildPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
          Build from Scratch
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
          Create a Resume from Scratch
        </h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Answer a quick adaptive skills &amp; work-style assessment to discover
          your top 3 best-fit roles and generate a tailored, ATS-friendly
          resume.
        </p>
      </div>

      <BuildWizard />
    </div>
  );
}
