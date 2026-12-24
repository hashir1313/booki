import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 text-center">
      <div className="max-w-sm rounded-2xl border border-border-hairline bg-surface p-6">
        <p className="font-mono text-xs font-semibold text-ink-muted">404</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The page or booking link you opened does not exist.
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-surface hover:opacity-92"
          >
            Book a console
          </Link>
          <Link
            href="/booking"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-border-hairline px-4 text-sm font-medium text-ink hover:border-ink"
          >
            Find booking
          </Link>
        </div>
      </div>
    </div>
  );
}
