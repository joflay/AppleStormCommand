"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Droplets,
  FileQuestion,
  Home,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { StormCommandMark } from "@/components/brand/storm-command-mark";
import { SiteFooter } from "@/components/site-footer";
import {
  getCustomerPriorityPresentation,
  getCustomerProgressSteps,
  type CustomerRequestStatus,
} from "@/lib/customer/types";
import { cn } from "@/lib/utils";

const SERVICE_TIME_ZONE = "America/Chicago";

const claimStatusLabels = {
  not_opened: "Not opened",
  opened: "Opened",
  adjuster_visit_scheduled: "Adjuster visit scheduled",
  coverage_decision_pending: "Coverage decision pending",
  approved: "Approved",
} as const;

const recommendedActionLabels = {
  emergency_tarping_review: "Temporary-protection assessment",
  priority_inspection: "Priority inspection review",
  standard_inspection: "Professional inspection review",
  request_more_information: "Information follow-up",
} as const;

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: SERVICE_TIME_ZONE,
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatShortDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: SERVICE_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function priorityToneClasses(tone: "urgent" | "standard" | "routine") {
  if (tone === "urgent") {
    return {
      panel: "border-orange-200 bg-orange-50 text-orange-950",
      pill: "bg-orange-100 text-orange-900",
      dot: "bg-orange-500",
    };
  }

  if (tone === "routine") {
    return {
      panel: "border-stone-200 bg-stone-50 text-stone-900",
      pill: "bg-stone-200 text-stone-800",
      dot: "bg-stone-500",
    };
  }

  return {
    panel: "border-slate-200 bg-slate-50 text-slate-900",
    pill: "bg-slate-200 text-slate-800",
    dot: "bg-slate-500",
  };
}

function communicationLabel(value: CustomerRequestStatus["preferredCommunication"]) {
  return value === "phone" ? "phone" : value === "text" ? "text" : "email";
}

