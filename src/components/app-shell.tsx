"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileCheck2,
  History,
  LayoutDashboard,
  LogOut,
  Sparkles,
  Wand2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AppShellProps {
  children: ReactNode;
  userEmail: string;
  userName: string;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/analyze", label: "New Scan", icon: Sparkles },
  { href: "/build", label: "Build from Scratch", icon: Wand2 },
  { href: "/history", label: "History", icon: History },
];

export function AppShell({ children, userEmail, userName }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const displayName = userName.trim() || userEmail.split("@")[0] || "Account";

  return (
    <div className="flex min-h-screen bg-[#FAFAF9] text-[#1C1917]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E7E5E4] bg-[#FFFFFF] md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#E7E5E4] px-6">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#059669] text-white">
              <FileCheck2 className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="text-base font-bold tracking-tight">
              Resume Optimizer
            </span>
          </Link>
        </div>

        <nav
          aria-label="App navigation"
          className="flex-1 space-y-1 px-3 py-4"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#ECFDF5] text-[#059669]"
                    : "text-[#57534E] hover:bg-[#FAFAF9] hover:text-[#1C1917]"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={2} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#E7E5E4] p-4">
          <div className="mb-3 rounded-xl bg-[#FAFAF9] px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-[#1C1917]">
              {displayName}
            </p>
            <p className="truncate text-xs text-[#57534E]">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#FAFAF9] hover:text-[#1C1917]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[#E7E5E4] bg-[#FFFFFF]/95 px-4 backdrop-blur-md md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#059669] text-white">
              <FileCheck2 className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            <span className="text-sm font-bold tracking-tight">
              Resume Optimizer
            </span>
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E5E4] px-2.5 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:text-[#1C1917]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-10 lg:px-8">
          {children}
        </main>

        {/* Mobile bottom nav */}
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-[#E7E5E4] bg-[#FFFFFF]/95 backdrop-blur-md md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                  active ? "text-[#059669]" : "text-[#57534E]"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={2} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
