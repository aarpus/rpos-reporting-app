"use client";

import { Button } from "@/components/tailgrids/core/button";
import { Card } from "@/components/tailgrids/core/card";
import { Skeleton } from "@/components/tailgrids/core/skeleton";
import { useStore } from "@/components/store/store-provider";
import { reportingQueryKey } from "@/lib/reporting/query-key";
import { useQuery } from "@tanstack/react-query";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/tailgrids/core/tooltip";
import { cn } from "@/utils/cn";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { LuEye } from "react-icons/lu";
import {
  RetailReportDateFilter,
  type RetailAppliedDateFilter,
} from "../../_components/retail-report-date-filter";
import {
  RetailReportTable,
  type RetailReportColumn,
} from "../../_components/retail-report-table";

function dateRange(applied: RetailAppliedDateFilter) {
  if (applied.kind === "single") {
    const day = applied.date.toString();
    return { from: day, to: day };
  }
  const ordered = applied.from.compare(applied.to) <= 0;
  return {
    from: (ordered ? applied.from : applied.to).toString(),
    to: (ordered ? applied.to : applied.from).toString(),
  };
}

function formatDayEndStamp(iso: string | null, timeZone: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${value("month")}-${value("day")}-${value("year")} ${value("hour")}:${value("minute")} ${value("dayPeriod").toUpperCase()}`;
}

type DayEndStatus = "OPEN" | "CLOSED";

type DayEndListRow = {
  id: string;
  batch_code: string;
  status: DayEndStatus;
  business_date: string;
  batch_start: string | null;
  batch_end: string | null;
  terminal_name: string | null;
};

type DisplayRow = {
  id: string;
  endedAt: string;
  terminal: string;
  batch: string;
  status: DayEndStatus;
};

const listHead = "px-3 py-2 text-left align-middle text-[13px] leading-5 font-medium";
const listCell = "px-3 py-2 text-left align-middle text-[13px] leading-5 text-text-primary";

function StatusBadge({ status }: { status: DayEndStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs leading-4 font-semibold",
        status === "CLOSED"
          ? "bg-badge-success-background text-badge-success-text"
          : "bg-background-gray-secondary_alt_2 text-text-secondary",
      )}
    >
      {status}
    </span>
  );
}

function ViewBatchButton({ row }: { row: DisplayRow }) {
  const router = useRouter();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={`View day end report for batch ${row.batch}`}
          iconOnly
          size="xs"
          appearance="outline"
          onPress={() => router.push(`/report/day-end-report/${row.id}`)}
        >
          <LuEye />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="block">
        <p>View day end report</p>
      </TooltipContent>
    </Tooltip>
  );
}

const columns: RetailReportColumn<DisplayRow>[] = [
  { id: "ended", header: "Day End Date", cell: (row) => row.endedAt, headerClassName: listHead, cellClassName: cn(listCell, "whitespace-nowrap") },
  { id: "terminal", header: "Terminal", cell: (row) => row.terminal, headerClassName: listHead, cellClassName: cn(listCell, "whitespace-nowrap") },
  { id: "batch", header: "Batch #", cell: (row) => row.batch, headerClassName: listHead, cellClassName: cn(listCell, "font-medium tabular-nums whitespace-nowrap") },
  { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} />, headerClassName: listHead, cellClassName: listCell },
  {
    id: "action",
    header: "Action",
    cell: (row) => (
      <div className="flex justify-center">
        <ViewBatchButton row={row} />
      </div>
    ),
    headerClassName: cn(listHead, "w-px text-center"),
    cellClassName: cn(listCell, "w-px"),
  },
];

function DayEndListSkeleton() {
  const widths = ["w-36", "w-24", "w-14", "w-16", "w-8"];
  return (
    <Card aria-busy="true" className="overflow-hidden p-0">
      <span className="sr-only">Loading report.</span>
      <div className="divide-y divide-card-border">
        <div className="flex items-center gap-8 bg-background-gray-secondary_alt_2 px-3 py-3">
          {widths.map((width, index) => (
            <Skeleton key={`head-${index}`} className={cn("h-3.5", width)} />
          ))}
        </div>
        {Array.from({ length: 5 }, (_, row) => (
          <div key={row} className="flex items-center gap-8 px-3 py-3">
            {widths.map((width, index) => (
              <Skeleton key={`${row}-${index}`} className={cn("h-3.5", width)} />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 border-t border-card-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-52" />
      </div>
    </Card>
  );
}

type DayEndListResponse = {
  timezone: string;
  rows: DayEndListRow[];
};

export default function DayEndReportView() {
  const { selectedStore } = useStore();
  const [applied, setApplied] = useState<RetailAppliedDateFilter | null>(null);
  const range = useMemo(() => (applied ? dateRange(applied) : null), [applied]);
  const storeCode = selectedStore?.storeCode ?? "";
  const report = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "restaurant-day-end", ...range }),
    enabled: Boolean(storeCode && range),
    queryFn: async ({ signal }): Promise<DayEndListResponse> => {
      const params = new URLSearchParams({
        store_code: storeCode,
        from: range?.from ?? "",
        to: range?.to ?? "",
      });
      const response = await fetch(`/api/reporting/restaurant/day-end?${params}`, { signal, cache: "no-store" });
      const body = (await response.json()) as DayEndListResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load day-end batches.");
      return body;
    },
  });
  const timezone = report.data?.timezone ?? selectedStore?.timezone ?? "UTC";
  const batches = useMemo(
    () =>
      (report.data?.rows ?? []).map((row) => ({
        id: row.id,
        endedAt: formatDayEndStamp(row.batch_end ?? row.batch_start, timezone) || row.business_date,
        terminal: row.terminal_name ?? "",
        batch: row.batch_code,
        status: row.status,
      })),
    [report.data, timezone],
  );
  return (
      <div className="mt-2 space-y-2 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:mt-3 sm:space-y-2.5 lg:px-4">
        <div>
          <h1 className="text-[22px] leading-7 font-semibold text-text-primary">
            Day End Report
          </h1>
          <p className="text-[13px] leading-5 text-text-secondary">
            Search day-end batches and open the complete report
          </p>
        </div>

        <RetailReportDateFilter
          onSearch={setApplied}
          onReset={() => setApplied(null)}
          searchLabel="Generate report"
          searchAppearance="fill"
        />

        {applied && report.error ? (
          <div role="alert" className="text-[13px] text-error-500">
            {report.error.message}{" "}
            <Button size="xs" appearance="outline" onPress={() => void report.refetch()}>
              Retry
            </Button>
          </div>
        ) : null}
        {applied && storeCode && report.isFetching && batches.length === 0 && !report.error ? (
          <DayEndListSkeleton />
        ) : (
          <RetailReportTable
            columns={columns}
            rows={applied && storeCode ? batches : []}
            rowKey={(row) => row.id}
            recordLabel="batches"
            minWidthClassName="min-w-full"
            emptyMessage={
              !applied
                ? "Search a date to see day-end batches."
                : !storeCode
                  ? "Select a restaurant store to see day-end batches."
                  : "No day-end batches found for the selected dates."
            }
          />
        )}
      </div>
  );
}