function ProgressSteps({ status }: { status: CustomerRequestStatus }) {
  const steps = getCustomerProgressSteps({
    stage: status.stage,
    hasAppointment: Boolean(status.appointment),
  });

  return (
    <ol className="space-y-0">
      {steps.map((step, index) => {
        const complete = step.state === "complete";
        const active = step.state === "active";

        return (
          <li key={step.id} className="relative flex gap-3 pb-5 last:pb-0">
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-[13px] top-7 h-[calc(100%-8px)] w-px",
                  complete ? "bg-emerald-200" : "bg-[var(--line)]",
                )}
              />
            ) : null}
            <span
              className={cn(
                "z-10 grid size-7 shrink-0 place-items-center rounded-full border text-[10px] font-bold",
                complete && "border-emerald-200 bg-emerald-50 text-emerald-700",
                active && "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]",
                !complete &&
                  !active &&
                  "border-[var(--line)] bg-white text-[var(--ink-muted)]",
              )}
            >
              {complete ? <Check className="size-3.5" /> : index + 1}
            </span>
            <div className="min-w-0 pt-0.5">
              <p
                className={cn(
                  "text-sm font-semibold",
                  !complete && !active && "text-[var(--ink-muted)]",
                )}
              >
                {step.title}
              </p>
              <p className="mt-1 text-xs leading-5 text-[var(--ink-muted)]">
                {step.detail}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function AppointmentCard({ status }: { status: CustomerRequestStatus }) {
  if (status.appointment) {
    const completed = status.appointment.status === "completed";

    return (
      <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/50">
        <div className="flex items-start gap-3 border-b border-emerald-100 bg-white/70 px-5 py-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
            <CalendarCheck2 className="size-4.5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700">
              {completed ? "Inspection completed" : "Appointment confirmed"}
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.025em]">
              {completed ? "Your inspection is complete" : "Your inspection time"}
            </h2>
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-800/70">
              {completed ? "Completed" : "Scheduled for"}
            </p>
            <p className="mt-1 text-sm font-semibold leading-6">
              {formatDateTime(status.appointment.startAt)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-800/70">
              Assigned professional
            </p>
            <p className="mt-1 text-sm font-semibold leading-6">
              {status.appointment.inspectorName}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-[var(--brand)] shadow-sm">
          <CalendarClock className="size-4.5" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--brand)]">
            Appointment status
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-[-0.025em]">
            Scheduling is not confirmed yet
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--ink-muted)]">
            A time will appear here only after a manager approves an inspection
            assignment. Your listed availability is shown below.
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {status.availabilityWindows.map((window) => (
          <div
            key={window.id}
            className="rounded-xl border border-[var(--line)] bg-white p-3"
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
              {window.label}
            </p>
            <p className="mt-1 text-xs font-semibold leading-5">
              {formatShortDateTime(window.startAt)} – {formatShortDateTime(window.endAt)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function RequestStatusView({
  status,
  onLookupAnother,
}: {
  status: CustomerRequestStatus;
  onLookupAnother: () => void;
}) {
  const priority = getCustomerPriorityPresentation(status.analysis.urgency);
  const tone = priorityToneClasses(priority.tone);
  const workItems = useMemo(
    () => [
      {
        icon:
          status.analysis.recommendedNextAction ===
          "emergency_tarping_review"
            ? ShieldAlert
            : ClipboardList,
        label: recommendedActionLabels[status.analysis.recommendedNextAction],
        detail:
          status.analysis.recommendedNextAction === "emergency_tarping_review"
            ? "A professional can review whether temporary protection is appropriate after manager review."
            : "A professional review remains required before any diagnosis, repair decision, or insurance determination.",
      },
      ...(status.analysis.missingInformation.length > 0
        ? [
            {
              icon: FileQuestion,
              label: "Information follow-up",
              detail:
                "A team member may need the remaining details before scheduling can continue.",
            },
          ]
        : []),
      ...(status.appointment
        ? [
            {
              icon: CalendarCheck2,
              label: "Manager-approved inspection",
              detail: `Scheduled ${formatDateTime(status.appointment.startAt)}.`,
            },
          ]
        : []),
    ],
    [status],
  );

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
      <button
        type="button"
        onClick={onLookupAnother}
        className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-[var(--ink-muted)] transition hover:bg-white hover:text-[var(--ink)]"
      >
        <ArrowLeft className="size-3.5" />
        Look up another request
      </button>

      <section className="overflow-hidden rounded-[1.35rem] border border-white/20 bg-[var(--charcoal)] text-white shadow-2xl shadow-slate-950/10">
        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.13em] text-white/50">
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-white/75">
                {status.confirmationNumber}
              </span>
              <span>Homeowner request dashboard</span>
            </div>
            <h1 className="mt-5 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Hi {status.homeownerFirstName}, here&apos;s your storm-request
              status.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/65">
              {status.analysis.customerConfirmation}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.055] p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/45">
              Property
            </p>
            <p className="mt-2 flex items-start gap-2 text-sm font-semibold leading-5">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-[#ff938d]" />
              <span>
                {status.streetAddress}, {status.city}, {status.state} {status.zipCode}
              </span>
            </p>
            <p className="mt-3 text-xs text-white/45">{status.neighborhood}</p>
          </div>
        </div>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <article className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
              <Sparkles className="size-4.5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--brand)]">
                Current priority
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em]">
                A clear rating for your key work
              </h2>
            </div>
          </div>
          <div className={cn("mt-5 rounded-2xl border p-4", tone.panel)}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold", tone.pill)}>
                <span className={cn("size-1.5 rounded-full", tone.dot)} />
                {priority.label}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] opacity-60">
                Preliminary triage
              </span>
            </div>
            <p className="mt-3 text-sm leading-6">{priority.description}</p>
            {status.analysis.urgencyReasons.length > 0 ? (
              <ul className="mt-4 space-y-2 border-t border-current/10 pt-4 text-xs leading-5">
                {status.analysis.urgencyReasons.slice(0, 3).map((reason) => (
                  <li key={reason} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 opacity-75" />
                    {reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <p className="mt-4 text-xs leading-5 text-[var(--ink-muted)]">
            This priority rating helps sequence operations work. It is not a
            diagnosis, repair authorization, insurance decision, or appointment guarantee.
          </p>
        </article>

        <article className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
              <Clock3 className="size-4.5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Request progress
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em]">
                What happens next
              </h2>
            </div>
          </div>
          <div className="mt-5">
            <ProgressSteps status={status} />
          </div>
        </article>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <AppointmentCard status={status} />

        <article className="surface-card p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">
              <MessageCircle className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Communication
              </p>
              <h2 className="mt-1 text-lg font-semibold tracking-[-0.025em]">
                How we&apos;ll follow up
              </h2>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-[var(--ink-muted)]">
            The storm desk will use your requested {communicationLabel(status.preferredCommunication)} method for operational follow-up.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                Claim status
              </p>
              <p className="mt-1 text-xs font-semibold">
                {claimStatusLabels[status.claimStatus]}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-muted)] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                Last updated
              </p>
              <p className="mt-1 text-xs font-semibold">
                {formatShortDateTime(status.updatedAt)}
              </p>
            </div>
          </div>
        </article>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
        <article className="surface-card overflow-hidden">
          <header className="border-b border-[var(--line)] bg-[var(--surface-muted)] px-5 py-4 sm:px-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--brand)]">
              Key work in your request
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em]">
              Reviewed work items
            </h2>
          </header>
          <div className="divide-y divide-[var(--line)]">
            {workItems.map(({ icon: Icon, label, detail }) => (
              <div key={label} className="flex gap-3 px-5 py-4 sm:px-6">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">{label}</p>
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", tone.pill)}>
                      {priority.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[var(--ink-muted)]">
                    {detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
              <Droplets className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Your report
              </p>
              <h2 className="mt-1 text-lg font-semibold tracking-[-0.025em]">
                Preliminary intake summary
              </h2>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6">{status.analysis.summary}</p>
          {status.analysis.detectedIssues.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {status.analysis.detectedIssues.slice(0, 4).map((issue) => (
                <li key={issue} className="flex items-start gap-2 text-xs leading-5 text-[var(--ink-muted)]">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                  {issue}
                </li>
              ))}
            </ul>
          ) : null}
          {status.analysis.followUpQuestions.length > 0 ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                Follow-up may be needed
              </p>
              <p className="mt-1 text-xs leading-5 text-amber-900">
                {status.analysis.followUpQuestions[0]}
              </p>
            </div>
          ) : null}
        </article>
      </section>

      <aside className="mt-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-950 sm:p-5">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-sm font-semibold">Keep safety first</p>
          <p className="mt-1 text-xs leading-5 text-red-800">
            Do not climb onto your roof or enter an unsafe area. If there is immediate danger, leave the area and contact emergency services or the appropriate utility. This prototype does not dispatch emergency services.
          </p>
        </div>
      </aside>
    </main>
  );
}

function LookupView({
  onFound,
}: {
  onFound: (status: CustomerRequestStatus) => void;
}) {
  const [confirmationNumber, setConfirmationNumber] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function lookupRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/customer-requests/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmationNumber, email }),
      });
      const payload = (await response.json()) as CustomerRequestStatus & {
        error?: string;
      };

      if (!response.ok || payload.error) {
        throw new Error(payload.error ?? "Your request could not be found.");
      }

      onFound(payload);
    } catch (lookupError) {
      setError(
        lookupError instanceof Error
          ? lookupError.message
          : "Your request could not be found. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-10 sm:px-8 sm:py-16">
      <section className="grid w-full overflow-hidden rounded-[1.5rem] border border-[var(--line)] bg-white shadow-xl shadow-slate-950/5 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="bg-[var(--charcoal)] p-7 text-white sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/65">
            <span className="size-1.5 rounded-full bg-emerald-300" />
            Homeowner portal
          </div>
          <h1 className="mt-7 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
            Track your storm request in one place.
          </h1>
          <p className="mt-5 max-w-md text-sm leading-6 text-white/65">
            See a safe, clear view of your request&apos;s priority, progress, and any manager-approved inspection appointment.
          </p>
          <div className="mt-10 space-y-4">
            {[
              [ShieldAlert, "Priority explained", "Understand how reported conditions are being prioritized."],
              [CalendarClock, "Scheduling status", "See an inspection time only after manager approval."],
              [MessageCircle, "Clear next step", "Know when the team may need more information."],
            ].map(([Icon, title, detail]) => {
              const FeatureIcon = Icon as typeof ShieldAlert;

              return (
                <div key={String(title)} className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-[#ff9b94]">
                    <FeatureIcon className="size-3.5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{String(title)}</p>
                    <p className="mt-1 text-xs leading-5 text-white/50">{String(detail)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-7 sm:p-10">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--brand)]">
            Request lookup
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.045em]">
            Find your dashboard
          </h2>
          <p className="mt-3 text-sm leading-6 text-[var(--ink-muted)]">
            Enter the confirmation number and email from your storm-request receipt. Both are required to protect your request details.
          </p>
          <form className="mt-7 space-y-4" onSubmit={lookupRequest}>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">
                Confirmation number
              </span>
              <input
                required
                value={confirmationNumber}
                onChange={(event) => setConfirmationNumber(event.target.value)}
                placeholder="ASC-20260731-ABC123"
                autoCapitalize="characters"
                className="min-h-12 w-full rounded-xl border border-[var(--line-strong)] bg-white px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[var(--brand)] focus:ring-3 focus:ring-red-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">
                Email address
              </span>
              <input
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="min-h-12 w-full rounded-xl border border-[var(--line-strong)] bg-white px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[var(--brand)] focus:ring-3 focus:ring-red-100"
              />
            </label>
            {error ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-900">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--brand-dark)] disabled:opacity-60"
            >
              {loading ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
              {loading ? "Opening dashboard…" : "Open my request dashboard"}
            </button>
          </form>
          <div className="mt-6 border-t border-[var(--line)] pt-5">
            <Link href="/request" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--brand)]">
              <Phone className="size-3.5" />
              Need to submit a new storm request?
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export function CustomerDashboard() {
  const [status, setStatus] = useState<CustomerRequestStatus | null>(null);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--line)] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-17 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <StormCommandMark />
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-[var(--ink-muted)] transition hover:bg-slate-50 hover:text-[var(--ink)]"
          >
            <Home className="size-3.5" />
            Home
          </Link>
        </div>
      </header>
      {status ? (
        <RequestStatusView
          status={status}
          onLookupAnother={() => setStatus(null)}
        />
      ) : (
        <LookupView onFound={setStatus} />
      )}
      <SiteFooter />
    </div>
  );
}
