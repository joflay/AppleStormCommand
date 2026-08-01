"use client";

import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CircleGauge,
  Clock3,
  Droplets,
  Filter,
  HelpCircle,
  Inbox,
  ListFilter,
  LoaderCircle,
  Mail,
  MapPinned,
  PhoneMissed,
  RefreshCw,
  Route,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Scale,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";

import { StormCommandMark } from "@/components/brand/storm-command-mark";
import { DashboardMap } from "@/components/dashboard/dashboard-map";
import { MetricCard } from "@/components/dashboard/metric-card";
import { RequestDetailDrawer } from "@/components/dashboard/request-detail-drawer";
import {
  StageBadge,
  UrgencyBadge,
  getStageLabel,
  getUrgencyLabel,
} from "@/components/dashboard/status-badges";
import { SiteFooter } from "@/components/site-footer";
import { formatDateTime, formatRelativeAge } from "@/lib/dashboard/format";
import type {
  DashboardData,
  DashboardNeighborhoodZone,
  DashboardRequest,
} from "@/lib/dashboard/types";
import type {
  DraftPlanRecommendation,
  DraftResponsePlan,
} from "@/lib/scheduling/plan-types";
import { cn } from "@/lib/utils";

type SortKey =
  | "priority"
  | "oldest"
  | "newest"
  | "scheduled"
  | "neighborhood";

type FilterState = {
  urgency: string;
  stage: string;
  neighborhood: string;
  claimStatus: string;
  activeLeak: string;
  inspector: string;
  unscheduledOnly: boolean;
};

type ItineraryDeliveryNotice = {
  status: "sending" | "sent" | "error";
  message: string;
};

const initialFilters: FilterState = {
  urgency: "all",
  stage: "all",
  neighborhood: "all",
  claimStatus: "all",
  activeLeak: "all",
  inspector: "all",
  unscheduledOnly: false,
};

const INSPECTOR_CAPACITY_HORIZON_DAYS = 3;

