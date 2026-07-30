export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="h-16 animate-pulse border-b border-[var(--line)] bg-white/80" />
      <main className="mx-auto max-w-[1600px] space-y-5 px-5 py-6">
        <div className="h-20 animate-pulse rounded-2xl bg-white" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-[var(--line)] bg-white"
            />
          ))}
        </div>
        <div className="h-[480px] animate-pulse rounded-2xl border border-[var(--line)] bg-white" />
      </main>
    </div>
  );
}
