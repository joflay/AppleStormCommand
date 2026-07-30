"use client";

import { AlertTriangle, Database, RotateCcw } from "lucide-react";

import { StormCommandMark } from "@/components/brand/storm-command-mark";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-screen place-items-center px-6 py-16">
      <section className="surface-card w-full max-w-lg p-7">
        <StormCommandMark />
        <div className="mt-8 grid size-11 place-items-center rounded-xl bg-amber-50 text-amber-700">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em]">
          Command data is unavailable
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--ink-muted)]">
          The manager interface could not load the PostgreSQL storm scenario.
          Confirm the required environment variables, then run the migration
          and seed commands.
        </p>
        <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-4 font-mono text-xs leading-6 text-[var(--ink-muted)]">
          <p className="flex items-center gap-2">
            <Database className="size-3.5" />
            npm run db:migrate
          </p>
          <p className="pl-5.5">npm run db:seed</p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--charcoal)] px-4 text-sm font-semibold text-white"
        >
          <RotateCcw className="size-4" />
          Try again
        </button>
      </section>
    </main>
  );
}
