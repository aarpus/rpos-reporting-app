"use client";

import { useStore } from "@/components/store/store-provider";
import { Button } from "@/components/tailgrids/core/button";
import { Skeleton } from "@/components/tailgrids/core/skeleton";
import {
  ChartContainer,
  ChartTooltip,
} from "@/components/tailgrids/core/chart";
import { RetailSingleDateField } from "@/app/(dashboard)/report/_components/retail-report-date-filter";
import {
  Select,
  SelectContent,
  SelectIndicator,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/tailgrids/core/select";
import { cn } from "@/utils/cn";
import { reportingQueryKey } from "@/lib/reporting/query-key";
import { getLocalTimeZone, today, type CalendarDate } from "@internationalized/date";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { IconType } from "react-icons";
import {
  LuBan,
  LuBarcode,
  LuBoxes,
  LuCalendarClock,
  LuCalendarDays,
  LuCalendarRange,
  LuCalendarSync,
  LuChartColumn,
  LuChevronRight,
  LuClock,
  LuClock3,
  LuCreditCard,
  LuDatabase,
  LuDollarSign,
  LuFileText,
  LuHash,
  LuHourglass,
  LuLayers,
  LuPackage,
  LuReceipt,
  LuReceiptText,
  LuRefreshCw,
  LuShoppingCart,
  LuTrash2,
} from "react-icons/lu";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type {
  NameType,
  ValueType,
} from "recharts/types/component/DefaultTooltipContent";

type Metric = {
  label: string;
  value: string;
  detail?: string;
  loading?: boolean;
  icon: IconType;
  accent: string;
  iconStyle: string;
};

type Shortcut = {
  label: string;
  value: string;
  loading?: boolean;
  icon: IconType;
  surface: string;
};

type DashboardSale = {
  id: string;
  start_date_time: string;
  transactions: string;
  quantity: string;
  gross: string;
  net: string;
};

type DashboardTrendPoint = {
  day: string;
  gross: string;
  net: string;
};

type DashboardInvoice = {
  id: string;
  invoice: string;
  supplier: string;
  qty: string | null;
  amount: string | null;
};

type DashboardReminder = {
  id: string;
  due: string | null;
  supplier: string;
  vendorno: string | null;
  amount: string | null;
};

type DashboardTotals = {
  totaltransactions: string;
  grosssale: string;
  netsale: string;
  voiditems: string;
  discardtransactions: string;
  holdtransactions: string;
  holdsale: string;
  pendingpo: string;
  openinvoices: string;
  totalinventorycase: string;
  totalinventoryunit: string;
  inventoryvalue: string;
};

const emptyTotals: DashboardTotals = {
  totaltransactions: "0",
  grosssale: "0.00",
  netsale: "0.00",
  voiditems: "0",
  discardtransactions: "0",
  holdtransactions: "0",
  holdsale: "0.00",
  pendingpo: "0",
  openinvoices: "0",
  totalinventorycase: "0",
  totalinventoryunit: "0",
  inventoryvalue: "0.00",
};

function storeToday(timeZone: string) {
  try {
    return today(timeZone);
  } catch {
    return today(getLocalTimeZone());
  }
}

function isoDate(value: CalendarDate) {
  return `${value.year}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`;
}

function formatCount(value: string) {
  const negative = value.startsWith("-");
  const digits = negative ? value.slice(1) : value;
  return `${negative ? "-" : ""}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

function formatMoney(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return value;
  const cents = (match[3] ?? "").padEnd(2, "0");
  return `${match[1] === "-" ? "-" : ""}$${match[2].replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
}

function formatQuantity(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return value;
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  return quantity.format(number);
}

function addDecimalStrings(values: string[], scale: number) {
  let total = BigInt(0);
  for (const value of values) {
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
    if (!match) continue;
    const fraction = (match[3] ?? "").padEnd(scale, "0").slice(0, scale);
    const digits = BigInt(`${match[2]}${fraction}`) * (match[1] === "-" ? BigInt(-1) : BigInt(1));
    total += digits;
  }
  const negative = total < BigInt(0);
  const digits = (negative ? -total : total).toString().padStart(scale + 1, "0");
  if (scale === 0) return `${negative ? "-" : ""}${digits}`;
  return `${negative ? "-" : ""}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

function formatSalesAt(iso: string, timeZone: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")}/${part("day")}/${part("year")} ${part("hour")}:${part("minute")} ${part("dayPeriod")}`;
}

function formatDueAt(iso: string, timeZone: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")}/${part("day")}/${part("year")} ${part("hour")}:${part("minute")}:${part("second")} ${part("dayPeriod")}`;
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const quantity = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function greetingFor(date: Date) {
  const hour = date.getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function niceMax(value: number) {
  if (value <= 0) return 100;
  const padded = value * 1.35;
  const magnitude = 10 ** Math.floor(Math.log10(padded));
  const step = magnitude / 2;
  return Math.ceil(padded / step) * step;
}

function Panel({
  icon: Icon,
  title,
  action,
  children,
  footer,
}: {
  icon: IconType;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-card-border bg-card-surface-area shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-badge-primary-background text-badge-primary-icon-color">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
        </div>
        {action}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
      {footer ? <div className="mt-auto">{footer}</div> : null}
    </section>
  );
}

function ViewAll() {
  return (
    <Link
      href="/report"
      className="rounded-full border border-card-border bg-card-surface-area px-3 py-1 text-xs font-semibold text-text-primary shadow-xs transition hover:bg-background-gray-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20"
    >
      View All
    </Link>
  );
}

function MetricTile({
  label,
  value,
  detail,
  loading = false,
  icon: Icon,
  accent,
  iconStyle,
}: Metric) {
  return (
    <article
      className={cn(
        "h-full rounded-2xl border border-card-border border-t-[3px] bg-card-surface-area p-4 shadow-xs",
        accent,
      )}
      aria-busy={loading}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-text-secondary">{label}</p>
          {loading ? (
            <Skeleton className="mt-3 h-8 w-24" />
          ) : (
            <p className="mt-3 text-2xl font-semibold tracking-tight text-text-primary">
              {value}
            </p>
          )}
          {loading && detail !== undefined ? (
            <Skeleton className="mt-2 h-3 w-16" />
          ) : detail ? (
            <p className="mt-1 text-xs font-medium text-text-tertiary">
              {detail}
            </p>
          ) : null}
        </div>
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            iconStyle,
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

function ShortcutTile({ label, value, loading = false, icon: Icon, surface }: Shortcut) {
  return (
    <Link
      href="/report"
      className={cn(
        "flex h-full min-h-[72px] items-center gap-3 rounded-xl px-3 py-3 shadow-xs transition hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20",
        surface,
      )}
      aria-busy={loading}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-card-surface-area shadow-xs">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium opacity-80">
          {label}
        </span>
        {loading ? (
          <Skeleton className="mt-1.5 h-6 w-14 bg-card-surface-area" />
        ) : (
          <span className="mt-0.5 block text-lg font-semibold tracking-tight">
            {value}
          </span>
        )}
      </span>
      <LuChevronRight
        className="ml-auto size-4 shrink-0 opacity-70"
        aria-hidden="true"
      />
    </Link>
  );
}

function TrendTooltip({
  active,
  payload,
  label,
}: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-card-border bg-dropdowns-background px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-text-secondary">{label}</p>
      <p className="mt-1 font-semibold text-text-primary">
        {money.format(Number(payload[0]?.value ?? 0))}
      </p>
    </div>
  );
}

function formatTrendDay(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

function SalesTrendChart({
  metric,
  range,
  points,
  loading,
}: {
  metric: "gross" | "net";
  range: "7" | "3";
  points: DashboardTrendPoint[];
  loading: boolean;
}) {
  const windowPoints = range === "3" ? points.slice(-3) : points;
  const chartPoints = windowPoints.map((point) => ({
    day: formatTrendDay(point.day),
    gross: Number(point.gross),
    net: Number(point.net),
  }));
  const hasAmount = windowPoints.some((point) => point.gross !== "0.00" || point.net !== "0.00");
  if (loading) {
    return (
      <div className="flex h-full min-h-72 items-end gap-3 px-6 pt-8 pb-8" aria-hidden="true">
        {["h-16", "h-28", "h-20", "h-36", "h-24", "h-32", "h-20"].slice(0, range === "3" ? 3 : 7).map((height, index) => (
          <Skeleton key={index} className={cn(height, "flex-1 rounded-md")} />
        ))}
      </div>
    );
  }
  if (!hasAmount) {
    return (
      <p className="px-4 py-16 text-center text-sm text-text-tertiary">
        No sales trend for this date.
      </p>
    );
  }
  const max = niceMax(Math.max(...chartPoints.map((point) => point[metric]), 0));
  const ticks = [0, max / 4, max / 2, (max * 3) / 4, max];

  return (
    <div className="h-full min-h-72 overflow-x-auto px-2 pt-3 pb-2">
      <div className="h-full min-h-72 min-w-[40rem]">
        <ChartContainer className="h-full w-full" height="100%" width="100%">
          <BarChart
            data={chartPoints}
            margin={{ top: 28, right: 12, left: 4, bottom: 0 }}
            barCategoryGap="28%"
          >
            <CartesianGrid
              stroke="var(--card-border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              dy={8}
              interval={0}
              tick={{ fill: "var(--color-text-tertiary)", fontSize: 12 }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={64}
              domain={[0, max]}
              ticks={ticks}
              tickFormatter={(value: number) =>
                `$${Number(value).toLocaleString("en-US")}`
              }
              tick={{ fill: "var(--color-text-tertiary)", fontSize: 11 }}
            />
            <ChartTooltip
              cursor={{ fill: "var(--badge-primary-background)" }}
              content={TrendTooltip}
            />
            <Bar
              dataKey={metric}
              fill="var(--primary-500)"
              radius={[6, 6, 0, 0]}
              maxBarSize={56}
            >
              <LabelList
                dataKey={metric}
                position="top"
                offset={8}
                formatter={(value) => money.format(Number(value))}
                style={{
                  fill: "var(--text-secondary)",
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
    </div>
  );
}

export function RetailDashboard({ storeName }: { storeName: string }) {
  const { data: session } = useSession();
  const { selectedStore } = useStore();
  const queryClient = useQueryClient();
  const storeCode = selectedStore?.storeCode ?? "";
  const timeZone = selectedStore?.timezone || getLocalTimeZone();
  const [businessDate, setBusinessDate] = useState(() => storeToday(timeZone));
  const date = isoDate(businessDate);
  const [refreshing, setRefreshing] = useState(false);
  const [metric, setMetric] = useState<"gross" | "net">("gross");
  const [range, setRange] = useState<"7" | "3">("7");
  const refreshTimer = useRef<number | null>(null);
  const userName = session?.user?.name?.trim();
  const greeting = greetingFor(new Date());

  useEffect(() => {
    setBusinessDate(storeToday(timeZone));
  }, [storeCode, timeZone]);

  useEffect(() => {
    return () => {
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    };
  }, []);

  const dashboardQuery = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "dashboard-day", date, sales: "day-end", trend: "sales-summary", invoices: "invoice-report", reminders: "po-id-0" }),
    enabled: Boolean(storeCode),
    queryFn: async ({ signal }): Promise<{ totals: DashboardTotals; sales: DashboardSale[]; trend: DashboardTrendPoint[]; invoices: DashboardInvoice[]; reminders: DashboardReminder[]; timezone: string }> => {
      const params = new URLSearchParams({ store_code: storeCode, date });
      const response = await fetch(`/api/reporting/retail/dashboard-day?${params}`, { signal, cache: "no-store" });
      const body = (await response.json()) as {
        totals?: DashboardTotals;
        sales?: DashboardSale[];
        trend?: DashboardTrendPoint[];
        invoices?: DashboardInvoice[];
        reminders?: DashboardReminder[];
        timezone?: string;
        error?: string;
      };
      if (!response.ok || !body.totals || !body.sales || !body.trend || !body.invoices || !body.reminders) throw new Error(body.error ?? "Unable to load dashboard totals.");
      return { totals: body.totals, sales: body.sales, trend: body.trend, invoices: body.invoices, reminders: body.reminders, timezone: body.timezone || timeZone };
    },
  });
  const totals = dashboardQuery.data?.totals ?? emptyTotals;
  const sales = dashboardQuery.data?.sales ?? [];
  const trend = dashboardQuery.data?.trend ?? [];
  const invoices = dashboardQuery.data?.invoices ?? [];
  const reminders = dashboardQuery.data?.reminders ?? [];
  const salesTimeZone = dashboardQuery.data?.timezone || timeZone;
  const pending = dashboardQuery.isPending;

  const salesTotals = useMemo(
    () => ({
      transactions: formatCount(addDecimalStrings(sales.map((row) => row.transactions), 0)),
      qty: formatQuantity(addDecimalStrings(sales.map((row) => row.quantity), 2)),
      gross: formatMoney(addDecimalStrings(sales.map((row) => row.gross), 2)),
      net: formatMoney(addDecimalStrings(sales.map((row) => row.net), 2)),
    }),
    [sales],
  );
  const invoiceTotals = useMemo(
    () => ({
      qty: formatQuantity(addDecimalStrings(invoices.map((row) => row.qty ?? "0"), 2)),
      amount: formatMoney(addDecimalStrings(invoices.map((row) => row.amount ?? "0"), 2)),
    }),
    [invoices],
  );
  const reminderAmount = formatMoney(addDecimalStrings(reminders.map((row) => row.amount ?? "0"), 2));

  function refresh() {
    const next = storeToday(timeZone);
    const nextDate = isoDate(next);
    setBusinessDate(next);
    void queryClient.invalidateQueries({
      queryKey: reportingQueryKey(storeCode, { report: "dashboard-day", date: nextDate, sales: "day-end", trend: "sales-summary", invoices: "invoice-report", reminders: "po-id-0" }),
    });
    setRefreshing(true);
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => setRefreshing(false), 700);
  }

  return (
    <div className="space-y-4 px-2 py-4 sm:px-4 lg:px-5">
      <p className="sr-only">
        Summary tiles, sales detail, sales trend, invoices, and payment
        reminders for {storeName} use stored rows for the selected store.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-[28px]">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-text-tertiary">
            {greeting}
            {userName ? `, ${userName}` : ""}
            <span className="text-text-secondary"> · {storeName}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RetailSingleDateField
            value={businessDate}
            onChange={(next) => {
              if (next) setBusinessDate(next);
            }}
          />
          <Button
            appearance="outline"
            size="sm"
            className="h-10 gap-2 rounded-xl px-3.5 py-0 text-sm"
            onPress={refresh}
          >
            <LuRefreshCw
              className={cn("size-4", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </div>

      {dashboardQuery.isError ? (
        <p className="text-sm text-error-500" role="alert">
          {dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : "Unable to load dashboard totals."}
        </p>
      ) : null}

      <section
        aria-label="Sales and inventory summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7"
      >
        <MetricTile
          label="# Transactions"
          loading={pending}
          value={formatCount(totals.totaltransactions)}
          icon={LuHash}
          accent="border-t-primary-500"
          iconStyle="bg-badge-primary-background text-badge-primary-icon-color"
        />
        <MetricTile
          label="Gross Sale"
          loading={pending}
          value={formatMoney(totals.grosssale)}
          icon={LuDollarSign}
          accent="border-t-success-500"
          iconStyle="bg-badge-success-background text-badge-success-icon-color"
        />
        <MetricTile
          label="Net Sale"
          loading={pending}
          value={formatMoney(totals.netsale)}
          icon={LuChartColumn}
          accent="border-t-violet-500"
          iconStyle="bg-badge-violet-background text-badge-violet-icon-color"
        />
        <MetricTile
          label="# Hold Trans"
          loading={pending}
          value={formatCount(totals.holdtransactions)}
          icon={LuHourglass}
          accent="border-t-warning-500"
          iconStyle="bg-badge-warning-background text-badge-warning-icon-color"
        />
        <MetricTile
          label="Hold Sale"
          loading={pending}
          value={formatMoney(totals.holdsale)}
          icon={LuBoxes}
          accent="border-t-info-500"
          iconStyle="bg-badge-cyan-background text-badge-cyan-icon-color"
        />
        <MetricTile
          label="Inventory"
          loading={pending}
          value={formatCount(totals.totalinventorycase)}
          detail={pending ? "" : `${formatCount(totals.totalinventoryunit)}U`}
          icon={LuPackage}
          accent="border-t-error-500"
          iconStyle="bg-badge-error-background text-badge-error-icon-color"
        />
        <MetricTile
          label="Inventory Value"
          loading={pending}
          value={formatMoney(totals.inventoryvalue)}
          icon={LuDatabase}
          accent="border-t-orange-500"
          iconStyle="bg-badge-orange-background text-badge-orange-icon-color"
        />
      </section>

      <section
        aria-label="Open work"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <ShortcutTile
          label="# Pending PO"
          loading={pending}
          value={formatCount(totals.pendingpo)}
          icon={LuShoppingCart}
          surface="bg-badge-sky-background text-badge-sky-text"
        />
        <ShortcutTile
          label="Open Invoices"
          loading={pending}
          value={formatCount(totals.openinvoices)}
          icon={LuFileText}
          surface="bg-badge-success-background text-badge-success-text"
        />
        <ShortcutTile
          label="Void Items"
          loading={pending}
          value={formatCount(totals.voiditems)}
          icon={LuBan}
          surface="bg-badge-pink-background text-badge-pink-text"
        />
        <ShortcutTile
          label="Discard Trans"
          loading={pending}
          value={formatCount(totals.discardtransactions)}
          icon={LuTrash2}
          surface="bg-badge-violet-background text-badge-violet-text"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel icon={LuReceipt} title="Sales Detail" action={<ViewAll />}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <caption className="sr-only">
                Sales detail for the selected business date
              </caption>
              <thead>
                <tr className="text-xs font-medium text-text-tertiary">
                  <th className="px-4 py-2.5 text-left font-medium">
                    Date & Time
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    # Trans
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Qty Sold
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Gross Sales
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Net Sales
                  </th>
                </tr>
              </thead>
              <tbody>
                {pending ? (
                  Array.from({ length: 4 }, (_, index) => (
                    <tr key={index} className="border-t border-card-border">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-36" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="ml-auto h-4 w-8" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="ml-auto h-4 w-12" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </td>
                    </tr>
                  ))
                ) : sales.length === 0 ? (
                  <tr className="border-t border-card-border">
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-sm text-text-tertiary"
                    >
                      {dashboardQuery.isError
                        ? "Unable to load sales detail."
                        : "No sales detail for this date."}
                    </td>
                  </tr>
                ) : (
                  sales.map((row, index) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-t border-card-border text-text-secondary",
                        index === 0 &&
                          "bg-badge-primary-background text-text-primary",
                      )}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {formatSalesAt(row.start_date_time, salesTimeZone)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCount(row.transactions)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatQuantity(row.quantity)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatMoney(row.gross)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMoney(row.net)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {!pending && sales.length > 0 ? (
                <tfoot>
                  <tr className="border-t border-card-border bg-background-gray-secondary text-sm font-semibold text-text-primary">
                    <td className="px-4 py-3">Total</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {salesTotals.transactions}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {salesTotals.qty}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {salesTotals.gross}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {salesTotals.net}
                    </td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </Panel>

        <Panel
          icon={LuChartColumn}
          title="Sales Trend"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Sales trend metric"
                className="w-auto gap-0"
                value={metric}
                onChange={(key) => {
                  if (key === "gross" || key === "net") setMetric(key);
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="h-8 min-w-32 gap-2 rounded-lg px-2.5 py-0 text-xs"
                >
                  <SelectValue />
                  <SelectIndicator />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem id="gross" textValue="Gross Sales">
                    Gross Sales
                  </SelectItem>
                  <SelectItem id="net" textValue="Net Sales">
                    Net Sales
                  </SelectItem>
                </SelectContent>
              </Select>
              <Select
                aria-label="Sales trend range"
                className="w-auto gap-0"
                value={range}
                onChange={(key) => {
                  if (key === "7" || key === "3") setRange(key);
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="h-8 min-w-32 gap-2 rounded-lg px-2.5 py-0 text-xs"
                >
                  <SelectValue />
                  <SelectIndicator />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem id="7" textValue="Last 7 Days">
                    Last 7 Days
                  </SelectItem>
                  <SelectItem id="3" textValue="Last 3 Days">
                    Last 3 Days
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          }
        >
          <SalesTrendChart metric={metric} range={range} points={trend} loading={pending} />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          icon={LuFileText}
          title="Invoices (Last 7 Days)"
          action={<ViewAll />}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-card-border bg-background-gray-primary px-4 py-3">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-text-primary">
                <span className="grid size-8 place-items-center rounded-lg bg-badge-primary-background text-badge-primary-icon-color">
                  <LuLayers className="size-4" aria-hidden="true" />
                </span>
                Total Qty :{" "}
                {pending ? <Skeleton className="inline-block h-4 w-12 align-middle" /> : invoiceTotals.qty}
              </span>
              <span className="text-sm font-semibold text-text-primary">
                Total Amount :{" "}
                {pending ? <Skeleton className="inline-block h-4 w-16 align-middle" /> : invoiceTotals.amount}
              </span>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <caption className="sr-only">
                Invoices for the seven days ending on the selected business date
              </caption>
              <thead>
                <tr className="text-xs font-medium text-text-tertiary">
                  <th className="px-4 py-2.5 text-left font-medium">
                    Invoice No
                  </th>
                  <th className="px-3 py-2.5 text-left font-medium">
                    Supplier
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {pending ? (
                  Array.from({ length: 3 }, (_, index) => (
                    <tr key={index} className="border-t border-card-border">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-28" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="ml-auto h-4 w-10" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </td>
                    </tr>
                  ))
                ) : invoices.length === 0 ? (
                  <tr className="border-t border-card-border">
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-sm text-text-tertiary"
                    >
                      {dashboardQuery.isError
                        ? "Unable to load invoices."
                        : "No invoices for this date."}
                    </td>
                  </tr>
                ) : (
                  invoices.map((row, index) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-t border-card-border text-text-secondary",
                        index === 0 &&
                          "bg-badge-primary-background text-text-primary",
                      )}
                    >
                      <td className="px-4 py-2.5 font-medium whitespace-nowrap text-text-primary">
                        {row.invoice}
                      </td>
                      <td className="px-3 py-2.5">{row.supplier}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {row.qty == null ? "—" : formatQuantity(row.qty)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {row.amount == null ? "—" : formatMoney(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          icon={LuClock}
          title="Invoice Payment Reminder"
          action={<ViewAll />}
          footer={
            <div className="flex items-center justify-end gap-2 border-t border-card-border bg-badge-error-background px-4 py-3">
              <span className="grid size-8 place-items-center rounded-full bg-error-500 text-white-100">
                <LuDollarSign className="size-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-error-500">
                Total Amount :{" "}
                {pending ? <Skeleton className="inline-block h-4 w-16 align-middle" /> : reminderAmount}
              </span>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <caption className="sr-only">
                Invoice payment reminders where the purchase order id is 0
              </caption>
              <thead>
                <tr className="text-xs font-medium text-text-tertiary">
                  <th className="px-4 py-2.5 text-left font-medium">
                    Due Date
                  </th>
                  <th className="px-3 py-2.5 text-left font-medium">
                    Supplier
                  </th>
                  <th className="px-3 py-2.5 text-left font-medium">
                    Vendor No
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {pending ? (
                  Array.from({ length: 3 }, (_, index) => (
                    <tr key={index} className="border-t border-card-border">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-36" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-3 py-3">
                        <Skeleton className="h-4 w-16" />
                      </td>
                      <td className="px-4 py-3">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </td>
                    </tr>
                  ))
                ) : reminders.length === 0 ? (
                  <tr className="border-t border-card-border">
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-sm text-text-tertiary"
                    >
                      {dashboardQuery.isError
                        ? "Unable to load payment reminders."
                        : "No invoice payment reminders."}
                    </td>
                  </tr>
                ) : (
                  reminders.map((row, index) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-t border-card-border text-text-secondary",
                        index === 0 &&
                          "bg-badge-primary-background text-text-primary",
                      )}
                    >
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {row.due == null ? "—" : formatDueAt(row.due, salesTimeZone)}
                      </td>
                      <td className="px-3 py-2.5">{row.supplier}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.vendorno ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {row.amount == null ? "—" : formatMoney(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}

const quickReports: Array<{
  title: string;
  description: string;
  href?: string;
  icon: IconType;
  iconClassName: string;
}> = [
  {
    title: "Transaction Journal",
    description: "Find posted sales by date or transaction number.",
    href: "/report/transaction-journal",
    icon: LuReceiptText,
    iconClassName: "bg-badge-primary-background text-badge-primary-icon-color",
  },
  {
    title: "Day-End Report",
    description: "Find day-end batches by a single date or a date range.",
    href: "/report/day-end-report",
    icon: LuCalendarClock,
    iconClassName: "bg-badge-sky-background text-badge-sky-icon-color",
  },
  {
    title: "Shift End Report",
    description: "Find shifts by a single date or a date range.",
    href: "/report/shift-report",
    icon: LuClock3,
    iconClassName: "bg-badge-pink-background text-badge-pink-icon-color",
  },
  {
    title: "Credit Card Transaction Details",
    description: "Find card transactions by a single date or a date range.",
    href: "/report/credit-card-transaction",
    icon: LuCreditCard,
    iconClassName: "bg-badge-violet-background text-badge-violet-icon-color",
  },
  {
    title: "Week End Report",
    description: "Choose a month and week to view the consolidated report.",
    href: "/report/week-end-report",
    icon: LuCalendarRange,
    iconClassName: "bg-badge-success-background text-badge-success-icon-color",
  },
  {
    title: "Month End Report",
    description: "Choose a year and month to view the consolidated report.",
    href: "/report/month-end-report",
    icon: LuCalendarDays,
    iconClassName: "bg-badge-warning-background text-badge-warning-icon-color",
  },
  {
    title: "Year End Report",
    description: "Summarize sales for a selected year.",
    icon: LuCalendarSync,
    iconClassName: "bg-badge-orange-background text-badge-orange-icon-color",
  },
  {
    title: "Monthly Sales and Tax Report",
    description: "Choose a year and month to review sales and tax totals.",
    href: "/report/monthly-sales-tax",
    icon: LuChartColumn,
    iconClassName: "bg-badge-cyan-background text-badge-cyan-icon-color",
  },
  {
    title: "Invoice Report",
    description: "Find supplier invoices by date, amount, and invoice number.",
    href: "/report/invoice-report",
    icon: LuFileText,
    iconClassName: "bg-badge-error-background text-badge-error-icon-color",
  },
  {
    title: "NoUPC Details Report",
    description: "Review items sold without a UPC.",
    href: "/report/no-upc-detail",
    icon: LuBarcode,
    iconClassName: "bg-badge-primary-background text-badge-primary-icon-color",
  },
];

export function RetailReports({ storeName }: { storeName: string }) {
  return (
    <div className="space-y-6 px-3 py-6 sm:px-5 lg:px-6">
      <div>
        <p className="text-sm font-medium text-primary-500">Retail POS</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text-primary sm:text-[28px]">
          Retail reports
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-text-tertiary">
          Quick reports for {storeName}.
        </p>
      </div>

      <section aria-label="Quick reports" className="space-y-3">
        <h2 className="text-xs font-semibold tracking-wide text-text-tertiary uppercase">
          Quick reports
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickReports.map((report) => {
            const Icon = report.icon;
            const body = (
              <>
                <div className="flex items-start justify-between gap-4">
                  <span
                    className={`grid size-11 place-items-center rounded-xl ${report.iconClassName}`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {report.href ? (
                    <LuChevronRight className="size-5 text-icon-tertiary transition-transform group-hover:translate-x-1 group-hover:text-primary-500" />
                  ) : null}
                </div>
                <h3 className="mt-4 text-base font-semibold text-text-primary">
                  {report.title}
                </h3>
                <p className="mt-1 text-sm leading-5 text-text-tertiary">
                  {report.description}
                </p>
                {report.href ? null : (
                  <p className="mt-3 text-xs font-medium text-text-tertiary">
                    Coming next
                  </p>
                )}
              </>
            );

            if (report.href) {
              return (
                <Link
                  key={report.title}
                  href={report.href}
                  className="group flex min-h-36 flex-col rounded-2xl border border-card-border bg-card-surface-area p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20"
                >
                  {body}
                </Link>
              );
            }

            return (
              <article
                key={report.title}
                className="flex min-h-36 flex-col rounded-2xl border border-card-border bg-card-surface-area p-5 shadow-xs"
              >
                {body}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
