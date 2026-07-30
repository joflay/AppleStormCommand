import type { RequestStage, Urgency } from "@/lib/domain/schemas";
import { cn } from "@/lib/utils";

const urgencyStyles: Record<Urgency, string> = {
  high: "border-orange-200 bg-orange-50 text-orange-800 before:bg-orange-500",
  standard:
    "border-slate-200 bg-slate-50 text-slate-700 before:bg-slate-400",
  low: "border-zinc-200 bg-zinc-50 text-zinc-600 before:bg-zinc-300",
};

const urgencyLabels: Record<Urgency, string> = {
  high: "High",
  standard: "Standard",
  low: "Low",
};

const stageLabels: Record<RequestStage, string> = {
  intake_received: "Intake received",
  additional_information_needed: "Information needed",
  inspection_scheduled: "Inspection scheduled",
  inspection_completed: "Inspection completed",
  adjuster_coordination: "Adjuster coordination",
  scope_or_coverage_pending: "Scope / coverage pending",
  repair_ready_to_schedule: "Repair ready",
  repair_scheduled: "Repair scheduled",
  completed: "Completed",
};

export function UrgencyBadge({
  urgency,
  compact = false,
}: {
  urgency: Urgency;
  compact?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap before:block before:size-1.5 before:rounded-full",
        compact ? "px-2 py-1 text-[10px]" : "px-2.5 py-1 text-xs",
        urgencyStyles[urgency],
      )}
    >
      {urgencyLabels[urgency]}
    </span>
  );
}

export function StageBadge({ stage }: { stage: RequestStage }) {
  const scheduled = stage === "inspection_scheduled";
  const completed = ["inspection_completed", "completed"].includes(stage);
  const informationNeeded = stage === "additional_information_needed";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap",
        completed && "border-emerald-200 bg-emerald-50 text-emerald-800",
        scheduled && "border-blue-200 bg-blue-50 text-blue-800",
        informationNeeded &&
          "border-amber-200 bg-amber-50 text-amber-800",
        !completed &&
          !scheduled &&
          !informationNeeded &&
          "border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)]",
      )}
    >
      {stageLabels[stage]}
    </span>
  );
}

export function getUrgencyLabel(urgency: Urgency): string {
  return urgencyLabels[urgency];
}

export function getStageLabel(stage: RequestStage): string {
  return stageLabels[stage];
}
