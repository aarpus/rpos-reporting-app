"use client";

import { Button } from "@/components/tailgrids/core/button";
import { Card } from "@/components/tailgrids/core/card";
import {
  Dialog,
  DialogBody,
  DialogHeader,
  DialogTitle,
} from "@/components/tailgrids/core/dialog";
import {
  Select,
  SelectContent,
  SelectIndicator,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/tailgrids/core/select";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/tailgrids/core/tooltip";
import { useStore } from "@/components/store/store-provider";
import { reportingQueryKey } from "@/lib/reporting/query-key";
import { cn } from "@/utils/cn";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  LuChevronLeft,
  LuChevronRight,
  LuClock3,
  LuCoffee,
  LuDollarSign,
  LuEye,
  LuLogOut,
  LuUserCheck,
  LuUsers,
} from "react-icons/lu";
import {
  RetailReportDateFilter,
  type RetailAppliedDateFilter,
} from "../../_components/retail-report-date-filter";
import { ReportSkeleton } from "../../_components/report-skeleton";
import { groupByOptions, reportTypeOptions, type ClockSession } from "./data";

type ClockChoices = {
  employee: string;
  reportType: string;
  groupBy: string;
};

const defaultChoices: ClockChoices = {
  employee: "All Employees",
  reportType: "Date",
  groupBy: "Batchwise",
};

function dateRange(date: RetailAppliedDateFilter) {
  if (date.kind === "single") {
    const day = date.date.toString();
    return { from: day, to: day };
  }
  const ordered = date.from.compare(date.to) <= 0;
  return {
    from: (ordered ? date.from : date.to).toString(),
    to: (ordered ? date.to : date.from).toString(),
  };
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-sm font-normal text-text-secondary">
        {label}:
      </span>
      <Select
        aria-label={label}
        value={value}
        onChange={(key) => onChange(String(key))}
      >
        <SelectTrigger size="sm" className="h-9 w-44 py-1 text-sm">
          <SelectValue />
          <SelectIndicator />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} id={option} textValue={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function durationMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatDuration(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

type ClockBreak = { start: string; end: string; duration: string };
type ClockApiRow = {
  id: string;
  business_date: string;
  employee_name: string;
  status: "CLOCK_IN" | "CLOCKED_OUT";
  clock_in: string;
  clock_out: string | null;
  total_break: string;
  total_work: string;
  total_tip: string;
  breaks: ClockBreak[];
};
type ViewSession = ClockSession & { tip: string };

function dateLabel(value: string) {
  const [year, month, day] = value.split("-");
  return `${month}/${day}/${year}`;
}

function tipCents(value: string) {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  const cents = BigInt(whole || "0") * BigInt(100) + BigInt((fraction + "00").slice(0, 2));
  return negative ? -cents : cents;
}

function formatTip(cents: bigint) {
  const negative = cents < BigInt(0);
  const absolute = negative ? -cents : cents;
  const text = `${absolute / BigInt(100)}.${(absolute % BigInt(100)).toString().padStart(2, "0")}`;
  return negative ? `-${text}` : text;
}

function toSession(row: ClockApiRow): ViewSession {
  const status = row.status === "CLOCK_IN" ? "Clock In" : "Clocked Out";
  return {
    id: Number(row.id),
    dateKey: row.business_date,
    dateLabel: dateLabel(row.business_date),
    employee: row.employee_name,
    status,
    clockIn: row.clock_in,
    clockOut: row.clock_out ?? "-",
    totalBreak: row.total_break,
    totalWork: row.total_work,
    totalTip: Number(row.total_tip),
    tip: row.total_tip,
    breaks: row.breaks,
  };
}

function combineDaily(rows: ViewSession[]) {
  const grouped = new Map<string, ViewSession>();
  for (const row of rows) {
    const key = `${row.dateKey}\u0000${row.employee}`;
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, { ...row, breaks: [...row.breaks] });
      continue;
    }
    current.breaks = [...current.breaks, ...row.breaks];
    current.totalBreak = formatDuration(durationMinutes(current.totalBreak) + durationMinutes(row.totalBreak));
    current.totalWork = formatDuration(durationMinutes(current.totalWork) + durationMinutes(row.totalWork));
    current.tip = formatTip(tipCents(current.tip) + tipCents(row.tip));
    current.totalTip = Number(current.tip);
    if (row.clockIn < current.clockIn) current.clockIn = row.clockIn;
    if (row.status === "Clock In" || current.status === "Clock In") {
      current.status = "Clock In";
      current.clockOut = "-";
    } else if (row.clockOut > current.clockOut) {
      current.clockOut = row.clockOut;
    }
  }
  return [...grouped.values()];
}

