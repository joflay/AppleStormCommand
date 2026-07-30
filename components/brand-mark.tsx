import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--charcoal)] shadow-sm",
        className,
      )}
    >
      <svg
        className="size-6"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4 16.2 14 7l10 9.2"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8 14.2V22h12v-7.8"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="m15.1 11.5-3.2 5h3l-2 4.2 5-6h-3.1l2-3.2h-1.7Z"
          fill="#ef5b52"
        />
      </svg>
    </span>
  );
}
