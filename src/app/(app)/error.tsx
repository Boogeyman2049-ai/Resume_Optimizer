"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-red-600">
        <AlertCircle className="h-6 w-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-[#1C1917]">
        Something went wrong loading this page
      </h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-[#57534E]">
        Please try refreshing this view. If the issue persists, check your
        connection or sign in again.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98]"
      >
        <RotateCcw className="h-4 w-4" />
        Try Again
      </button>
    </div>
  );
}
