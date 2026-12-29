"use client";

import { Button } from "@/components/tailgrids/core/button";
import {
  Select,
  SelectContent,
  SelectIndicator,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/tailgrids/core/select";
import { useStore } from "@/components/store/store-provider";
import { reportingQueryKey } from "@/lib/reporting/query-key";
import { cn } from "@/utils/cn";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useEffect, useMemo, useState } from "react";
import { LuRotateCcw } from "react-icons/lu";
import { ReportSkeleton } from "../../_components/report-skeleton";
import {
  RestaurantDayEndSections,
  type RestaurantDayEndSectionsData,
} from "../../day-end-report/_components/restaurant-day-end-detail";

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

type MonthOption = { id: string; label: string };
type AppliedMonth = { from: string; to: string; title: string };
type MonthResponse = {
  timezone: string;
  batch_count: number;
  day_end: RestaurantDayEndSectionsData;
};

function monthKey(year: number, monthIndex: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function formatDay(date: Date) {
  return `${String(date.getDate()).padStart(2, "0")}-${SHORT_MONTHS[date.getMonth()]}-${date.getFullYear()}`;
}

function monthsForYear(year: number, now: Date): MonthOption[] {
  const lastIndex = year === now.getFullYear() ? now.getMonth() : MONTH_LABELS.length - 1;
  return MONTH_LABELS.slice(0, lastIndex + 1).map((label, monthIndex) => ({
    id: monthKey(year, monthIndex),
    label,
  }));
}

function printedAtLabel(date: Date) {
  const hours24 = date.getHours();
  const hours = String(hours24 % 12 || 12).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day} ${hours}:${minutes} ${hours24 >= 12 ? "PM" : "AM"}`;
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-sm font-normal text-text-secondary">{label}</span>
      <Select aria-label={label} value={value} onChange={(key) => onChange(String(key))}>
        <SelectTrigger size="sm" className={cn("h-9 min-w-32 border-card-border bg-card-surface-area text-sm")}>
          <SelectValue />
          <SelectIndicator />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.id} id={option.id} textValue={option.label}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function RestaurantMonthEndReport() {
  const { data: session } = useSession();
  const { selectedStore } = useStore();
  const now = useMemo(() => new Date(), []);
  const years = useMemo(() => [String(now.getFullYear()), String(now.getFullYear() - 1)], [now]);
  const [draftYear, setDraftYear] = useState(years[0] ?? "");
  const [draftMonth, setDraftMonth] = useState("");
  const [applied, setApplied] = useState<AppliedMonth | null>(null);
  const [printedAt, setPrintedAt] = useState("");
  const storeCode = selectedStore?.storeCode ?? "";
  const availableMonths = useMemo(
    () => (draftYear ? monthsForYear(Number(draftYear), now) : []),
    [draftYear, now],
  );
  const report = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "restaurant-month-end", from: applied?.from, to: applied?.to }),
    enabled: Boolean(storeCode && applied),
    queryFn: async ({ signal }): Promise<MonthResponse> => {
      const params = new URLSearchParams({
        store_code: storeCode,
        from: applied?.from ?? "",
        to: applied?.to ?? "",
      });
      const response = await fetch(`/api/reporting/restaurant/month-end?${params}`, { signal, cache: "no-store" });
      const body = (await response.json()) as MonthResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load this month.");
      return body;
    },
  });

  useEffect(() => {
    if (!availableMonths.length) {
      setDraftMonth("");
      return;
    }
    setDraftMonth((current) =>
      availableMonths.some((month) => month.id === current) ? current : (availableMonths[availableMonths.length - 1]?.id ?? ""),
    );
  }, [availableMonths]);

  useEffect(() => {
    if (applied) setPrintedAt(printedAtLabel(new Date()));
  }, [applied]);

  function changeYear(year: string) {
    setDraftYear(year);
    const months = monthsForYear(Number(year), now);
    setDraftMonth(months[months.length - 1]?.id ?? "");
  }

  function resetFilters() {
    const firstYear = years[0] ?? "";
    setDraftYear(firstYear);
    const months = firstYear ? monthsForYear(Number(firstYear), now) : [];
    setDraftMonth(months[months.length - 1]?.id ?? "");
    setApplied(null);
  }

  function searchMonth() {
    const [yearText, monthText] = draftMonth.split("-");
    const year = Number(yearText);
    const month = Number(monthText);
    if (!year || !month) return;
    const start = new Date(year, month - 1, 1, 12);
    const end = new Date(year, month, 0, 12);
    const stamp = `${yearText}-${monthText}`;
    setApplied({
      from: `${stamp}-01`,
      to: `${stamp}-${String(end.getDate()).padStart(2, "0")}`,
      title: `${formatDay(start)} To ${formatDay(end)}`,
    });
  }

  const month = report.data;
  const dayEnd = month?.day_end;

  return (
    <div className="mt-2 min-w-0 max-w-full space-y-2.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:mt-3 lg:px-4">
      <div>
        <h1 className="text-[22px] leading-7 font-semibold text-text-primary">Month End Report</h1>
        <p className="text-[13px] leading-5 text-text-secondary">Select a year and month, then search the report.</p>
      </div>

      <section className="rounded-xl border border-card-border bg-card-surface-area px-4 py-4 shadow-xs sm:px-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          <FilterSelect
            label="Year:"
            value={draftYear}
            options={years.map((year) => ({ id: year, label: year }))}
            onChange={changeYear}
          />
          <FilterSelect label="Month:" value={draftMonth} options={availableMonths} onChange={setDraftMonth} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" className="h-9 px-4" disabled={!draftMonth} onPress={searchMonth}>
            Search Report
          </Button>
          <Button size="sm" appearance="outline" className="h-9 gap-1.5 px-4 [&>svg]:size-3.5" onPress={resetFilters}>
            <LuRotateCcw /> Reset
          </Button>
        </div>
      </section>

      {applied === null ? (
        <div className="rounded-lg border border-dashed border-card-border bg-card-surface-area px-5 py-10 text-center">
          <p className="text-[13px] leading-5 font-medium text-text-secondary">Select a year and month, then search the report.</p>
        </div>
      ) : !storeCode ? (
        <p className="text-[13px] leading-5 text-text-secondary">Select a restaurant store to open this month-end report.</p>
      ) : report.isFetching ? (
        <ReportSkeleton />
      ) : report.error ? (
        <div role="alert" className="text-[13px] leading-5 text-error-500">
          {report.error.message}{" "}
          <Button size="xs" appearance="outline" onPress={() => void report.refetch()}>
            Retry
          </Button>
        </div>
      ) : !month || month.batch_count === 0 || !dayEnd ? (
        <div className="rounded-lg border border-dashed border-card-border bg-card-surface-area px-5 py-10 text-center">
          <p className="text-[13px] leading-5 font-medium text-text-secondary">No day-end data found for the selected month.</p>
        </div>
      ) : (
        <div className="min-w-0 space-y-2.5">
          <header className="rounded-lg border border-card-border bg-card-surface-area px-4 py-4 sm:px-6">
            <p className="text-center text-sm leading-5 font-semibold text-text-primary">{selectedStore?.name ?? storeCode}</p>
            <h2 className="text-center text-sm leading-5 font-semibold tracking-wide text-text-primary uppercase">Month End Report</h2>
            <p className="text-center text-[13px] leading-5 text-text-secondary">{applied.title}</p>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-card-border pt-3 text-[13px] leading-5 text-text-secondary">
              <span>Date Time: {printedAt}</span>
              <span className="text-right">User Name: {session?.user?.name ?? ""}</span>
            </div>
          </header>
          <RestaurantDayEndSections dayEnd={dayEnd} />
        </div>
      )}
    </div>
  );
}
