import {
  ArrowRight,
  AudioLines,
  CircleGauge,
  MapPinned,
  Route,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";

const capabilities = [
  {
    icon: CircleGauge,
    title: "Triage the surge",
    description:
      "Turn unstructured homeowner reports into a manager-ready priority queue.",
  },
  {
    icon: MapPinned,
    title: "See demand clearly",
    description:
      "Review synthetic storm demand across the hardcoded Pearland–Manvel response zone.",
  },
  {
    icon: Route,
    title: "Build a response plan",
    description:
      "Recommend explainable inspection assignments around urgency, fit, and travel.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand)]">
            Apple Storm Command
          </p>
          <p className="mt-1 text-sm font-semibold text-[var(--ink)]">
            Admin demonstration
          </p>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-[var(--line)] bg-white px-3 py-2 text-xs font-medium text-[var(--ink-muted)] shadow-sm sm:flex">
          Gauge Capital
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-7xl gap-12 px-6 pb-18 pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-10 lg:pb-24 lg:pt-16">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white/90 px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)] shadow-sm">
              <ShieldCheck className="size-3.5 text-[var(--success)]" />
              Preliminary decision support for storm operations
            </div>
            <h1 className="max-w-3xl text-5xl font-semibold tracking-[-0.055em] text-[var(--ink)] sm:text-6xl lg:text-[4.5rem] lg:leading-[0.98]">
              A command center for{" "}
              <span className="text-[var(--brand)]">storm operations.</span>
            </h1>
            <p className="mt-7 max-w-2xl text-lg leading-8 text-[var(--ink-muted)]">
              This admin demo shows how a concentrated surge of homeowner
              requests becomes a prioritized, geographically organized
              inspection plan.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/dashboard"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--charcoal)] px-5 text-sm font-semibold text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-black"
              >
                Open manager command center
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/request"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-5 text-sm font-semibold text-[var(--ink)] shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--brand)]"
              >
                <AudioLines className="size-4 text-[var(--brand)]" />
                Customer Intake Portal
              </Link>
            </div>
            <Link
              href="/status"
              className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-4 text-sm font-semibold text-[var(--ink)] shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--brand)] sm:mt-4"
            >
              Request tracking status
              <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-8 -z-10 rounded-full bg-[radial-gradient(circle,rgba(200,52,46,0.14),transparent_65%)] blur-2xl"
            />
            <div className="surface-card overflow-hidden rounded-[1.4rem] border-white/80 bg-[var(--charcoal)] p-3 text-white shadow-2xl shadow-black/15">
              <div className="rounded-[1rem] border border-white/10 bg-[#282c29] p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.2em] text-white/45 uppercase">
                      Pearland–Manvel storm desk
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      Response posture
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/15 bg-emerald-300/10 px-3 py-1.5 text-xs text-emerald-100">
                    <span className="size-1.5 rounded-full bg-emerald-300" />
                    Active
                  </span>
                </div>
                <div className="mt-8 grid grid-cols-3 gap-3">
                  {[
                    ["90", "Requests"],
                    ["15", "High priority"],
                    ["6", "Inspectors"],
                  ].map(([value, label]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-white/8 bg-white/[0.045] p-4"
                    >
                      <p className="numeric text-2xl font-semibold">{value}</p>
                      <p className="mt-1 text-[11px] text-white/45">{label}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl border border-white/8 bg-white/[0.035] p-4">
                  <div className="mb-3 flex items-center justify-between text-xs">
                    <span className="font-medium text-white/70">
                      Queue readiness
                    </span>
                    <span className="numeric text-white/45">
                      84 / 90 eligible
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/8">
                    <div className="h-full w-4/5 rounded-full bg-[var(--brand)]" />
                  </div>
                  <div className="mt-5 flex items-start gap-3 rounded-lg bg-white/[0.045] p-3">
                    <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--brand)]/20">
                      <AudioLines className="size-3.5 text-[#ff8f87]" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold">
                        Realtime voice intake ready
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-white/45">
                        Conversational collection with editable form values.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-[var(--line)] bg-white/60">
          <div className="mx-auto grid w-full max-w-7xl gap-4 px-6 py-8 md:grid-cols-3 lg:px-10">
            {capabilities.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm"
              >
                <div className="grid size-9 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Icon className="size-4.5" />
                </div>
                <h2 className="mt-4 font-semibold tracking-[-0.02em]">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-[var(--ink-muted)]">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
