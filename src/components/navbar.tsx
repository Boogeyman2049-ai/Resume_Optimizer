"use client";

import Link from "next/link";
import { FileCheck2 } from "lucide-react";

export function Navbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#E7E5E4] bg-[#FAFAF9]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2 text-[#1C1917] transition-opacity hover:opacity-80"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#059669] text-white">
            <FileCheck2 className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="text-base font-bold tracking-tight sm:text-lg">
            Resume Optimizer
          </span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-8 text-sm font-medium text-[#57534E] md:flex"
        >
          <a
            href="#preview"
            className="transition-colors hover:text-[#1C1917]"
          >
            Preview
          </a>
          <a
            href="#how-it-works"
            className="transition-colors hover:text-[#1C1917]"
          >
            How It Works
          </a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#E7E5E4]/50 hover:text-[#1C1917]"
          >
            Sign In
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-[#059669] px-3.5 py-2 text-sm font-semibold text-white transition-transform hover:opacity-95 active:scale-[0.98] sm:px-4"
          >
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}
