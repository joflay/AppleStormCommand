import type { RequestStage, Urgency } from "@/lib/domain/schemas";
import { titleFromKey } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";

const urgencyStyles: Record<Urgency, string> = {
  high: "border-orange-200 bg-orange-50 text-orange-800",
  standard: "border-slate-200 bg-slate-50 text-slate-700",
  low: "border-stone-200 bg-stone-50 text-stone-600",
};

const stageStyles: Record<RequestStage, string> = {
  intake_received: "border-slate-200 bg-white text-slate-700",
  additional_information_needed:
    "border-amber-200 bg-amber-50 text-amber-800",
  inspection_scheduled: "border-emerald-200 bg-emerald-50 text-emerald-800",
  inspection_completed: "border-sky-200 bg-sky-50 text-sky-800",
  adjuster_coordination: "border-violet-200 bg-violet-50 text-violet-800",
  scope_or_coverage_pending:
    "border-indigo-200 bg-indigo-50 text-indigo-800",
  repair_ready_to_schedule:
    "border-cyan-200 bg-cyan-50 text-cyan-800",
  repair_scheduled: "border-teal-200 bg-teal-50 text-teal-800",
  completed: "border-stone-200 bg-stone-100 text-stone-700",
};

export function UrgencyBadge({
  urgency,
  className,
}: {
  urgency: Urgency;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-[0.02em]",
        urgencyStyles[urgency],
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          urgency === "high"
            ? "bg-orange-500"
            : urgency === "standard"
              ? "bg-slate-500"
              : "bg-stone-400",
        )}
      />
      {titleFromKey(urgency)}
    </span>
  );
}

export function StageBadge({
  stage,
  className,
}: {
  stage: RequestStage;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        stageStyles[stage],
        className,
      )}
    >
      {titleFromKey(stage)}
    </span>
  );
}
