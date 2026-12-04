import { Skeleton } from "@/components/tailgrids/core/skeleton";

function Lines({ count }: { count: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className="h-4 w-full rounded-md" />
      ))}
    </div>
  );
}

export function ReportSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div aria-busy="true" aria-live="polite" className="px-1 py-2">
        <span className="sr-only">Loading report.</span>
        <Lines count={5} />
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="mt-2 min-w-0 max-w-full space-y-2.5 px-2 pb-4 sm:mt-3 lg:px-4"
    >
      <span className="sr-only">Loading report.</span>
      <div className="flex flex-col items-center gap-2 py-1">
        <Skeleton className="h-6 w-52 rounded-md" />
        <Skeleton className="h-3.5 w-72 max-w-full rounded-md" />
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-lg border border-card-border bg-card-surface-area px-3 py-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex flex-col items-center gap-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28 max-w-full rounded-md" />
          </div>
        ))}
      </div>
      <section className="overflow-hidden rounded-lg border border-card-border bg-card-surface-area">
        <div className="border-b border-card-border bg-background-gray-secondary_alt_2 px-3 py-2.5">
          <Skeleton className="h-4 w-40 rounded-md" />
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-card-border md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2 px-3 py-2.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-20 rounded-md" />
            </div>
          ))}
        </div>
      </section>
      <section className="overflow-hidden rounded-lg border border-card-border bg-card-surface-area">
        <div className="border-b border-card-border bg-background-gray-secondary_alt_2 px-3 py-2.5">
          <Skeleton className="h-4 w-56 max-w-full rounded-md" />
        </div>
        <div className="space-y-3 px-3 py-3">
          <div className="flex gap-3">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-3 flex-1" />
            ))}
          </div>
          <Lines count={6} />
        </div>
      </section>
    </div>
  );
}
