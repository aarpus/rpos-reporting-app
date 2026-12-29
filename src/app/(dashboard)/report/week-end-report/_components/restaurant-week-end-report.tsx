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
const PAST_MONTH_COUNT = 24;

type MonthOption = { id: string; label: string; year: number; monthIndex: number };
type WeekOption = { id: string; label: string; start: Date; end: Date };
type AppliedWeek = { from: string; to: string; title: string };
type WeekResponse = {
  timezone: string;
  batch_count: number;
  terminals: string[];
  day_end: RestaurantDayEndSectionsData;
};

function monthId(year: number, monthIndex: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function dateId(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatWeekDate(date: Date) {
  return `${String(date.getDate()).padStart(2, "0")}-${SHORT_MONTHS[date.getMonth()]}-${date.getFullYear()}`;
}

function buildMonthOptions(now: Date): MonthOption[] {
  const options: MonthOption[] = [];
  for (let offset = 0; offset < PAST_MONTH_COUNT; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1, 12);
    options.push({
      id: monthId(date.getFullYear(), date.getMonth()),
      label: `${MONTH_LABELS[date.getMonth()]} ${date.getFullYear()}`,
      year: date.getFullYear(),
      monthIndex: date.getMonth(),
    });
  }
  return options;
}

function weeksForMonth(year: number, monthIndex: number): WeekOption[] {
  const first = new Date(year, monthIndex, 1, 12);
  const last = new Date(year, monthIndex + 1, 0, 12);
  const firstMonday = new Date(first);
  firstMonday.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const weeks: WeekOption[] = [];
  for (let start = firstMonday, number = 1; start <= last; number += 1) {
    const weekStart = new Date(start);
    const weekEnd = new Date(start);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weeks.push({
      id: dateId(weekStart),
      label: `${MONTH_LABELS[monthIndex]} Week-${number} (${formatWeekDate(weekStart)} To ${formatWeekDate(weekEnd)})`,
      start: weekStart,
      end: weekEnd,
    });
    start = new Date(start);
    start.setDate(start.getDate() + 7);
  }
  return weeks;
}

function defaultWeekId(weeks: WeekOption[], now: Date) {
  return weeks.find((week) => now >= week.start && now <= week.end)?.id ?? weeks[0]?.id ?? "";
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
  wide = false,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
  wide?: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-sm font-normal text-text-secondary">{label}</span>
      <Select aria-label={label} value={value} onChange={(key) => onChange(String(key))}>
        <SelectTrigger size="sm" className={cn("h-9 border-card-border bg-card-surface-area text-sm", wide ? "min-w-72" : "min-w-44")}>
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

export default function RestaurantWeekEndReport() {
  const { data: session } = useSession();
  const { selectedStore } = useStore();
  const now = useMemo(() => new Date(), []);
  const monthOptions = useMemo(() => buildMonthOptions(now), [now]);
  const [draftMonth, setDraftMonth] = useState(monthOptions[0]?.id ?? "");
  const [draftWeek, setDraftWeek] = useState("");
  const [applied, setApplied] = useState<AppliedWeek | null>(null);
  const [printedAt, setPrintedAt] = useState("");
  const storeCode = selectedStore?.storeCode ?? "";
  const report = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "restaurant-week-end", from: applied?.from, to: applied?.to }),
    enabled: Boolean(storeCode && applied),
    queryFn: async ({ signal }): Promise<WeekResponse> => {
      const params = new URLSearchParams({
        store_code: storeCode,
        from: applied?.from ?? "",
        to: applied?.to ?? "",
      });
      const response = await fetch(`/api/reporting/restaurant/week-end?${params}`, { signal, cache: "no-store" });
      const body = (await response.json()) as WeekResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load this week.");
      return body;
    },
  });

  const selectedMonth = monthOptions.find((month) => month.id === draftMonth) ?? monthOptions[0];
  const availableWeeks = useMemo(
    () => (selectedMonth ? weeksForMonth(selectedMonth.year, selectedMonth.monthIndex) : []),
    [selectedMonth],
  );

  useEffect(() => {
    if (!availableWeeks.length) {
      setDraftWeek("");
      return;
    }
    setDraftWeek((current) => (availableWeeks.some((week) => week.id === current) ? current : defaultWeekId(availableWeeks, now)));
  }, [availableWeeks, now]);

  useEffect(() => {
    if (applied) setPrintedAt(printedAtLabel(new Date()));
  }, [applied]);

  function changeMonth(monthIdValue: string) {
    setDraftMonth(monthIdValue);
    const month = monthOptions.find((entry) => entry.id === monthIdValue);
    if (!month) return;
    setDraftWeek(defaultWeekId(weeksForMonth(month.year, month.monthIndex), now));
  }

  function resetFilters() {
    const firstMonth = monthOptions[0];
    setDraftMonth(firstMonth?.id ?? "");
    setDraftWeek(defaultWeekId(firstMonth ? weeksForMonth(firstMonth.year, firstMonth.monthIndex) : [], now));
    setApplied(null);
  }

  function searchWeek() {
    const week = availableWeeks.find((entry) => entry.id === draftWeek);
    if (!week) return;
    setApplied({
      from: dateId(week.start),
      to: dateId(week.end),
      title: `${formatWeekDate(week.start)} To ${formatWeekDate(week.end)}`,
    });
  }

  const week = report.data;
  const dayEnd = week?.day_end;

  return (
    <div className="mt-2 min-w-0 max-w-full space-y-2.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:mt-3 lg:px-4">
      <div>
        <h1 className="text-[22px] leading-7 font-semibold text-text-primary">Week End Report</h1>
        <p className="text-[13px] leading-5 text-text-secondary">Select a month and week, then search the report.</p>
      </div>

      <section className="rounded-xl border border-card-border bg-card-surface-area px-4 py-4 shadow-xs sm:px-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          <FilterSelect label="Month:" value={draftMonth} options={monthOptions} onChange={changeMonth} />
          <FilterSelect label="Week:" value={draftWeek} options={availableWeeks} onChange={setDraftWeek} wide />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" className="h-9 px-4" disabled={!draftWeek} onPress={searchWeek}>
            Search Report
          </Button>
          <Button size="sm" appearance="outline" className="h-9 gap-1.5 px-4 [&>svg]:size-3.5" onPress={resetFilters}>
            <LuRotateCcw /> Reset
          </Button>
        </div>
      </section>

      {applied === null ? (
        <div className="rounded-lg border border-dashed border-card-border bg-card-surface-area px-5 py-10 text-center">
          <p className="text-[13px] leading-5 font-medium text-text-secondary">Select a month and week, then search the report.</p>
        </div>
      ) : !storeCode ? (
        <p className="text-[13px] leading-5 text-text-secondary">Select a restaurant store to open this week-end report.</p>
      ) : report.isFetching ? (
        <ReportSkeleton />
      ) : report.error ? (
        <div role="alert" className="text-[13px] leading-5 text-error-500">
          {report.error.message}{" "}
          <Button size="xs" appearance="outline" onPress={() => void report.refetch()}>
            Retry
          </Button>
        </div>
      ) : !week || week.batch_count === 0 || !dayEnd ? (
        <div className="rounded-lg border border-dashed border-card-border bg-card-surface-area px-5 py-10 text-center">
          <p className="text-[13px] leading-5 font-medium text-text-secondary">No day-end data found for the selected week.</p>
        </div>
      ) : (
        <div className="min-w-0 space-y-2.5">
          <header className="rounded-lg border border-card-border bg-card-surface-area px-4 py-4 sm:px-6">
            <p className="text-center text-sm leading-5 font-semibold text-text-primary">{selectedStore?.name ?? storeCode}</p>
            <h2 className="text-center text-sm leading-5 font-semibold tracking-wide text-text-primary uppercase">Week End Report</h2>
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
