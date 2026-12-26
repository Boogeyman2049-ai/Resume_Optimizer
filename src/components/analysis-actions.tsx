"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Printer, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function AnalysisActions({ analysisId }: { analysisId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePrint = () => {
    window.print();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase
        .from("analyses")
        .delete()
        .eq("id", analysisId);

      if (deleteError) {
        setError("Could not delete this report. Please try again.");
        setDeleting(false);
        return;
      }

      router.push("/history");
      router.refresh();
    } catch {
      setError("Network error while deleting. Please try again.");
      setDeleting(false);
    }
  };

  return (
    <div className="print:hidden flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FAFAF9]"
        >
          <Printer className="h-3.5 w-3.5" />
          Save as PDF
        </button>

        {!confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5">
            <span className="text-xs font-medium text-rose-700">Delete?</span>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting && <Loader2 className="h-3 w-3 animate-spin" />}
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={deleting}
              className="rounded-lg px-2 py-1 text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
