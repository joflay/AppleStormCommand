import { cn } from "@/lib/utils";

type StormCommandMarkProps = {
  className?: string;
  compact?: boolean;
  showIcon?: boolean;
};

export function StormCommandMark({
  className,
  compact = false,
  showIcon = true,
}: StormCommandMarkProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {showIcon ? (
        <span
          aria-hidden="true"
          className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--charcoal)] text-white shadow-sm"
        >
          <svg viewBox="0 0 40 40" className="size-8" fill="none">
            <path
              d="M7.5 22.2 20 12l12.5 10.2"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M11.5 20.5V30h17v-9.5"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M5 8.8h12.6M8 5.5h17M27.4 8.8H35"
              stroke="#e35c54"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </span>
      ) : null}
      {!compact && (
        <span className="leading-none">
          <span className="block text-[10px] font-bold tracking-[0.24em] text-[var(--brand)] uppercase">
            Apple
          </span>
          <span className="mt-1 block text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Storm Command
          </span>
        </span>
      )}
    </div>
  );
}
