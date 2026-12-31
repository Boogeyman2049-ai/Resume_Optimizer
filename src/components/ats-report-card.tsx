import { AlertTriangle, CheckCircle2, FileSearch, XCircle } from "lucide-react";
import type { AtsReport, AtsStatus } from "@/lib/ats-check";

function getStatusBadge(status: AtsStatus) {
  if (status === "pass") {
    return {
      label: "Pass",
      className: "bg-[#ECFDF5] text-[#059669]",
      icon: CheckCircle2,
      iconClass: "text-[#059669]",
    };
  }
  if (status === "warning") {
    return {
      label: "Warning",
      className: "bg-amber-50 text-amber-700",
      icon: AlertTriangle,
      iconClass: "text-amber-600",
    };
  }
  return {
    label: "Fail",
    className: "bg-rose-50 text-rose-700",
    icon: XCircle,
    iconClass: "text-rose-600",
  };
}

export function AtsReportCard({ report }: { report: AtsReport }) {
  const overall = getStatusBadge(report.overallStatus);

  return (
    <section className="print:hidden rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E5E4] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
            <FileSearch className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">
              ATS Format &amp; Template Check
            </h2>
            <p className="font-mono text-[11px] text-[#57534E]">
              {report.fileType.toUpperCase()} &middot; {report.layoutType}
              {report.pageCount !== null
                ? ` · ${report.pageCount} page${report.pageCount === 1 ? "" : "s"}`
                : ""}
              {report.fontSizeRange !== "Unknown"
                ? ` · ${report.fontSizeRange}`
                : ""}
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${overall.className}`}
        >
          {overall.label}
        </span>
      </div>

      <ul className="mt-4 divide-y divide-[#E7E5E4]">
        {report.checks.map((item) => {
          const badge = getStatusBadge(item.status);
          const Icon = badge.icon;
          return (
            <li
              key={item.label}
              className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${badge.iconClass}`} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1917]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">
                    {item.detail}
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
