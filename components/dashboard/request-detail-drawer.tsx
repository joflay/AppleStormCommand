"use client";

import {
  AlertOctagon,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Droplets,
  FileQuestion,
  Images,
  LoaderCircle,
  LockKeyholeOpen,
  Mail,
  MapPin,
  MessageSquareWarning,
  Phone,
  ShieldAlert,
  UserRound,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";

import { StageBadge, UrgencyBadge } from "@/components/dashboard/status-badges";
import type { DashboardRequest } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";

const claimLabels = {
  not_opened: "Not opened",
  opened: "Opened",
  adjuster_visit_scheduled: "Adjuster visit scheduled",
  coverage_decision_pending: "Coverage decision pending",
  approved: "Approved",
} as const;

function formatDateTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function DetailSection({
  icon: Icon,
  title,
  children,
  className,
}: {
  icon: typeof UserRound;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-t border-[var(--line)] px-6 py-5", className)}>
      <div className="mb-3 flex items-center gap-2">
        <Icon className="size-4 text-[var(--ink-muted)]" />
        <h3 className="text-xs font-bold tracking-[0.08em] text-[var(--ink-muted)] uppercase">
          {title}
        </h3>
      </div>
      {children}
    </section>
  );
}

function IssueList({
  items,
  emptyLabel,
}: {
  items: string[];
  emptyLabel: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-[var(--ink-muted)]">{emptyLabel}</p>;
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-sm leading-5">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[var(--success)]" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function RequestDetailDrawer({
  request,
  timeZone,
  onClose,
  onChanged,
}: {
  request: DashboardRequest | null;
  timeZone: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [informationNote, setInformationNote] = useState("");
  const [actionPending, setActionPending] = useState<string | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (!request) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, request]);

  if (!request) {
    return null;
  }

  async function performReviewAction(input: {
    path: string;
    body: object;
    pendingKey: string;
    successMessage: string;
  }) {
    setActionError(null);
    setActionSuccess(null);
    setActionPending(input.pendingKey);

    try {
      const response = await fetch(input.path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.body),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(
          payload.error ?? "The manager review could not be saved.",
        );
      }

      setActionSuccess(input.successMessage);
      onChanged();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "The manager review could not be saved.",
      );
    } finally {
      setActionPending(null);
    }
  }

  return (
    <div className="fixed inset-0 z-[1000]">
      <button
        type="button"
        aria-label="Close request details"
        className="absolute inset-0 cursor-default bg-black/25 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-drawer-title"
        className="absolute inset-y-0 right-0 flex w-full max-w-[620px] flex-col overflow-hidden border-l border-[var(--line)] bg-white shadow-2xl"
      >
        <header className="shrink-0 border-b border-[var(--line)] bg-white px-6 pb-5 pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <UrgencyBadge urgency={request.analysis.urgency} />
                <StageBadge stage={request.stage} />
              </div>
              <p className="mt-4 text-xs font-semibold tracking-[0.12em] text-[var(--brand)] uppercase">
                {request.confirmationNumber}
              </p>
              <h2
                id="request-drawer-title"
                className="mt-1 text-2xl font-semibold tracking-[-0.03em]"
              >
                {request.fullName}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--ink-muted)]">
                <MapPin className="size-3.5" />
                {request.streetAddress}, {request.city}, {request.state}{" "}
                {request.zipCode}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-white text-[var(--ink-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
              aria-label="Close request details"
            >
              <X className="size-4.5" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {actionError || actionSuccess ? (
            <div
              className={cn(
                "mx-5 mt-5 rounded-xl border px-4 py-3 text-sm",
                actionError
                  ? "border-red-200 bg-red-50 text-red-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900",
              )}
            >
              {actionError ?? actionSuccess}
            </div>
          ) : null}

          <DetailSection icon={UserRound} title="Customer & property">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <a
                href={`tel:${request.phone}`}
                className="flex items-center gap-2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <Phone className="size-3.5" />
                {request.phone}
              </a>
              <a
                href={`mailto:${request.email}`}
                className="flex min-w-0 items-center gap-2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <Mail className="size-3.5 shrink-0" />
                <span className="truncate">{request.email}</span>
              </a>
              <p className="flex items-center gap-2 text-[var(--ink-muted)]">
                <Building2 className="size-3.5" />
                <span className="capitalize">{request.propertyType}</span>
              </p>
              <p className="flex items-center gap-2 text-[var(--ink-muted)]">
                <MapPin className="size-3.5" />
                {request.neighborhood}
              </p>
            </div>
          </DetailSection>

          <DetailSection icon={ClipboardList} title="Homeowner report">
            <blockquote className="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-4 text-sm leading-6 text-[var(--ink)]">
              “{request.description}”
            </blockquote>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {[
                [
                  "Active leak",
                  request.activeInteriorWaterIntrusion,
                  Droplets,
                ],
                [
                  "Missing shingles",
                  request.missingOrDisplacedShingles,
                  Building2,
                ],
                [
                  "Tree / structure",
                  request.treeOrStructuralImpact,
                  AlertOctagon,
                ],
              ].map(([label, value, Icon]) => {
                const ConditionIcon = Icon as typeof Droplets;
                return (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-[var(--line)] p-3"
                  >
                    <ConditionIcon className="size-3.5 text-[var(--ink-muted)]" />
                    <p className="mt-2 text-[10px] font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                      {String(label)}
                    </p>
                    <p className="mt-1 text-sm font-semibold capitalize">
                      {String(value)}
                    </p>
                  </div>
                );
              })}
            </div>
          </DetailSection>

          <DetailSection icon={Images} title="Homeowner photos">
            {request.photos.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {request.photos.map((photo) => (
                    <a
                      key={photo.id}
                      href={`/api/request-photos/${photo.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-muted)]"
                    >
                      <Image
                        src={`/api/request-photos/${photo.id}`}
                        alt={photo.altText}
                        width={320}
                        height={220}
                        unoptimized
                        className="h-36 w-full object-cover"
                      />
                      <div className="px-3 py-2">
                        <p className="truncate text-xs font-semibold">
                          {photo.fileName}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                          {(photo.byteSize / 1_048_576).toFixed(1)} MB
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
                <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-[11px] leading-5 text-slate-600">
                  Stored in PostgreSQL for manager review. These images were
                  not sent to or interpreted by OpenAI.
                </p>
              </>
            ) : (
              <p className="text-sm text-[var(--ink-muted)]">
                No homeowner photo was uploaded.
              </p>
            )}
          </DetailSection>

          <DetailSection icon={ShieldAlert} title="Preliminary AI triage">
            <p className="text-sm leading-6">{request.analysis.summary}</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--ink-muted)]">
                  Detected issues
                </p>
                <IssueList
                  items={request.analysis.detectedIssues}
                  emptyLabel="No issue extracted."
                />
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--ink-muted)]">
                  Urgency reasons
                </p>
                <IssueList
                  items={request.analysis.urgencyReasons}
                  emptyLabel="No urgency reason extracted."
                />
              </div>
            </div>
            <p className="mt-4 rounded-lg bg-[var(--brand-soft)] px-3 py-2 text-xs leading-5 text-[var(--brand-dark)]">
              Preliminary decision support only. This is not a roof diagnosis,
              repair authorization, or insurance coverage decision.
            </p>
          </DetailSection>

          <DetailSection
            icon={CalendarClock}
            title="Availability, zone owner & appointment"
          >
            <div className="space-y-2">
              {request.availabilityWindows.length > 0 ? (
                request.availabilityWindows.map((window) => (
                  <div
                    key={window.id}
                    className="flex items-start gap-3 rounded-xl border border-[var(--line)] p-3"
                  >
                    <Clock3 className="mt-0.5 size-4 shrink-0 text-[var(--info)]" />
                    <div>
                      <p className="text-sm font-semibold">{window.label}</p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        {formatDateTime(window.startAt, timeZone)}–{" "}
                        {new Intl.DateTimeFormat("en-US", {
                          timeZone,
                          hour: "numeric",
                          minute: "2-digit",
                        }).format(new Date(window.endAt))}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  No usable inspection window has been confirmed.
                </div>
              )}
            </div>
            {request.owner ? (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-3">
                  <span
                    className="grid size-9 place-items-center rounded-full text-xs font-bold text-white"
                    style={{ background: request.owner.inspectorColor }}
                  >
                    {request.owner.inspectorInitials}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      {request.owner.inspectorName}
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-800">
                      Primary owner for {request.neighborhood}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-5 text-emerald-900/80">
                  This call is automatically owned through its neighborhood
                  zone. Appointment approval is a separate manager decision.
                </p>
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-950">
                  {request.neighborhood} is unstaffed
                </p>
                <p className="mt-1 text-xs leading-5 text-amber-900/80">
                  Assign a primary inspector to the zone; this call will
                  inherit that owner automatically.
                </p>
              </div>
            )}
            {request.assignment && (
              <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                <div className="flex items-center gap-3">
                  <span
                    className="grid size-9 place-items-center rounded-full text-xs font-bold text-white"
                    style={{ background: request.assignment.inspectorColor }}
                  >
                    {request.assignment.inspectorInitials}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-blue-950">
                      {request.assignment.inspectorName}
                    </p>
                    <p className="mt-0.5 text-xs text-blue-800">
                      Approved appointment ·{" "}
                      {formatDateTime(request.assignment.startAt, timeZone)}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-5 text-blue-900/80">
                  {request.assignment.explanation}
                </p>
              </div>
            )}
          </DetailSection>

          <DetailSection icon={FileQuestion} title="Insurance & missing information">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Carrier</dt>
                <dd className="mt-1 font-semibold">
                  {request.insuranceCarrier || "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Claim stage</dt>
                <dd className="mt-1 font-semibold">
                  {claimLabels[request.claimStatus]}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">Claim number</dt>
                <dd className="mt-1 font-semibold">
                  {request.claimNumber || "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--ink-muted)]">
                  Preferred contact
                </dt>
                <dd className="mt-1 font-semibold capitalize">
                  {request.preferredCommunication}
                </dd>
              </div>
            </dl>
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-[var(--ink-muted)]">
                Missing information
              </p>
              <IssueList
                items={request.analysis.missingInformation}
                emptyLabel="No missing information identified."
              />
            </div>
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-[var(--ink-muted)]">
                Follow-up questions
              </p>
              <IssueList
                items={request.analysis.followUpQuestions}
                emptyLabel="No follow-up question identified."
              />
            </div>
          </DetailSection>

          <DetailSection icon={ClipboardList} title="Inspector briefing">
            <p className="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-4 text-sm leading-6">
              {request.analysis.inspectorBrief}
            </p>
          </DetailSection>

          <DetailSection
            icon={LockKeyholeOpen}
            title="Manager review controls"
          >
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--line)] p-4">
                <div className="flex items-start gap-3">
                  <MessageSquareWarning className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" />
                  <div>
                    <p className="text-sm font-semibold">
                      {request.essentialInformationComplete
                        ? "Information is planning-ready"
                        : "Additional information is required"}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[var(--ink-muted)]">
                      {request.essentialInformationComplete
                        ? "Move this request to the exception queue by documenting exactly what is still needed."
                        : "Mark complete only after the requested information has been reviewed."}
                    </p>
                  </div>
                </div>
                <textarea
                  value={informationNote}
                  onChange={(event) =>
                    setInformationNote(event.target.value)
                  }
                  rows={3}
                  maxLength={500}
                  placeholder={
                    request.essentialInformationComplete
                      ? "Required information and follow-up instruction…"
                      : "What was received and verified…"
                  }
                  className="mt-3 w-full resize-y rounded-xl border border-[var(--line-strong)] bg-white p-3 text-xs leading-5 outline-none focus:border-[var(--brand)]"
                />
                <button
                  type="button"
                  disabled={
                    informationNote.trim().length < 5 ||
                    actionPending !== null ||
                    (request.essentialInformationComplete &&
                      request.assignment !== null)
                  }
                  onClick={() =>
                    void performReviewAction({
                      path: `/api/requests/${request.id}/information-review`,
                      body: {
                        action: request.essentialInformationComplete
                          ? "require_information"
                          : "mark_complete",
                        note: informationNote,
                      },
                      pendingKey: "information",
                      successMessage: request.essentialInformationComplete
                        ? "Request moved to additional-information review and excluded from new plans."
                        : "Information marked complete. A new draft plan may now recommend this request.",
                    })
                  }
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--charcoal)] px-3 text-xs font-bold text-white disabled:opacity-50"
                >
                  {actionPending === "information" ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <MessageSquareWarning className="size-3.5" />
                  )}
                  {request.essentialInformationComplete
                    ? "Require additional information"
                    : "Mark information complete"}
                </button>
                {request.essentialInformationComplete &&
                request.assignment ? (
                  <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
                    This control is disabled because an active assignment
                    already exists.
                  </p>
                ) : null}
              </div>
            </div>
          </DetailSection>

          <DetailSection icon={Clock3} title="Activity timeline">
            <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-[var(--line)]">
              {request.activity.map((event) => (
                <li key={event.id} className="relative flex gap-3">
                  <span className="mt-1.5 size-[15px] shrink-0 rounded-full border-[4px] border-white bg-[var(--line-strong)] ring-1 ring-[var(--line)]" />
                  <div>
                    <p className="text-sm font-semibold">{event.title}</p>
                    <p className="mt-1 text-xs leading-5 text-[var(--ink-muted)]">
                      {event.detail}
                    </p>
                    <p className="mt-1.5 text-[10px] font-medium tracking-wide text-[var(--ink-muted)] uppercase">
                      {event.actorName} ·{" "}
                      {formatDateTime(event.occurredAt, timeZone)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </DetailSection>
        </div>
      </aside>
    </div>
  );
}