function sortSessions(rows: ViewSession[], reportType: string) {
  return [...rows].sort((left, right) => {
    if (reportType === "Employee") {
      const name = left.employee.localeCompare(right.employee);
      if (name !== 0) return name;
    }
    if (left.dateKey !== right.dateKey) return right.dateKey.localeCompare(left.dateKey);
    return right.clockIn.localeCompare(left.clockIn);
  });
}

function StatusBadge({ status }: { status: ClockSession["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
        status === "Clock In"
          ? "bg-badge-success-background text-badge-success-text"
          : "bg-background-gray-secondary_alt_2 text-text-secondary",
      )}
    >
      {status}
    </span>
  );
}

function SessionDialog({
  session,
  onOpenChange,
}: {
  session: ClockSession | null;
  onOpenChange: (isOpen: boolean) => void;
}) {
  const breakRows = session?.breaks ?? [];

  return (
    <>
      {session && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]"
          aria-hidden
        />
      )}
      <Dialog
        isOpen={Boolean(session)}
        onOpenChange={onOpenChange}
        className="z-[60] max-h-[calc(100vh-2rem)] max-w-128 overflow-y-auto p-0"
      >
        {session && (
          <>
            <DialogHeader className="border-b border-card-border px-5 py-4 pr-14">
              <DialogTitle>Clock session detail</DialogTitle>
              <p className="text-xs text-text-tertiary">{session.dateLabel}</p>
            </DialogHeader>
            <DialogBody className="space-y-4 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-text-primary">
                    {session.employee}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-text-tertiary">
                    Work date
                  </p>
                </div>
                <StatusBadge status={session.status} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-card-border bg-background-gray-secondary_alt_2 px-3 py-2">
                  <p className="text-[10px] text-text-tertiary">Clock in</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-text-primary">
                    {session.clockIn}
                  </p>
                </div>
                <div className="rounded-lg border border-card-border bg-background-gray-secondary_alt_2 px-3 py-2">
                  <p className="text-[10px] text-text-tertiary">Clock out</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-text-primary">
                    {session.clockOut}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-text-secondary">
                  Breaks (HH:MM)
                </p>
                <div className="overflow-hidden rounded-lg border border-card-border">
                  <table className="w-full text-xs">
                    <thead className="bg-background-gray-secondary_alt_2 text-text-tertiary">
                      <tr>
                        <th className="px-2 py-1.5 text-left font-semibold">
                          #
                        </th>
                        <th className="px-2 py-1.5 text-left font-semibold">
                          Start
                        </th>
                        <th className="px-2 py-1.5 text-left font-semibold">
                          End
                        </th>
                        <th className="px-2 py-1.5 text-right font-semibold">
                          Duration
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-card-border text-text-secondary">
                      {breakRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-2 py-3 text-center text-text-tertiary">
                            No breaks
                          </td>
                        </tr>
                      ) : (
                        breakRows.map((item, index) => (
                          <tr key={`${item.start}-${item.end}-${index}`}>
                            <td className="px-2 py-1.5">{index + 1}</td>
                            <td className="px-2 py-1.5 tabular-nums">{item.start}</td>
                            <td className="px-2 py-1.5 tabular-nums">{item.end}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{item.duration}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-card-border pt-4">
                <div className="rounded-lg border border-card-border px-3 py-2">
                  <p className="text-[10px] text-text-tertiary">Total work</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-success-500">
                    {session.totalWork}
                  </p>
                </div>
                <div className="rounded-lg border border-card-border px-3 py-2">
                  <p className="text-[10px] text-text-tertiary">Total break</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-warning-500">
                    {session.totalBreak}
                  </p>
                </div>
              </div>
            </DialogBody>
          </>
        )}
      </Dialog>
    </>
  );
}

export default function EmployeeClockReport() {
  const { selectedStore } = useStore();
  const [draft, setDraft] = useState<ClockChoices>(defaultChoices);
  const [applied, setApplied] = useState<(ClockChoices & { date: RetailAppliedDateFilter }) | null>(null);
  const [selectedSession, setSelectedSession] = useState<ViewSession | null>(null);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const storeCode = selectedStore?.storeCode ?? "";
  const restaurant = selectedStore?.storeType !== "RETAIL";
  const range = applied ? dateRange(applied.date) : null;
  const from = range?.from ?? "";
  const to = range?.to ?? "";
  const report = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "restaurant-employee-clock", from, to }),
    enabled: Boolean(storeCode && restaurant && from && to),
    queryFn: async ({ signal }): Promise<{ rows: ClockApiRow[] }> => {
      const params = new URLSearchParams({ store_code: storeCode, from, to });
      const response = await fetch(`/api/reporting/restaurant/employee-clock?${params}`, { signal, cache: "no-store" });
      const body = (await response.json()) as { rows: ClockApiRow[]; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load clock sessions.");
      return body;
    },
  });

  const loaded = useMemo(() => (report.data?.rows ?? []).map(toSession), [report.data]);
  const employeeChoices = useMemo(() => {
    const names = new Set(loaded.map((row) => row.employee));
    if (draft.employee !== "All Employees") names.add(draft.employee);
    return ["All Employees", ...[...names].sort((left, right) => left.localeCompare(right))];
  }, [loaded, draft.employee]);
  const rows = useMemo(() => {
    if (!applied) return [];
    const matched = loaded.filter((session) => applied.employee === "All Employees" || applied.employee === session.employee);
    const grouped = applied.groupBy === "Daily" ? combineDaily(matched) : matched;
    return sortSessions(grouped, applied.reportType);
  }, [applied, loaded]);

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedRows = rows.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const fromRow = rows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const toRow = Math.min(currentPage * pageSize, rows.length);
  const uniqueEmployees = new Set(rows.map((row) => row.employee)).size;
  const activeEmployees = new Set(
    rows.filter((row) => row.status === "Clock In").map((row) => row.employee),
  ).size;
  const totalWork = formatDuration(
    rows.reduce((sum, row) => sum + durationMinutes(row.totalWork), 0),
  );
  const totalTip = formatTip(rows.reduce((sum, row) => sum + tipCents(row.tip), BigInt(0)));

  function search(date: RetailAppliedDateFilter) {
    setApplied({ ...draft, date });
    setPage(1);
  }

  function resetFilters() {
    setDraft(defaultChoices);
    setApplied(null);
    setPage(1);
  }

  const stats = [
    {
      label: "Total employees",
      value: String(uniqueEmployees),
      icon: LuUsers,
      accentClass: "border-t-primary-500",
      iconClass: "bg-badge-primary-background text-badge-primary-icon-color",
    },
    {
      label: "Active now",
      value: String(activeEmployees),
      icon: LuUserCheck,
      accentClass: "border-t-success-500",
      iconClass: "bg-badge-success-background text-badge-success-icon-color",
    },
    {
      label: "On break",
      value: "0",
      icon: LuCoffee,
      accentClass: "border-t-orange-500",
      iconClass: "bg-badge-orange-background text-badge-orange-icon-color",
    },
    {
      label: "Clocked out",
      value: String(
        rows.filter((row) => row.status === "Clocked Out").length,
      ),
      icon: LuLogOut,
      accentClass: "border-t-error-500",
      iconClass: "bg-badge-error-background text-badge-error-icon-color",
    },
    {
      label: "Total work hours",
      value: totalWork,
      icon: LuClock3,
      accentClass: "border-t-info-500",
      iconClass: "bg-badge-sky-background text-badge-sky-icon-color",
    },
    {
      label: "Total tip",
      value: `$${totalTip}`,
      icon: LuDollarSign,
      accentClass: "border-t-violet-500",
      iconClass: "bg-badge-violet-background text-badge-violet-icon-color",
    },
  ];

  return (
    <div className="mt-2 space-y-2 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:mt-3 sm:space-y-2.5 lg:px-4">
      <div>
        <h1 className="text-lg leading-6 font-semibold text-text-primary sm:text-xl">
          Employee Clock-In / Clock-Out
        </h1>
        <p className="text-[11px] text-text-tertiary">
          Review employee attendance, work time and break activity
        </p>
      </div>

      <RetailReportDateFilter
        onSearch={search}
        onReset={resetFilters}
        searchLabel="Generate report"
        searchAppearance="fill"
        extraFields={
          <>
            <FilterSelect
              label="Employee"
              value={draft.employee}
              options={employeeChoices}
              onChange={(employee) => setDraft((current) => ({ ...current, employee }))}
            />
            <FilterSelect
              label="Report type"
              value={draft.reportType}
              options={reportTypeOptions}
              onChange={(reportType) => setDraft((current) => ({ ...current, reportType }))}
            />
            <FilterSelect
              label="Group by"
              value={draft.groupBy}
              options={groupByOptions}
              onChange={(groupBy) => setDraft((current) => ({ ...current, groupBy }))}
            />
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className={cn("border-t-2 p-3", stat.accentClass)}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg",
                    stat.iconClass,
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-text-tertiary">
                    {stat.label}
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-text-primary">
                    {stat.value}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="overflow-hidden p-0">
        {!storeCode ? (
          <p className="px-6 py-10 text-center text-sm text-text-tertiary">Select a restaurant store to see clock sessions.</p>
        ) : !restaurant ? (
          <p className="px-6 py-10 text-center text-sm text-text-tertiary">Employee clock reporting is available for restaurant stores.</p>
        ) : !applied ? (
          <p className="px-6 py-10 text-center text-sm text-text-tertiary">
            Select a single date or a date range, then generate the report.
          </p>
        ) : report.isFetching && !report.data ? (
          <ReportSkeleton compact />
        ) : report.error ? (
          <div role="alert" className="flex flex-wrap items-center justify-center gap-3 px-6 py-10 text-center text-sm text-error-500">
            <span>{report.error instanceof Error ? report.error.message : "Unable to load clock sessions."}</span>
            <Button size="xs" appearance="outline" onPress={() => void report.refetch()}>
              Retry
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-text-tertiary">
            No clock sessions found for the selected filters.
          </p>
        ) : (
          <>
            <TableRoot className="w-full min-w-[62rem] rounded-none border-none">
              <TableHeader className="bg-background-gray-secondary_alt_2">
                <TableRow className="[&_th]:border-t">
                  {[
                    "#",
                    "Date",
                    "Employee",
                    "Status",
                    "Clock in",
                    "Clock out",
                    "Break count",
                    "Total break",
                    "Total work",
                    "Total tip",
                    "Action",
                  ].map((label) => (
                    <TableHead
                      key={label}
                      className="px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-text-secondary"
                    >
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedRows.map((row, index) => (
                  <TableRow key={`${row.dateKey}-${row.employee}-${row.id}-${row.clockIn}`}>
                    <TableCell className="px-3 py-2.5 text-xs tabular-nums">
                      {(currentPage - 1) * pageSize + index + 1}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs whitespace-nowrap">
                      {row.dateLabel}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs font-medium whitespace-nowrap text-text-primary">
                      {row.employee}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs tabular-nums">
                      {row.clockIn}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs tabular-nums">
                      {row.clockOut}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs tabular-nums">
                      {row.breaks.length}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs tabular-nums">
                      {row.totalBreak}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs font-medium tabular-nums text-text-primary">
                      {row.totalWork}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs tabular-nums">
                      ${row.tip}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            aria-label={`View ${row.employee} clock session`}
                            iconOnly
                            size="xs"
                            appearance="outline"
                            onPress={() => setSelectedSession(row)}
                          >
                            <LuEye />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent className="block">
                          <p>View clock session</p>
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableRoot>

            <div className="flex flex-col gap-3 border-t border-card-border px-3 py-3 lg:flex-row lg:items-center lg:justify-between">
              <p className="text-center text-xs text-text-tertiary sm:text-left">
                Showing {fromRow} to {toRow} of {rows.length} clock sessions
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center justify-center gap-2">
                  <span className="whitespace-nowrap text-xs text-text-secondary">
                    Rows per page:
                  </span>
                  <Select
                    aria-label="Rows per page"
                    value={String(pageSize)}
                    onChange={(value) => {
                      setPage(1);
                      setPageSize(Number(value));
                    }}
                  >
                    <SelectTrigger size="sm" className="h-8 w-20 py-1 text-xs">
                      <SelectValue />
                      <SelectIndicator />
                    </SelectTrigger>
                    <SelectContent>
                      {[10, 20, 50].map((value) => (
                        <SelectItem
                          key={value}
                          id={String(value)}
                          textValue={String(value)}
                        >
                          {value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <nav
                  aria-label="Clock session table pagination"
                  className="flex items-center justify-center gap-1.5"
                >
                  <Button
                    size="xs"
                    appearance="outline"
                    iconOnly
                    className="size-8"
                    aria-label="Previous page"
                    disabled={currentPage <= 1}
                    onPress={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    <LuChevronLeft />
                  </Button>
                  <span className="min-w-20 text-center text-xs font-medium tabular-nums text-text-secondary">
                    Page {currentPage} of {pageCount}
                  </span>
                  <Button
                    size="xs"
                    appearance="outline"
                    iconOnly
                    className="size-8"
                    aria-label="Next page"
                    disabled={currentPage >= pageCount}
                    onPress={() =>
                      setPage((value) => Math.min(pageCount, value + 1))
                    }
                  >
                    <LuChevronRight />
                  </Button>
                </nav>
              </div>
            </div>
          </>
        )}
      </Card>

      <SessionDialog
        session={selectedSession}
        onOpenChange={(isOpen) => !isOpen && setSelectedSession(null)}
      />
    </div>
  );
}
