"use client";

import { Breadcrumbs } from "@/components/tailgrids/core/breadcrumbs";
import { Button } from "@/components/tailgrids/core/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/tailgrids/core/tooltip";
import { useStore } from "@/components/store/store-provider";
import { reportingQueryKey } from "@/lib/reporting/query-key";
import { cn } from "@/utils/cn";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { LuEye } from "react-icons/lu";
import { ReportSkeleton } from "../../_components/report-skeleton";
import {
  RetailReportDateFilter,
  todayRetailSingleDateFilter,
  type RetailAppliedDateFilter,
} from "../../_components/retail-report-date-filter";
import {
  RetailReportTable,
  type RetailReportColumn,
} from "../../_components/retail-report-table";
import { formatShiftStamp } from "../../shift-report/_components/retail-shift-data";

type DayEndStatus = "Close" | "Open";

type DayEndListRow = {
  id: string;
  batch_number: number;
  start_date_time: string;
  end_date_time: string | null;
  status: DayEndStatus;
};

type DayEndListResponse = {
  timezone: string;
  rows: DayEndListRow[];
};

type DisplayRow = {
  id: string;
  batch: number;
  startLabel: string;
  endLabel: string;
  status: DayEndStatus;
};

function StatusBadge({ status }: { status: DayEndStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs leading-4 font-semibold",
        status === "Close"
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
          aria-label={`View batch ${row.batch}`}
          iconOnly
          size="xs"
          appearance="outline"
          onPress={() => router.push(`/report/day-end-report/${row.id}`)}
        >
          <LuEye />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="block">
        <p>View batch</p>
      </TooltipContent>
    </Tooltip>
  );
}

const listHead = "py-2 text-[13px] leading-5 font-medium";
const listCell = "py-2 text-[13px] leading-5 text-text-primary";

const columns: RetailReportColumn<DisplayRow>[] = [
  { id: "batch", header: "#", cell: (row) => row.batch, headerClassName: listHead, cellClassName: cn(listCell, "tabular-nums") },
  { id: "start", header: "Batch Start Date/Time", cell: (row) => row.startLabel, headerClassName: listHead, cellClassName: cn(listCell, "whitespace-nowrap") },
  { id: "end", header: "Batch End Date/Time", cell: (row) => row.endLabel, headerClassName: listHead, cellClassName: cn(listCell, "whitespace-nowrap") },
  { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} />, headerClassName: listHead, cellClassName: listCell },
  { id: "view", header: "View", cell: (row) => <ViewBatchButton row={row} />, headerClassName: listHead, cellClassName: listCell },
];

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

export default function RetailDayEndList() {
  const { selectedStore } = useStore();
  const [applied, setApplied] = useState<RetailAppliedDateFilter | null>(() =>
    todayRetailSingleDateFilter(selectedStore?.timezone),
  );
  const range = useMemo(() => (applied ? dateRange(applied) : null), [applied]);
  const storeCode = selectedStore?.storeCode ?? "";
  const report = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "day-end", range }),
    enabled: Boolean(storeCode && range),
    queryFn: async ({ signal }): Promise<DayEndListResponse> => {
      const params = new URLSearchParams({
        store_code: storeCode,
        from: range?.from ?? "",
        to: range?.to ?? "",
      });
      const response = await fetch(`/api/reporting/retail/day-end?${params}`, { signal, cache: "no-store" });
      const body = (await response.json()) as DayEndListResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load batches.");
      return body;
    },
  });

  const rows = useMemo(() => {
    const timezone = report.data?.timezone ?? selectedStore?.timezone ?? "UTC";
    return (report.data?.rows ?? []).map((row) => ({
      id: row.id,
      batch: row.batch_number,
      startLabel: formatShiftStamp(row.start_date_time, timezone),
      endLabel: formatShiftStamp(row.end_date_time, timezone),
      status: row.status,
    }));
  }, [report.data, selectedStore?.timezone]);

  const emptyMessage = !applied
    ? "Search a date to see batches."
    : "No batches found for the selected date.";

  return (
    <div className="min-h-full pb-6">
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <h1 className="text-[22px] leading-7 font-semibold text-text-primary">Day-End Report</h1>
        <Breadcrumbs
          dividerType="slash"
          items={[
            { href: "/", label: "Dashboard" },
            { href: "/report/day-end-report", label: "Day-End Report" },
          ]}
        />
      </div>
      <div className="space-y-4 px-3 sm:px-5">
        <RetailReportDateFilter
          initialFilter={applied}
          onSearch={setApplied}
          onReset={() => setApplied(null)}
        />
        {applied && report.error ? (
          <div role="alert" className="text-sm text-error-500">
            {report.error.message}{" "}
            <Button size="xs" appearance="outline" onPress={() => void report.refetch()}>
              Retry
            </Button>
          </div>
        ) : null}
        {applied && report.isFetching && rows.length === 0 ? (
          <ReportSkeleton />
        ) : (
          <RetailReportTable
            columns={columns}
            rows={applied ? rows : []}
            rowKey={(row) => row.id}
            recordLabel="batches"
            minWidthClassName="min-w-[44rem]"
            emptyMessage={emptyMessage}
          />
        )}
      </div>
    </div>
  );
}