function ZoneStatusDashboard({
  zones,
  requests,
  inspectors,
}: {
  zones: DashboardNeighborhoodZone[];
  requests: DashboardRequest[];
  inspectors: DashboardData["inspectors"];
}) {
  const zoneStatuses = zones.map((zone) => {
    const zoneRequests = requests.filter(
      (request) => request.neighborhood === zone.name,
    );
    const openRequests = zoneRequests.filter(
      (request) =>
        !["completed", "inspection_completed"].includes(request.stage),
    );
    const unansweredRequests = openRequests.filter(
      (request) => !request.assignment,
    );
    const scheduledRequests = openRequests.filter(
      (request) => Boolean(request.assignment),
    );
    const zoneInspectors = inspectors.filter((inspector) =>
      inspector.zoneIds.includes(zone.id),
    );
    const capacity = zoneInspectors.reduce(
      (sum, inspector) =>
        sum + inspector.maxDailyAppointments * INSPECTOR_CAPACITY_HORIZON_DAYS,
      0,
    );
    const availableCapacity = Math.max(capacity - scheduledRequests.length, 0);
    const demandRatio = capacity > 0 ? openRequests.length / capacity : Infinity;
    const signal = !zone.owner || zoneInspectors.length === 0
      ? "Supply gap"
      : demandRatio > 1.2 || unansweredRequests.length > availableCapacity
        ? "Imbalanced"
        : demandRatio > 0.8
          ? "Watch"
          : "Balanced";

    return {
      zone,
      total: zoneRequests.length,
      open: openRequests.length,
      unanswered: unansweredRequests.length,
      scheduled: scheduledRequests.length,
      highPriority: openRequests.filter(({ analysis }) => analysis.urgency === "high").length,
      missingInformation: openRequests.filter(
        ({ essentialInformationComplete }) => !essentialInformationComplete,
      ).length,
      activeLeaks: openRequests.filter(({ analysis }) => analysis.activeLeak).length,
      inspectorCount: zoneInspectors.length,
      capacity,
      availableCapacity,
      demandRatio,
      signal,
    };
  });
  const totalUnanswered = zoneStatuses.reduce(
    (sum, zone) => sum + zone.unanswered,
    0,
  );
  const imbalancedZones = zoneStatuses.filter(
    ({ signal }) => signal !== "Balanced",
  ).length;

  return (
    <section id="zone-status" className="mt-5 scroll-mt-24">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--brand)]">
            Zone status
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em]">
            Demand and supply balance
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Unanswered calls, operational pressure, and available inspector capacity by zone.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wide">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 text-amber-800">
            <PhoneMissed className="size-3" />
            {totalUnanswered} unanswered
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1.5 text-red-800">
            <Scale className="size-3" />
            {imbalancedZones} zones to watch
          </span>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        {zoneStatuses.map((status) => (
          <article
            key={status.zone.id}
            className="surface-card overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] p-4">
              <div className="min-w-0">
                <h3 className="truncate font-semibold">{status.zone.name}</h3>
                <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                  {status.zone.owner
                    ? `Primary: ${status.zone.owner.inspectorName}`
                    : "No primary inspector assigned"}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-1 text-[10px] font-bold",
                  status.signal === "Balanced" && "bg-emerald-50 text-emerald-800",
                  status.signal === "Watch" && "bg-amber-50 text-amber-800",
                  status.signal === "Imbalanced" && "bg-red-50 text-red-800",
                  status.signal === "Supply gap" && "bg-slate-100 text-slate-700",
                )}
              >
                {status.signal}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-px bg-[var(--line)] sm:grid-cols-4 xl:grid-cols-2">
              {[
                ["Open demand", status.open, "text-[var(--ink)]"],
                ["Unanswered", status.unanswered, "text-amber-700"],
                ["High priority", status.highPriority, "text-red-700"],
                ["Scheduled", status.scheduled, "text-emerald-700"],
                ["Missing info", status.missingInformation, "text-amber-700"],
                ["Active leaks", status.activeLeaks, "text-red-700"],
                ["Inspectors", status.inspectorCount, "text-[var(--ink)]"],
                ["3-day capacity", status.capacity, "text-[var(--ink)]"],
              ].map(([label, value, color]) => (
                <div key={label} className="bg-white px-3 py-3">
                  <p className={cn("numeric text-lg font-semibold", color)}>
                    {value}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    {label}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--surface-muted)] px-4 py-3 text-[11px]">
              <span className="text-[var(--ink-muted)]">
                {status.availableCapacity} capacity remaining · {status.demandRatio === Infinity
                  ? "No assigned supply"
                  : `${Math.round(status.demandRatio * 100)}% demand load`}
              </span>
              {status.signal === "Balanced" ? (
                <CheckCircle2 className="size-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="size-4 text-amber-600" />
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function formatServiceDateKey(value: string): string {
  const [year, month, day] = value.split("-").map(Number);

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(Date.UTC(year!, month! - 1, day!, 12)));
}

function formatPlanDateKey(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function formatPlanDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function formatPlanTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function RequestPlanPanel({
  plan,
  timeZone,
  inspectors,
  onClose,
  onApprove,
  onOverride,
}: {
  plan: DraftResponsePlan;
  timeZone: string;
  inspectors: DashboardData["inspectors"];
  onClose: () => void;
  onApprove: (recommendationId?: string) => Promise<void>;
  onOverride: (input: {
    recommendationId: string;
    inspectorId?: string;
    startAt?: string;
    restore?: boolean;
  }) => Promise<void>;
}) {
  const [approvalId, setApprovalId] = useState<string | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    recommendationId: string;
    inspectorId: string;
    startAt: string;
  } | null>(null);
  const [overridePending, setOverridePending] = useState(false);
  const scheduled = plan.recommendations.filter(
    (recommendation): recommendation is DraftPlanRecommendation & {
      inspectorId: string;
      startAt: string;
      endAt: string;
    } =>
      recommendation.status !== "exception" &&
      Boolean(
        recommendation.inspectorId &&
          recommendation.startAt &&
          recommendation.endAt,
      ),
  );
  const exceptions = plan.recommendations.filter(
    ({ status }) => status === "exception",
  );
  const pendingRecommendations = scheduled.filter(
    ({ status }) => status === "recommended",
  );
  const confirmedRecommendations = scheduled.filter(
    ({ status }) => status === "approved",
  );
  const scheduleGroups = inspectors.map((inspector) => {
    const recommendations = scheduled
      .filter(({ inspectorId }) => inspectorId === inspector.id)
      .sort(
        (left, right) =>
          new Date(left.startAt).getTime() -
          new Date(right.startAt).getTime(),
      );
    const byDate = new Map<string, typeof recommendations>();

    for (const recommendation of recommendations) {
      const dateKey = formatPlanDateKey(recommendation.startAt, timeZone);
      const dateRecommendations = byDate.get(dateKey) ?? [];
      dateRecommendations.push(recommendation);
      byDate.set(dateKey, dateRecommendations);
    }

    return {
      inspector,
      recommendations,
      days: [...byDate.entries()].sort(([left], [right]) =>
        left.localeCompare(right),
      ),
    };
  });

  async function approve(recommendationId?: string) {
    const approvalLabel = recommendationId ?? "full-plan";
    if (
      !recommendationId &&
      !window.confirm(
        `Approve all ${pendingRecommendations.length} appointments and create their inspection assignments?`,
      )
    ) {
      return;
    }

    setApprovalError(null);
    setApprovalId(approvalLabel);
    try {
      await onApprove(recommendationId);
    } catch (error) {
      setApprovalError(
        error instanceof Error
          ? error.message
          : "The recommendation could not be approved.",
      );
    } finally {
      setApprovalId(null);
    }
  }

  async function saveOverride(restore = false) {
    if (!editing) {
      return;
    }
    setApprovalError(null);
    setOverridePending(true);
    try {
      await onOverride({
        recommendationId: editing.recommendationId,
        inspectorId: editing.inspectorId,
        startAt: editing.startAt,
        restore,
      });
      setEditing(null);
    } catch (error) {
      setApprovalError(
        error instanceof Error
          ? error.message
          : "The draft recommendation could not be updated.",
      );
    } finally {
      setOverridePending(false);
    }
  }

  function shiftEditingTime(minutes: number) {
    setEditing((current) =>
      current
        ? {
            ...current,
            startAt: new Date(
              new Date(current.startAt).getTime() + minutes * 60_000,
            ).toISOString(),
          }
        : current,
    );
  }

  return (
    <div className="fixed inset-0 z-[1200] overflow-y-auto bg-slate-950/35 p-3 backdrop-blur-[2px] sm:p-6">
      <section className="mx-auto min-h-[calc(100vh-1.5rem)] max-w-7xl overflow-hidden rounded-2xl border border-white/60 bg-[var(--background)] shadow-2xl sm:min-h-0">
        <header className="border-b border-[var(--line)] bg-white px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[var(--brand)]">
                <CalendarClock className="size-4" />
                Contractor schedule review
              </div>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em]">
                Confirm the response schedule
              </h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Generated {formatDateTime(plan.generatedAt, timeZone)} ·{" "}
                {scheduled.length} appointments across{" "}
                {scheduleGroups.filter(
                  ({ recommendations }) => recommendations.length > 0,
                ).length}{" "}
                contractors
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Review each contractor&apos;s route by day, adjust a draft when
                needed, then confirm the appointments that should become
                manager-approved assignments.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {pendingRecommendations.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void approve()}
                  disabled={approvalId !== null}
                  aria-label={`Approve all ${pendingRecommendations.length} appointments`}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--brand)] px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--brand-dark)] disabled:opacity-50"
                >
                  {approvalId === "full-plan" ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <CalendarCheck2 className="size-3.5" />
                  )}
                  <span>Approve all</span>
                  <span className="rounded-full bg-white/15 px-1.5 py-0.5 numeric text-[10px]">
                    {pendingRecommendations.length}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close response plan"
                className="grid size-10 place-items-center rounded-xl border border-[var(--line)] bg-white text-slate-600 hover:bg-slate-50"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" />
            <p className="leading-5">{plan.notice}</p>
          </div>
          {approvalError ? (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
              {approvalError}
            </div>
          ) : null}
        </header>

        <div className="p-5 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                pendingRecommendations.length,
                "Ready to confirm",
                CalendarCheck2,
              ],
              [
                confirmedRecommendations.length,
                "Already confirmed",
                CalendarCheck2,
              ],
              [
                exceptions.length,
                "Needs attention",
                AlertTriangle,
              ],
              [
                plan.metrics.highPriorityScheduled,
                "High priority covered",
                AlertTriangle,
              ],
              [
                `${plan.metrics.approximateTravelMiles} mi`,
                "Approx. route miles",
                Route,
              ],
              [
                plan.metrics.averageInspectionsPerInspector,
                "Avg. per inspector",
                UsersRound,
              ],
              [
                `${plan.metrics.averageProjectedHoursToInspection}h`,
                "Avg. projected response",
                Clock3,
              ],
              [
                `${plan.metrics.projectedInspectorUtilizationPercent}%`,
                "Projected utilization",
                CircleGauge,
              ],
              [
                plan.metrics.requestsRequiringAdditionalInformation,
                "Need information",
                HelpCircle,
              ],
            ].map(([value, label, Icon]) => {
              const MetricIcon = Icon as typeof Inbox;
              return (
                <article
                  key={String(label)}
                  className="rounded-xl border border-[var(--line)] bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <p className="numeric text-xl font-semibold">{String(value)}</p>
                    <MetricIcon className="size-4 text-[var(--ink-muted)]" />
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    {String(label)}
                  </p>
                </article>
              );
            })}
          </div>

          <section className="mt-6 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
            <div className="flex flex-col gap-3 border-b border-[var(--line)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 font-semibold">
                  <UsersRound className="size-4 text-[var(--brand)]" />
                  Contractor schedule board
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Every active contractor is shown below. Review each route in
                  time order before confirming appointments.
                </p>
              </div>
              <span className="w-fit rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-bold text-[var(--brand-dark)]">
                {pendingRecommendations.length} ready ·{" "}
                {confirmedRecommendations.length} confirmed
              </span>
            </div>
            <div className="grid gap-4 p-4 xl:grid-cols-2">
              {scheduleGroups.map(({ inspector, recommendations, days }) => (
                <article
                  key={inspector.id}
                  className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-muted)]"
                >
                  <header className="flex items-center gap-3 border-b border-[var(--line)] bg-white px-4 py-3">
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: inspector.accentColor }}
                    >
                      {inspector.initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {inspector.fullName}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                        {inspector.zoneNames.length > 0
                          ? inspector.zoneNames.join(" · ")
                          : "No zone coverage"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="numeric text-sm font-bold">
                        {recommendations.length} stops
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)]">
                        {inspector.maxDailyAppointments}/day max
                      </p>
                    </div>
                  </header>
                  {days.length > 0 ? (
                    <div className="space-y-3 p-3">
                      {days.map(([dateKey, dateRecommendations]) => (
                        <div
                          key={dateKey}
                          className="overflow-hidden rounded-lg border border-[var(--line)] bg-white"
                        >
                          <div className="border-b border-[var(--line)] bg-[var(--surface-muted)] px-3 py-2">
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                              {formatPlanDate(
                                dateRecommendations[0]!.startAt,
                                timeZone,
                              )}
                            </p>
                          </div>
                          <div className="divide-y divide-[var(--line)]">
                            {dateRecommendations.map((recommendation) => (
                              <div
                                key={recommendation.id}
                                className="grid gap-3 p-3 sm:grid-cols-[90px_minmax(0,1fr)_110px]"
                              >
                                <div>
                                  <p className="text-xs font-bold">
                                    {formatPlanTime(
                                      recommendation.startAt,
                                      timeZone,
                                    )}
                                  </p>
                                  <p className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                                    to{" "}
                                    {formatPlanTime(
                                      recommendation.endAt,
                                      timeZone,
                                    )}
                                  </p>
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="numeric text-[10px] font-bold text-[var(--brand)]">
                                      {recommendation.confirmationNumber}
                                    </p>
                                    <UrgencyBadge
                                      urgency={recommendation.urgency}
                                      compact
                                    />
                                  </div>
                                  <p className="mt-1 truncate text-sm font-semibold">
                                    {recommendation.customerName}
                                  </p>
                                  <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                                    {recommendation.neighborhood} ·{" "}
                                    {recommendation.incrementalMiles?.toFixed(
                                      1,
                                    )}{" "}
                                    route mi
                                  </p>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  {recommendation.status === "approved" ? (
                                    <span className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg bg-emerald-100 px-2 text-[10px] font-bold text-emerald-800">
                                      <CalendarCheck2 className="size-3" />
                                      Confirmed
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void approve(recommendation.id)
                                      }
                                      disabled={approvalId !== null}
                                      className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg bg-[var(--charcoal)] px-2 text-[10px] font-bold text-white disabled:opacity-50"
                                    >
                                      {approvalId === recommendation.id ? (
                                        <LoaderCircle className="size-3 animate-spin" />
                                      ) : (
                                        <CalendarCheck2 className="size-3" />
                                      )}
                                      Confirm
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="p-5 text-center text-xs text-[var(--ink-muted)]">
                      No appointments in this draft.
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>

          <div className="mt-6 grid gap-5 xl:grid-cols-[1fr_360px]">
            <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
              <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
                <div>
                  <h3 className="font-semibold">
                    Detailed recommendation review
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {scheduled.length} recommendations in the draft
                  </p>
                </div>
                <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-bold text-[var(--brand-dark)]">
                  Detail view
                </span>
              </div>
              <div className="divide-y divide-[var(--line)]">
                {scheduled.map((recommendation) => (
                  <article
                    key={recommendation.id}
                    className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_200px]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="numeric text-xs font-bold text-[var(--brand)]">
                          {recommendation.confirmationNumber}
                        </p>
                        <UrgencyBadge
                          urgency={recommendation.urgency}
                          compact
                        />
                      </div>
                      <p className="mt-1 font-semibold">
                        {recommendation.customerName}
                      </p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        {recommendation.neighborhood}
                      </p>
                      <p className="mt-3 text-xs leading-5 text-slate-600">
                        {recommendation.explanation}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-muted)] p-3">
                      <p className="text-xs font-bold">
                        {recommendation.inspectorName}
                      </p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        {recommendation.startAt
                          ? formatDateTime(recommendation.startAt, timeZone)
                          : "No time"}
                      </p>
                      <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
                        {recommendation.incrementalMiles?.toFixed(1)} route mi
                      </p>
                      {recommendation.isOverridden ? (
                        <span className="mt-2 inline-flex rounded-md bg-violet-100 px-2 py-1 text-[10px] font-bold text-violet-800">
                          Manager-edited draft
                        </span>
                      ) : null}
                      {editing?.recommendationId === recommendation.id ? (
                        <div className="mt-3 space-y-2 border-t border-[var(--line)] pt-3">
                          <label className="block">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                              Inspector
                            </span>
                            <select
                              value={editing.inspectorId}
                              onChange={(event) =>
                                setEditing((current) =>
                                  current
                                    ? {
                                        ...current,
                                        inspectorId: event.target.value,
                                      }
                                    : current,
                                )
                              }
                              className="mt-1 h-9 w-full rounded-lg border border-[var(--line)] bg-white px-2 text-xs"
                            >
                              {inspectors
                                .filter((inspector) =>
                                  inspector.zoneNames.includes(
                                    recommendation.neighborhood,
                                  ),
                                )
                                .map((inspector) => (
                                <option
                                  key={inspector.id}
                                  value={inspector.id}
                                >
                                  {inspector.fullName}
                                </option>
                                ))}
                            </select>
                          </label>
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                              Proposed time
                            </span>
                            <p className="mt-1 text-xs font-semibold">
                              {formatDateTime(editing.startAt, timeZone)}
                            </p>
                            <div className="mt-2 grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => shiftEditingTime(-30)}
                                className="h-8 rounded-lg border border-[var(--line)] bg-white text-[11px] font-semibold"
                              >
                                −30 min
                              </button>
                              <button
                                type="button"
                                onClick={() => shiftEditingTime(30)}
                                className="h-8 rounded-lg border border-[var(--line)] bg-white text-[11px] font-semibold"
                              >
                                +30 min
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditing(null)}
                              className="h-8 rounded-lg border border-[var(--line)] bg-white text-[11px] font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void saveOverride()}
                              disabled={overridePending}
                              className="inline-flex h-8 items-center justify-center rounded-lg bg-violet-700 text-[11px] font-bold text-white disabled:opacity-50"
                            >
                              {overridePending ? (
                                <LoaderCircle className="size-3 animate-spin" />
                              ) : (
                                "Save draft"
                              )}
                            </button>
                          </div>
                          {recommendation.isOverridden ? (
                            <button
                              type="button"
                              onClick={() => void saveOverride(true)}
                              disabled={overridePending}
                              className="h-8 w-full text-[11px] font-semibold text-[var(--brand)]"
                            >
                              Restore original recommendation
                            </button>
                          ) : null}
                        </div>
                      ) : recommendation.status === "recommended" ? (
                        <button
                          type="button"
                          onClick={() =>
                            recommendation.inspectorId &&
                            recommendation.startAt &&
                            setEditing({
                              recommendationId: recommendation.id,
                              inspectorId: recommendation.inspectorId,
                              startAt: recommendation.startAt,
                            })
                          }
                          className="mt-2 h-8 w-full rounded-lg border border-[var(--line)] bg-white text-[11px] font-semibold"
                        >
                          Edit draft
                        </button>
                      ) : null}
                      {recommendation.status === "approved" ? (
                        <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800">
                          <CalendarCheck2 className="size-3" />
                          Manager approved
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void approve(recommendation.id)}
                          disabled={approvalId !== null}
                          className="mt-3 inline-flex min-h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--charcoal)] px-2 text-[11px] font-bold text-white disabled:opacity-50"
                        >
                          {approvalId === recommendation.id ? (
                            <LoaderCircle className="size-3 animate-spin" />
                          ) : (
                            <CalendarCheck2 className="size-3" />
                          )}
                          Confirm appointment
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <aside className="h-fit overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
              <div className="border-b border-[var(--line)] px-4 py-3">
                <h3 className="font-semibold">Exception queue</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  {exceptions.length} require manager action
                </p>
              </div>
              <div className="divide-y divide-[var(--line)]">
                {exceptions.map((exception) => (
                  <article key={exception.id} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="numeric text-xs font-bold text-[var(--brand)]">
                        {exception.confirmationNumber}
                      </p>
                      <UrgencyBadge urgency={exception.urgency} compact />
                    </div>
                    <p className="mt-1 text-sm font-semibold">
                      {exception.customerName}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-amber-800">
                      {exception.exceptionReason}
                    </p>
                  </article>
                ))}
                {exceptions.length === 0 ? (
                  <p className="p-4 text-sm text-[var(--ink-muted)]">
                    No plan exceptions.
                  </p>
                ) : null}
              </div>
            </aside>
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 rounded-xl border border-[var(--line)] bg-white p-4">
            <p className="mr-auto max-w-xl text-xs leading-5 text-[var(--ink-muted)]">
              Confirming a schedule creates the assignment and updates the
              request status. Generating this draft changed no request.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-xl border border-[var(--line)] px-4 text-sm font-semibold"
            >
              Return to queue
            </button>
            {pendingRecommendations.length > 0 ? (
              <button
                type="button"
                onClick={() => void approve()}
                disabled={approvalId !== null}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                {approvalId === "full-plan" ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <CalendarCheck2 className="size-4" />
                )}
                Approve all {pendingRecommendations.length} appointments
              </button>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function SelectFilter({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 appearance-none rounded-xl border border-[var(--line)] bg-white pl-3 pr-8 text-xs font-semibold text-slate-700 shadow-sm outline-none transition hover:border-[var(--line-strong)]"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-3 size-3.5 text-slate-400" />
    </label>
  );
}

export function DashboardShell({
  initialData,
  initialSelectedRequestId = null,
}: {
  initialData: DashboardData;
  initialSelectedRequestId?: string | null;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("priority");
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    initialSelectedRequestId,
  );
  const [plan, setPlan] = useState<DraftResponsePlan | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [inspectors, setInspectors] = useState(initialData.inspectors);
  const [neighborhoodZones, setNeighborhoodZones] = useState(
    initialData.neighborhoodZones,
  );
  const [coverageEditor, setCoverageEditor] = useState<{
    inspectorId: string;
    zoneIds: string[];
    primaryZoneIds: string[];
  } | null>(null);
  const [coveragePending, setCoveragePending] = useState(false);
  const [coverageError, setCoverageError] = useState<string | null>(null);
  const [emailEditor, setEmailEditor] = useState<{
    inspectorId: string;
    value: string;
  } | null>(null);
  const [emailPending, setEmailPending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [itineraryDeliveryNotices, setItineraryDeliveryNotices] =
    useState<Record<string, ItineraryDeliveryNotice>>({});
  const [isPending, startTransition] = useTransition();
  const neighborhoods = useMemo(
    () =>
      [...new Set(initialData.requests.map(({ neighborhood }) => neighborhood))]
        .sort(),
    [initialData.requests],
  );
  const mapCenter = useMemo<[number, number]>(
    () => [
      initialData.stormEvent.centerLatitude,
      initialData.stormEvent.centerLongitude,
    ],
    [
      initialData.stormEvent.centerLatitude,
      initialData.stormEvent.centerLongitude,
    ],
  );

  useEffect(() => {
    setInspectors(initialData.inspectors);
  }, [initialData.inspectors]);

  useEffect(() => {
    setNeighborhoodZones(initialData.neighborhoodZones);
  }, [initialData.neighborhoodZones]);

  const filteredRequests = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const filtered = initialData.requests.filter((request) => {
      if (
        normalizedSearch &&
        ![
          request.confirmationNumber,
          request.fullName,
          request.streetAddress,
          request.neighborhood,
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch)
      ) {
        return false;
      }
      if (
        filters.urgency !== "all" &&
        request.analysis.urgency !== filters.urgency
      ) {
        return false;
      }
      if (filters.stage !== "all" && request.stage !== filters.stage) {
        return false;
      }
      if (
        filters.neighborhood !== "all" &&
        request.neighborhood !== filters.neighborhood
      ) {
        return false;
      }
      if (
        filters.claimStatus !== "all" &&
        request.claimStatus !== filters.claimStatus
      ) {
        return false;
      }
      if (
        filters.activeLeak === "yes" &&
        request.analysis.activeLeak !== true
      ) {
        return false;
      }
      if (
        filters.activeLeak === "no" &&
        request.analysis.activeLeak === true
      ) {
        return false;
      }
      if (
        filters.inspector !== "all" &&
        request.owner?.inspectorId !== filters.inspector
      ) {
        return false;
      }
      return !(filters.unscheduledOnly && request.assignment);
    });

    return filtered.sort((left, right) => {
      if (sortKey === "oldest") {
        return (
          new Date(left.createdAt).getTime() -
          new Date(right.createdAt).getTime()
        );
      }
      if (sortKey === "newest") {
        return (
          new Date(right.createdAt).getTime() -
          new Date(left.createdAt).getTime()
        );
      }
      if (sortKey === "scheduled") {
        return (
          (left.assignment
            ? new Date(left.assignment.startAt).getTime()
            : Number.MAX_SAFE_INTEGER) -
          (right.assignment
            ? new Date(right.assignment.startAt).getTime()
            : Number.MAX_SAFE_INTEGER)
        );
      }
      if (sortKey === "neighborhood") {
        return left.neighborhood.localeCompare(right.neighborhood);
      }
      return right.priorityScore - left.priorityScore;
    });
  }, [filters, initialData.requests, search, sortKey]);

  const selectedRequest =
    initialData.requests.find(({ id }) => id === selectedRequestId) ?? null;
  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) =>
      key === "unscheduledOnly" ? value === true : value !== "all",
  ).length;

  const selectRequest = useCallback((requestId: string) => {
    setSelectedRequestId(requestId);
  }, []);

  const updateNeighborhoodZone = useCallback(
    async (
      zoneId: string,
      vertices: DashboardNeighborhoodZone["vertices"],
    ): Promise<void> => {
      const response = await fetch(
        `/api/neighborhood-zones/${zoneId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ vertices }),
        },
      );
      const payload = (await response.json()) as
        | DashboardNeighborhoodZone
        | { error: string };

      if (!response.ok || "error" in payload) {
        throw new Error(
          "error" in payload
            ? payload.error
            : "The neighborhood zone could not be saved.",
        );
      }

      setNeighborhoodZones((current) =>
        current.map((zone) =>
          zone.id === payload.id ? payload : zone,
        ),
      );
    },
    [],
  );

  const createNeighborhoodZone = useCallback(
    async (
      name: string,
      vertices: DashboardNeighborhoodZone["vertices"],
    ): Promise<void> => {
      const response = await fetch("/api/neighborhood-zones", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, vertices }),
      });
      const payload = (await response.json()) as
        | DashboardNeighborhoodZone
        | { error: string };

      if (!response.ok || "error" in payload) {
        throw new Error(
          "error" in payload
            ? payload.error
            : "The neighborhood zone could not be created.",
        );
      }

      setNeighborhoodZones((current) => [...current, payload]);
    },
    [],
  );

  function updateFilter<Key extends keyof FilterState>(
    key: Key,
    value: FilterState[Key],
  ) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function toggleCoverageZone(zoneId: string) {
    setCoverageEditor((current) => {
      if (!current) {
        return current;
      }

      const removing = current.zoneIds.includes(zoneId);
      const zone = neighborhoodZones.find(({ id }) => id === zoneId);

      return removing
        ? {
            ...current,
            zoneIds: current.zoneIds.filter((id) => id !== zoneId),
            primaryZoneIds: current.primaryZoneIds.filter(
              (id) => id !== zoneId,
            ),
          }
        : {
            ...current,
            zoneIds: [...current.zoneIds, zoneId],
            primaryZoneIds:
              zone && !zone.owner
                ? [...current.primaryZoneIds, zoneId]
                : current.primaryZoneIds,
          };
    });
  }

  function makePrimaryZoneOwner(zoneId: string) {
    setCoverageEditor((current) =>
      current && current.zoneIds.includes(zoneId)
        ? {
            ...current,
            primaryZoneIds: [
              ...new Set([...current.primaryZoneIds, zoneId]),
            ],
          }
        : current,
    );
  }

  async function saveInspectorZoneCoverage(): Promise<void> {
    if (!coverageEditor) {
      return;
    }

    const editedInspector = inspectors.find(
      ({ id }) => id === coverageEditor.inspectorId,
    );
    const removedZoneNames =
      editedInspector?.zoneIds
        .filter((zoneId) => !coverageEditor.zoneIds.includes(zoneId))
        .map(
          (zoneId) =>
            neighborhoodZones.find(({ id }) => id === zoneId)?.name ??
            "an assigned zone",
        ) ?? [];
    if (
      removedZoneNames.length > 0 &&
      !window.confirm(
        `Remove ${editedInspector?.fullName ?? "this inspector"} from ${removedZoneNames.join(
          ", ",
        )}? Future approved appointments in removed zones will return to priority planning for manager review.`,
      )
    ) {
      return;
    }

    setCoveragePending(true);
    setCoverageError(null);

    try {
      const response = await fetch(
        `/api/inspectors/${coverageEditor.inspectorId}/zones`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            zoneIds: coverageEditor.zoneIds,
            primaryZoneIds: coverageEditor.primaryZoneIds,
          }),
        },
      );
      const payload = (await response.json()) as {
        inspectorId?: string;
        zoneIds?: string[];
        zoneNames?: string[];
        primaryZoneIds?: string[];
        primaryZoneNames?: string[];
        releasedAssignmentCount?: number;
        zoneOwners?: Array<{
          zoneId: string;
          zoneName: string;
          inspectorId: string;
          inspectorName: string;
          inspectorInitials: string;
          inspectorColor: string;
        }>;
        error?: string;
      };

      if (
        !response.ok ||
        !payload.inspectorId ||
        !payload.zoneIds ||
        !payload.zoneNames ||
        !payload.primaryZoneIds ||
        !payload.primaryZoneNames ||
        payload.releasedAssignmentCount === undefined ||
        !payload.zoneOwners
      ) {
        throw new Error(
          payload.error ?? "Inspector zone coverage could not be saved.",
        );
      }

      setInspectors((current) =>
        current.map((inspector) =>
          inspector.id === payload.inspectorId
            ? {
                ...inspector,
                zoneIds: payload.zoneIds!,
                zoneNames: payload.zoneNames!,
                primaryZoneIds: payload.primaryZoneIds!,
                primaryZoneNames: payload.primaryZoneNames!,
              }
            : {
                ...inspector,
                primaryZoneIds: payload.zoneOwners!
                  .filter(
                    ({ inspectorId }) => inspectorId === inspector.id,
                  )
                  .map(({ zoneId }) => zoneId),
                primaryZoneNames: payload.zoneOwners!
                  .filter(
                    ({ inspectorId }) => inspectorId === inspector.id,
                  )
                  .map(({ zoneName }) => zoneName),
              },
        ),
      );
      const ownerByZone = new Map(
        payload.zoneOwners.map((owner) => [owner.zoneId, owner]),
      );
      setNeighborhoodZones((current) =>
        current.map((zone) => {
          const owner = ownerByZone.get(zone.id);

          return {
            ...zone,
            owner: owner
              ? {
                  inspectorId: owner.inspectorId,
                  inspectorName: owner.inspectorName,
                  inspectorInitials: owner.inspectorInitials,
                  inspectorColor: owner.inspectorColor,
                }
              : null,
          };
        }),
      );
      setCoverageEditor(null);
      setPlan(null);
      if (payload.releasedAssignmentCount > 0) {
        setFeedback(
          `${payload.releasedAssignmentCount} future approved ${
            payload.releasedAssignmentCount === 1
              ? "appointment was"
              : "appointments were"
          } returned to priority planning. Generate a fresh response plan to review replacements.`,
        );
      }
      router.refresh();
    } catch (error) {
      setCoverageError(
        error instanceof Error
          ? error.message
          : "Inspector zone coverage could not be saved.",
      );
    } finally {
      setCoveragePending(false);
    }
  }

  async function saveInspectorEmail(): Promise<void> {
    if (!emailEditor) {
      return;
    }

    setEmailPending(true);
    setEmailError(null);

    try {
      const response = await fetch(
        `/api/inspectors/${emailEditor.inspectorId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: emailEditor.value.trim() }),
        },
      );
      const payload = (await response.json()) as {
        inspectorId?: string;
        email?: string;
        error?: string;
      };

      if (!response.ok || !payload.inspectorId || !payload.email) {
        throw new Error(payload.error ?? "Inspector email could not be saved.");
      }

      setInspectors((current) =>
        current.map((inspector) =>
          inspector.id === payload.inspectorId
            ? { ...inspector, email: payload.email! }
            : inspector,
        ),
      );
      setEmailEditor(null);
    } catch (error) {
      setEmailError(
        error instanceof Error
          ? error.message
          : "Inspector email could not be saved.",
      );
    } finally {
      setEmailPending(false);
    }
  }

  async function sendNextItinerary(
    inspector: DashboardData["inspectors"][number],
  ): Promise<void> {
    if (!inspector.nextItineraryServiceDate) {
      return;
    }

    const serviceDateLabel = formatServiceDateKey(
      inspector.nextItineraryServiceDate,
    );
    if (
      !window.confirm(
        `Send ${inspector.fullName}'s ${serviceDateLabel} manager-approved itinerary with ${inspector.nextItineraryStopCount} ${
          inspector.nextItineraryStopCount === 1 ? "stop" : "stops"
        } to ${inspector.email}? This delivery will be a standalone email.`,
      )
    ) {
      return;
    }

    setItineraryDeliveryNotices((current) => ({
      ...current,
      [inspector.id]: {
        status: "sending",
        message: `Sending to ${inspector.email}…`,
      },
    }));

    try {
      const response = await fetch(
        `/api/inspectors/${inspector.id}/itinerary`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceDate: inspector.nextItineraryServiceDate,
          }),
        },
      );
      const payload = (await response.json()) as {
        inspectorName?: string;
        recipientEmail?: string;
        assignmentCount?: number;
        serviceDate?: string;
        sentAt?: string;
        error?: string;
      };

      if (
        !response.ok ||
        !payload.recipientEmail ||
        payload.assignmentCount === undefined ||
        !payload.serviceDate ||
        !payload.sentAt
      ) {
        throw new Error(
          payload.error ?? "The contractor itinerary could not be sent.",
        );
      }

      const stopLabel =
        payload.assignmentCount === 1
          ? "1 approved stop"
          : `${payload.assignmentCount} approved stops`;
      const deliveredServiceDate = payload.serviceDate;
      const deliveredRecipient = payload.recipientEmail;
      setItineraryDeliveryNotices((current) => ({
        ...current,
        [inspector.id]: {
          status: "sent",
          message: `${formatServiceDateKey(
            deliveredServiceDate,
          )}: ${stopLabel} sent as a standalone email to ${deliveredRecipient}.`,
        },
      }));
    } catch (error) {
      setItineraryDeliveryNotices((current) => ({
        ...current,
        [inspector.id]: {
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "The contractor itinerary could not be sent.",
        },
      }));
    }
  }

  function generatePlan() {
    setFeedback(null);
    startTransition(async () => {
      const response = await fetch("/api/response-plan/generate", {
        method: "POST",
      });
      const payload = (await response.json()) as
        | DraftResponsePlan
        | { error: string };

      if (!response.ok || "error" in payload) {
        setFeedback(
          "error" in payload
            ? payload.error
            : "The response plan could not be generated.",
        );
        return;
      }

      setPlan(payload);
    });
  }

  function resetDemo() {
    if (
      !window.confirm(
        "Reset the demo schedule and remove newly submitted customers and addresses, keeping only the current seeded customers?",
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const response = await fetch("/api/demo/reset", { method: "POST" });
      const payload = (await response.json()) as {
        reset?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.reset) {
        setFeedback(payload.error ?? "The demo could not be reset.");
        return;
      }

      window.location.reload();
    });
  }

  async function approvePlan(recommendationId?: string): Promise<void> {
    if (!plan) {
      throw new Error("No draft response plan is open.");
    }

    const response = await fetch(`/api/response-plan/${plan.id}/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        recommendationId ? { recommendationId } : {},
      ),
    });
    const payload = (await response.json()) as {
      approvedCount?: number;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? "Approval failed.");
    }

    if (!recommendationId) {
      setPlan((current) =>
        current
          ? {
              ...current,
              recommendations: current.recommendations.map(
                (recommendation) =>
                  recommendation.status === "recommended"
                    ? { ...recommendation, status: "approved" }
                    : recommendation,
              ),
            }
          : current,
      );
      router.refresh();
      return;
    }

    setPlan((current) =>
      current
        ? {
            ...current,
            recommendations: current.recommendations.map(
              (recommendation) =>
                recommendation.id === recommendationId
                  ? { ...recommendation, status: "approved" }
                  : recommendation,
            ),
          }
        : current,
    );
    router.refresh();
  }

  async function overridePlanRecommendation(input: {
    recommendationId: string;
    inspectorId?: string;
    startAt?: string;
    restore?: boolean;
  }): Promise<void> {
    if (!plan) {
      throw new Error("No draft response plan is open.");
    }

    const response = await fetch(
      `/api/response-plan/${plan.id}/recommendations/${input.recommendationId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          input.restore
            ? { restore: true }
            : {
                inspectorId: input.inspectorId,
                startAt: input.startAt,
              },
        ),
      },
    );
    const payload = (await response.json()) as {
      inspectorId?: string;
      inspectorName?: string;
      startAt?: string;
      endAt?: string;
      incrementalMiles?: number;
      explanation?: string;
      isOverridden?: boolean;
      error?: string;
    };

    if (
      !response.ok ||
      !payload.inspectorId ||
      !payload.inspectorName ||
      !payload.startAt ||
      !payload.endAt ||
      payload.incrementalMiles === undefined ||
      !payload.explanation
    ) {
      throw new Error(payload.error ?? "Draft update failed.");
    }

    setPlan((current) =>
      current
        ? {
            ...current,
            recommendations: current.recommendations.map(
              (recommendation) =>
                recommendation.id === input.recommendationId
                  ? {
                      ...recommendation,
                      inspectorId: payload.inspectorId!,
                      inspectorName: payload.inspectorName!,
                      startAt: payload.startAt!,
                      endAt: payload.endAt!,
                      incrementalMiles: payload.incrementalMiles!,
                      explanation: payload.explanation!,
                      isOverridden: payload.isOverridden ?? false,
                    }
                  : recommendation,
            ),
          }
        : current,
    );
  }

  const metrics = initialData.metrics;
  const unstaffedZoneCount = neighborhoodZones.filter(
    ({ owner }) => !owner,
  ).length;

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="sticky top-0 z-[800] border-b border-[var(--line)] bg-white/92 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1700px] items-center gap-4 px-4 sm:px-6">
          <StormCommandMark showIcon={false} />
          <div className="hidden h-7 w-px bg-[var(--line)] lg:block" />
          <div className="hidden min-w-0 lg:block">
            <p className="truncate text-xs font-semibold">
              Storm operations
            </p>
            <p className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
              {initialData.stormEvent.marketName} · Active service area
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/request"
              className="hidden min-h-10 items-center rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-semibold sm:inline-flex"
            >
              Homeowner intake
            </Link>
            <a
              href="#zone-status"
              className="hidden min-h-10 items-center rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-semibold lg:inline-flex"
            >
              Zone status
            </a>
            <button
              type="button"
              onClick={resetDemo}
              disabled={isPending}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw
                className={cn("size-3.5", isPending && "animate-spin")}
              />
              <span className="hidden sm:inline">Reset demo</span>
            </button>
            <button
              type="button"
              onClick={generatePlan}
              disabled={isPending}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--brand)] px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--brand-dark)] disabled:opacity-60"
            >
              {isPending ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <Route className="size-3.5" />
              )}
              Generate response plan
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1700px] px-4 py-5 sm:px-6">
        {feedback ? (
          <div className="mb-4 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {feedback}
            </span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="size-4" />
            </button>
          </div>
        ) : null}

        <section className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--brand)]">
              Operations overview
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.045em]">
              Storm manager command center
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              Real-time storm response posture across active neighborhood
              zones in Pearland ZIP 77584 and Manvel ZIP 77578.
            </p>
          </div>
          <p className="numeric text-xs text-[var(--ink-muted)]">
            Refreshed {formatDateTime(initialData.generatedAt, initialData.stormEvent.timezone)}
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-7">
          <MetricCard
            label="Incoming requests"
            value={metrics.totalRequests}
            detail="Synthetic storm requests"
            icon={Inbox}
          />
          <MetricCard
            label="Unscheduled"
            value={metrics.unscheduledInspections}
            detail="Owned calls awaiting a time"
            icon={CalendarClock}
            tone="warning"
          />
          <MetricCard
            label="High priority"
            value={metrics.highPriorityCases}
            detail={`${initialData.urgencyCounts.high} high-priority reports`}
            icon={AlertTriangle}
            tone="danger"
          />
          <MetricCard
            label="Missing information"
            value={metrics.missingInformation}
            detail="Needs follow-up"
            icon={HelpCircle}
            tone="warning"
          />
          <MetricCard
            label="Scheduled today"
            value={metrics.scheduledToday}
            detail="Manager-approved"
            icon={CalendarCheck2}
            tone="success"
          />
          <MetricCard
            label="Projected response"
            value={`${metrics.averageProjectedResponseHours}h`}
            detail="Approved appointments"
            icon={Clock3}
          />
          <MetricCard
            label="Inspector utilization"
            value={`${metrics.inspectorUtilizationPercent}%`}
            detail="Today’s approved load"
            icon={CircleGauge}
            tone="success"
          />
        </section>

        <section className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.45fr)]">
          <article className="surface-card overflow-hidden p-1">
            <div className="flex items-center justify-between px-4 py-3">
              <div>
                <h2 className="flex items-center gap-2 font-semibold">
                  <MapPinned className="size-4 text-[var(--brand)]" />
                  Pearland–Manvel demand map
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  {filteredRequests.length} visible requests · click a marker
                  to inspect or a neighborhood zone to edit ·{" "}
                  {unstaffedZoneCount === 0
                    ? "all zones staffed"
                    : `${unstaffedZoneCount} unstaffed zone${
                        unstaffedZoneCount === 1 ? "" : "s"
                      }`}
                </p>
              </div>
              <span className="rounded-lg bg-[var(--surface-muted)] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                OpenStreetMap
              </span>
            </div>
            <div className="h-[480px] overflow-hidden rounded-[13px]">
              <DashboardMap
                center={mapCenter}
                requests={filteredRequests}
                zones={neighborhoodZones}
                selectedRequestId={selectedRequestId}
                onSelectRequest={selectRequest}
                onCreateZone={createNeighborhoodZone}
                onUpdateZone={updateNeighborhoodZone}
              />
            </div>
            <div className="flex flex-wrap gap-3 px-4 py-3 text-[10px] font-semibold text-[var(--ink-muted)]">
              {[
                ["#d3543f", "High priority"],
                ["#d89b3c", "Standard"],
                ["#476780", "Scheduled"],
                ["#59615b", "Completed"],
              ].map(([color, label]) => (
                <span key={label} className="flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  {label}
                </span>
              ))}
            </div>
          </article>

          <div className="xl:relative xl:self-stretch">
            <aside className="surface-card overflow-hidden xl:absolute xl:inset-0 xl:flex xl:flex-col">
              <div className="shrink-0 border-b border-[var(--line)] px-4 py-3.5">
                <h2 className="flex items-center gap-2 font-semibold">
                  <UsersRound className="size-4 text-[var(--brand)]" />
                  Inspector capacity
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Upcoming three-day capacity · calls inherit zone owners
                </p>
              </div>
              <div className="divide-y divide-[var(--line)] xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain">
                {inspectors.map((inspector) => {
                  const nextRouteLabel =
                    inspector.nextItineraryServiceDate
                      ? formatServiceDateKey(
                          inspector.nextItineraryServiceDate,
                        )
                      : null;
                  const horizonCapacity =
                    inspector.maxDailyAppointments *
                    INSPECTOR_CAPACITY_HORIZON_DAYS;
                  const utilization = Math.round(
                    (inspector.upcomingScheduled / horizonCapacity) *
                      100,
                  );
                  const itineraryNotice =
                    itineraryDeliveryNotices[inspector.id];
                  const hasDeliveryEmail =
                    !inspector.email.toLowerCase().endsWith("@example.com");
                  const itinerarySending =
                    itineraryNotice?.status === "sending";
                  return (
                    <article key={inspector.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="grid size-10 place-items-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: inspector.accentColor }}
                      >
                        {inspector.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-sm font-semibold">
                            {inspector.fullName}
                          </p>
                          <p className="numeric text-xs font-bold">
                            {inspector.upcomingScheduled}/{horizonCapacity}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                          {inspector.baseLabel}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-600">
                          {nextRouteLabel
                            ? `${nextRouteLabel} route · ${inspector.nextItineraryStopCount} next-day stops`
                            : "No upcoming approved route"}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-600">
                          {inspector.ownedOpenCalls} open owned ·{" "}
                          {inspector.ownedAwaitingSchedule} awaiting time
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(utilization, 100)}%`,
                          backgroundColor: inspector.accentColor,
                        }}
                      />
                    </div>
                    <p className="mt-2 truncate text-[10px] text-[var(--ink-muted)]">
                      {inspector.capabilities
                        .map((capability) => capability.replaceAll("_", " "))
                        .join(" · ")}
                    </p>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() =>
                          void sendNextItinerary(inspector)
                        }
                        disabled={
                          itinerarySending ||
                          !inspector.nextItineraryServiceDate ||
                          inspector.nextItineraryStopCount === 0 ||
                          !hasDeliveryEmail
                        }
                        title={
                          !hasDeliveryEmail
                            ? "Replace the synthetic contractor email before delivery."
                            : !inspector.nextItineraryServiceDate ||
                                inspector.nextItineraryStopCount === 0
                              ? "This contractor has no upcoming approved stops."
                              : `Send the ${nextRouteLabel} approved itinerary to ${inspector.email} as a standalone email`
                        }
                        className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[var(--charcoal)] px-3 text-[10px] font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        {itinerarySending ? (
                          <LoaderCircle className="size-3 animate-spin" />
                        ) : (
                          <Mail className="size-3" />
                        )}
                        {itinerarySending
                          ? "Sending itinerary…"
                          : nextRouteLabel
                            ? `Email ${nextRouteLabel} itinerary`
                            : "No upcoming itinerary"}
                      </button>
                      {emailEditor?.inspectorId === inspector.id ? (
                        <div className="mt-2 rounded-lg border border-[var(--line)] bg-white p-2">
                          <label className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                            Inspector email
                            <input
                              type="email"
                              value={emailEditor.value}
                              onChange={(event) =>
                                setEmailEditor({
                                  ...emailEditor,
                                  value: event.target.value,
                                })
                              }
                              className="mt-1 min-h-9 w-full rounded-lg border border-[var(--line-strong)] bg-white px-2 text-[11px] text-[var(--ink)] outline-none focus:border-[var(--brand)]"
                            />
                          </label>
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() => void saveInspectorEmail()}
                              disabled={emailPending}
                              className="rounded-lg bg-[var(--charcoal)] px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
                            >
                              {emailPending ? "Saving…" : "Save email"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEmailEditor(null);
                                setEmailError(null);
                              }}
                              className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--ink-muted)]"
                            >
                              Cancel
                            </button>
                          </div>
                          {emailError ? (
                            <p className="mt-1.5 text-[10px] text-red-700">
                              {emailError}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <div className="mt-2 flex items-center gap-2">
                          <p
                            className="min-w-0 flex-1 truncate text-[10px] text-[var(--ink-muted)]"
                            title={inspector.email}
                          >
                            {hasDeliveryEmail
                              ? inspector.email
                              : "Synthetic email · delivery disabled"}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setEmailError(null);
                              setEmailEditor({
                                inspectorId: inspector.id,
                                value: inspector.email,
                              });
                            }}
                            className="shrink-0 text-[10px] font-bold text-[var(--brand)]"
                          >
                            Edit
                          </button>
                        </div>
                      )}
                      {itineraryNotice ? (
                        <p
                          role={
                            itineraryNotice.status === "error"
                              ? "alert"
                              : "status"
                          }
                          className={cn(
                            "mt-1 text-[10px] leading-4",
                            itineraryNotice.status === "sent" &&
                              "text-emerald-700",
                            itineraryNotice.status === "error" &&
                              "text-red-700",
                            itineraryNotice.status === "sending" &&
                              "text-[var(--ink-muted)]",
                          )}
                        >
                          {itineraryNotice.message}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                          Neighborhood zones
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setCoverageError(null);
                            setCoverageEditor({
                              inspectorId: inspector.id,
                              zoneIds: [...inspector.zoneIds],
                              primaryZoneIds: [
                                ...inspector.primaryZoneIds,
                              ],
                            });
                          }}
                          className="text-[10px] font-bold text-[var(--brand)]"
                        >
                          Edit
                        </button>
                      </div>
                      {coverageEditor?.inspectorId === inspector.id ? (
                        <div className="mt-2">
                          <div className="space-y-1.5">
                            {neighborhoodZones.map((zone) => {
                              const selected =
                                coverageEditor.zoneIds.includes(zone.id);
                              const primary =
                                coverageEditor.primaryZoneIds.includes(
                                  zone.id,
                                );

                              return (
                                <div
                                  key={zone.id}
                                  className="rounded-lg bg-white px-2.5 py-2 text-[11px]"
                                >
                                  <label className="flex items-center gap-2 font-semibold">
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={() =>
                                        toggleCoverageZone(zone.id)
                                      }
                                      className="accent-[var(--brand)]"
                                    />
                                    <span className="min-w-0 flex-1 truncate">
                                      {zone.name}
                                    </span>
                                  </label>
                                  {selected ? (
                                    <div className="mt-1.5 flex items-center justify-between gap-2 pl-5">
                                      <span
                                        className={cn(
                                          "truncate text-[9px] font-semibold",
                                          primary
                                            ? "text-emerald-700"
                                            : "text-[var(--ink-muted)]",
                                        )}
                                      >
                                        {primary
                                          ? "Owns every call in this zone"
                                          : zone.owner
                                            ? `Backup · owner is ${zone.owner.inspectorName}`
                                            : "Zone currently unstaffed"}
                                      </span>
                                      {!primary ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            makePrimaryZoneOwner(zone.id)
                                          }
                                          className="shrink-0 text-[9px] font-bold text-[var(--brand)]"
                                        >
                                          Make owner
                                        </button>
                                      ) : null}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                          {coverageEditor.zoneIds.length === 0 ? (
                            <p className="mt-2 text-[10px] leading-4 text-amber-800">
                              No zones selected: this inspector will own no
                              calls and receive no planner recommendations.
                            </p>
                          ) : null}
                          {coverageError ? (
                            <p className="mt-2 text-[10px] leading-4 text-red-700">
                              {coverageError}
                            </p>
                          ) : null}
                          <div className="mt-2 grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCoverageEditor(null);
                                setCoverageError(null);
                              }}
                              disabled={coveragePending}
                              className="h-8 rounded-lg border border-[var(--line)] bg-white text-[10px] font-bold disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void saveInspectorZoneCoverage()
                              }
                              disabled={coveragePending}
                              className="inline-flex h-8 items-center justify-center rounded-lg bg-[var(--charcoal)] text-[10px] font-bold text-white disabled:opacity-50"
                            >
                              {coveragePending ? (
                                <LoaderCircle className="size-3 animate-spin" />
                              ) : (
                                "Save zones"
                              )}
                            </button>
                          </div>
                        </div>
                      ) : inspector.zoneNames.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {inspector.zoneIds.map((zoneId, index) => {
                            const primary =
                              inspector.primaryZoneIds.includes(zoneId);

                            return (
                              <span
                                key={zoneId}
                                className={cn(
                                  "rounded-md bg-white px-2 py-1 text-[10px] font-semibold",
                                  primary
                                    ? "text-emerald-700"
                                    : "text-slate-600",
                                )}
                              >
                                {inspector.zoneNames[index]}
                                {primary ? " · owner" : " · backup"}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-2 text-[10px] font-semibold text-amber-700">
                          No zone coverage
                        </p>
                      )}
                    </div>
                    </article>
                  );
                })}
              </div>
            </aside>
          </div>
        </section>

        <ZoneStatusDashboard
          zones={neighborhoodZones}
          requests={initialData.requests}
          inspectors={inspectors}
        />

        <section className="surface-card mt-5 overflow-hidden">
          <header className="border-b border-[var(--line)] p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="mr-auto">
                <h2 className="flex items-center gap-2 font-semibold">
                  <ListFilter className="size-4 text-[var(--brand)]" />
                  Request queue
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  {filteredRequests.length} of {initialData.requests.length}{" "}
                  records shown
                </p>
              </div>
              <label className="relative min-w-[240px] flex-1 lg:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" />
                <span className="sr-only">Search requests</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search ID, customer, address…"
                  className="h-10 w-full rounded-xl border border-[var(--line)] bg-white pl-9 pr-3 text-xs outline-none focus:border-[var(--brand)]"
                />
              </label>
              <SelectFilter
                label="Sort requests"
                value={sortKey}
                onChange={(value) => setSortKey(value as SortKey)}
              >
                <option value="priority">Priority score</option>
                <option value="oldest">Oldest request</option>
                <option value="newest">Newest request</option>
                <option value="scheduled">Scheduled time</option>
                <option value="neighborhood">Neighborhood</option>
              </SelectFilter>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                <Filter className="size-3" />
                Filters
                {activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}
              </span>
              <SelectFilter
                label="Urgency"
                value={filters.urgency}
                onChange={(value) => updateFilter("urgency", value)}
              >
                <option value="all">All urgency</option>
                {Object.entries(initialData.urgencyCounts).map(
                  ([urgency, count]) => (
                    <option key={urgency} value={urgency}>
                      {getUrgencyLabel(
                        urgency as DashboardRequest["analysis"]["urgency"],
                      )}{" "}
                      ({count})
                    </option>
                  ),
                )}
              </SelectFilter>
              <SelectFilter
                label="Status"
                value={filters.stage}
                onChange={(value) => updateFilter("stage", value)}
              >
                <option value="all">All status</option>
                {[
                  ...new Set(initialData.requests.map(({ stage }) => stage)),
                ].map((stage) => (
                  <option key={stage} value={stage}>
                    {getStageLabel(stage)}
                  </option>
                ))}
              </SelectFilter>
              <SelectFilter
                label="Neighborhood"
                value={filters.neighborhood}
                onChange={(value) => updateFilter("neighborhood", value)}
              >
                <option value="all">All neighborhoods</option>
                {neighborhoods.map((neighborhood) => (
                  <option key={neighborhood} value={neighborhood}>
                    {neighborhood}
                  </option>
                ))}
              </SelectFilter>
              <SelectFilter
                label="Claim stage"
                value={filters.claimStatus}
                onChange={(value) => updateFilter("claimStatus", value)}
              >
                <option value="all">All claim stages</option>
                <option value="not_opened">Not opened</option>
                <option value="opened">Opened</option>
                <option value="adjuster_visit_scheduled">
                  Adjuster scheduled
                </option>
                <option value="coverage_decision_pending">
                  Coverage pending
                </option>
                <option value="approved">Approved</option>
              </SelectFilter>
              <SelectFilter
                label="Active leak"
                value={filters.activeLeak}
                onChange={(value) => updateFilter("activeLeak", value)}
              >
                <option value="all">Any leak status</option>
                <option value="yes">Active leaks</option>
                <option value="no">No active leak</option>
              </SelectFilter>
              <SelectFilter
                label="Zone owner"
                value={filters.inspector}
                onChange={(value) => updateFilter("inspector", value)}
              >
                <option value="all">All inspectors</option>
                {inspectors.map((inspector) => (
                  <option key={inspector.id} value={inspector.id}>
                    {inspector.fullName}
                  </option>
                ))}
              </SelectFilter>
              <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={filters.unscheduledOnly}
                  onChange={(event) =>
                    updateFilter("unscheduledOnly", event.target.checked)
                  }
                  className="accent-[var(--brand)]"
                />
                Unscheduled only
              </label>
              {activeFilterCount > 0 || search ? (
                <button
                  type="button"
                  onClick={() => {
                    setFilters(initialFilters);
                    setSearch("");
                  }}
                  className="h-10 rounded-xl px-3 text-xs font-semibold text-[var(--brand)]"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1280px] border-collapse text-left">
              <thead className="bg-[var(--surface-muted)] text-[10px] font-bold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
                <tr>
                  {[
                    "Request",
                    "Customer / property",
                    "Neighborhood",
                    "Urgency",
                    "Priority",
                    "Leak",
                    "Claim stage",
                    "Availability",
                    "Status",
                    "Zone owner",
                    "Scheduled",
                  ].map((heading) => (
                    <th key={heading} className="px-4 py-3 font-bold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredRequests.map((request) => (
                  <tr
                    key={request.id}
                    onClick={() => setSelectedRequestId(request.id)}
                    className="cursor-pointer bg-white text-xs transition hover:bg-[var(--surface-muted)]"
                  >
                    <td className="px-4 py-3.5">
                      <p className="numeric font-bold text-[var(--brand)]">
                        {request.confirmationNumber}
                      </p>
                      <p className="mt-1 text-[10px] text-[var(--ink-muted)]">
                        {formatRelativeAge(request.createdAt)}
                      </p>
                    </td>
                    <td className="max-w-[240px] px-4 py-3.5">
                      <p className="truncate font-semibold">
                        {request.fullName}
                      </p>
                      <p className="mt-1 truncate text-[10px] text-[var(--ink-muted)]">
                        {request.streetAddress}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-medium">
                      {request.neighborhood}
                    </td>
                    <td className="px-4 py-3.5">
                      <UrgencyBadge
                        urgency={request.analysis.urgency}
                        compact
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="numeric font-bold text-slate-800">
                        {request.priorityScore}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                        / 1000 score
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      {request.analysis.activeLeak ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                          <Droplets className="size-3" />
                          Yes
                        </span>
                      ) : (
                        <span className="text-[var(--ink-muted)]">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 capitalize text-slate-600">
                      {request.claimStatus.replaceAll("_", " ")}
                    </td>
                    <td className="max-w-[180px] px-4 py-3.5">
                      <p className="truncate text-slate-600">
                        {request.availabilityWindows[0]?.label ?? "Missing"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StageBadge stage={request.stage} />
                    </td>
                    <td className="px-4 py-3.5">
                      {request.owner ? (
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span
                            className="grid size-6 place-items-center rounded-full text-[9px] font-bold text-white"
                            style={{
                              backgroundColor:
                                request.owner.inspectorColor,
                            }}
                          >
                            {request.owner.inspectorInitials}
                          </span>
                          {request.owner.inspectorName}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">
                          Zone unstaffed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                      {request.assignment
                        ? formatDateTime(
                            request.assignment.startAt,
                            initialData.stormEvent.timezone,
                          )
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRequests.length === 0 ? (
              <div className="grid min-h-48 place-items-center p-8 text-center">
                <div>
                  <SlidersHorizontal className="mx-auto size-6 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold">
                    No requests match these filters
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFilters(initialFilters);
                      setSearch("");
                    }}
                    className="mt-2 text-xs font-semibold text-[var(--brand)]"
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </main>

      <SiteFooter />
      <RequestDetailDrawer
        key={selectedRequest?.id ?? "closed-request-drawer"}
        request={selectedRequest}
        timeZone={initialData.stormEvent.timezone}
        onClose={() => setSelectedRequestId(null)}
        onChanged={() => {
          setPlan(null);
          router.refresh();
        }}
      />
      {plan ? (
        <RequestPlanPanel
          plan={plan}
          timeZone={initialData.stormEvent.timezone}
          inspectors={inspectors}
          onClose={() => setPlan(null)}
          onApprove={approvePlan}
          onOverride={overridePlanRecommendation}
        />
      ) : null}
    </div>
  );
}
