"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, ExternalLink, LogOut, Settings } from "lucide-react";

export function AdminNav({
  shopName,
  username,
}: {
  shopName: string;
  username: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border-hairline bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-5">
          <Link
            href="/admin"
            className="font-display text-base font-bold tracking-tight text-ink sm:text-lg"
          >
            {shopName}{" "}
            <span className="font-sans text-xs font-medium text-ink-muted">
              Counter
            </span>
          </Link>

          <nav aria-label="Admin navigation" className="flex items-center gap-1">
            <Link
              href="/admin"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                pathname === "/admin"
                  ? "bg-ink text-surface"
                  : "text-ink-muted hover:bg-canvas hover:text-ink"
              }`}
            >
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              Schedule
            </Link>
            <Link
              href="/admin/settings"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
                pathname.startsWith("/admin/settings")
                  ? "bg-ink text-surface"
                  : "text-ink-muted hover:bg-canvas hover:text-ink"
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              Settings
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-canvas/50 px-3 text-xs font-medium text-ink hover:border-ink"
          >
            Public page
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <span className="hidden text-xs text-ink-muted sm:inline">
            {username}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline px-3 text-xs font-medium text-ink-muted hover:border-ink hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
