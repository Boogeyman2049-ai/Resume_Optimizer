import { RoleFinder } from "@/components/role-finder";

export default function BuildPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#059669]">
          Role Finder
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
          Role &amp; Company Matcher
        </h1>
        <p className="mt-1.5 text-sm text-[#57534E]">
          Share your skills, domain, and experience to discover best-fit job
          roles and notable companies to target.
        </p>
      </div>

      <RoleFinder />
    </div>
  );
}
