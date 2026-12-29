"use client";

import { Button } from "@/components/tailgrids/core/button";
import { useStore } from "@/components/store/store-provider";
import { reportingQueryKey } from "@/lib/reporting/query-key";
import { cn } from "@/utils/cn";
import { ArrowLeft } from "@tailgrids/icons";
import { useQuery } from "@tanstack/react-query";
import { notFound, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ReportSkeleton } from "../../_components/report-skeleton";
import { amountClass, money, pct } from "../../_components/report-ui";
import { formatShiftStamp } from "../../shift-report/_components/retail-shift-data";

type SummaryLine = { label: string; value: string; kind: "money" | "count" | "text" };
type DepartmentSale = {
  no: number;
  name: string;
  trans: number;
  qty: string;
  amount: string;
  discount: string;
  discount_pct: string;
  subtotal: string;
  tax: string;
  total: string;
  sales_pct: string;
};
type CountAmount = { no: number; name: string; count: number; amount: string };
type TaxRow = { no: number; name: string; taxable: string; tax: string };
type TenderRow = { no: number; name: string; count: number; sale: string; return: string; void: string; net: string };
type CardRow = { no: number; name: string; count: number; sale: string; tip: string; total: string };
type DeviceRow = { no: number; name: string; count: number; card_amount: string; surcharge: string; total: string };
type CashAuditRow = {
  no: number;
  shift: number;
  employee: string;
  open: string;
  sales: string;
  tip: string;
  close: string;
  total: string;
  cash_gratuity: string;
  non_cash_tip: string;
  cash_tip: string;
  non_cash_tip_withheld: string;
  gratuity_withheld: string;
  owed_to_rest: string;
  received: string;
};
type RoundingRow = { label: string; amount: string };
type ExternalRow = { no: number; type: string; count: number; amount: string };
type GiftRow = { no: number; name: string; count: number; amount: string };
type VoidItemRow = { no: number; reason: string; count: number; employee: string; shift: number };
type ReturnVoidRow = { no: number; check: string; type: string; tender: string; amount: string; by: string; terminal: string };
type DiscountRow = { no: number; check: string; name: string; reason: string; before: string; amount: string; after: string };
type ClockRow = {
  no: number;
  employee: string;
  trans: number;
  role: string;
  clock_in: string;
  clock_out: string;
  break_hours: string;
  work_hours: string;
  total_sale: string;
};
type StockRow = { no: number; name: string; sku: string; on_hand: string; status: string };
type DayEndDetail = {
  id: string;
  batch_code: string;
  business_date: string;
  batch_start: string | null;
  batch_end: string | null;
  terminal_name: string | null;
  summary: { user_name: string | null; lines: SummaryLine[] };
  department_sales: DepartmentSale[];
  service_summary: CountAmount[];
  tax_summary: TaxRow[];
  tender_summary: TenderRow[];
  tips_fees: CountAmount[];
  card_summary: CardRow[];
  device_summary: DeviceRow[];
  cash_audit: CashAuditRow[];
  rounding_adjustment: RoundingRow[];
  external_payment: ExternalRow[];
  gift_card_payment: GiftRow[];
  gift_card_purchase: GiftRow[];
  void_items: VoidItemRow[];
  return_void_trans: ReturnVoidRow[];
  discounts: DiscountRow[];
  employee_clock: ClockRow[];
  menu_item_stock: StockRow[];
};
export type RestaurantDayEndSectionsData = Omit<DayEndDetail, "id" | "batch_code" | "business_date" | "batch_start" | "batch_end" | "terminal_name">;
type DayEndDetailResponse = { timezone: string; day_end: DayEndDetail | null };

function asNumber(value: string) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function sum(values: string[]) {
  return values.reduce((total, value) => total + asNumber(value), 0);
}

function quantity(value: string) {
  const number = asNumber(value);
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
}

function businessDateLabel(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function clock(iso: string | null, timeZone: string) {
  const label = formatShiftStamp(iso, timeZone);
  return label.split(" ").slice(-2).join(" ");
}

function printedAtLabel(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

const cashMoneyKeys = [
  "open",
  "sales",
  "tip",
  "close",
  "total",
  "cash_gratuity",
  "non_cash_tip",
  "cash_tip",
  "non_cash_tip_withheld",
  "gratuity_withheld",
  "owed_to_rest",
  "received",
] as const;

type Column = { label: string; align?: "left" | "right" };
type Field = { value: ReactNode; align?: "left" | "right"; className?: string };
type ReportRow = { key: string; cells: Field[]; total?: boolean };

function field(value: ReactNode, align: "left" | "right" = "left", className?: string): Field {
  return { value, align, className };
}

function isBlank(value: ReactNode) {
  return typeof value === "string" && value.trim() === "";
}

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-lg border border-card-border bg-card-surface-area", className)}>
      <h2 className="border-b border-card-border bg-background-gray-secondary_alt_2 px-3 py-2 text-sm leading-5 font-semibold text-text-primary">
        {title}
      </h2>
      {children}
    </section>
  );
}

function ReportTable({ minWidth, head, rows }: { minWidth?: string; head: Column[]; rows: ReportRow[] }) {
  return (
    <>
      <ul className="divide-y divide-card-border md:hidden">
        {rows.map((row) => (
          <li key={row.key} className={cn("px-4 py-3", row.total && "bg-background-gray-secondary_alt_2")}>
            <dl className="space-y-2">
              {head.map((col, index) => {
                const cell = row.cells[index];
                if (!cell || isBlank(cell.value)) return null;
                return (
                  <div key={`${row.key}-${col.label}`} className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-xs leading-4 font-medium text-text-secondary">{col.label}</dt>
                    <dd
                      className={cn(
                        "min-w-0 text-right text-[13px] leading-5 break-words text-text-primary tabular-nums",
                        row.total && "font-semibold",
                        cell.className,
                      )}
                    >
                      {cell.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden max-w-full overflow-x-auto md:block">
        <table className="w-full text-left text-[13px] leading-5 text-text-secondary tabular-nums" style={minWidth ? { minWidth } : undefined}>
          <thead>
            <tr>
              {head.map((col) => (
                <th
                  key={col.label}
                  className={cn(
                    "border-b border-card-border bg-background-gray-secondary_alt_2 px-3 py-2 text-[13px] leading-5 font-medium whitespace-nowrap text-text-secondary",
                    col.align === "right" && "text-right tabular-nums",
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-card-border">
            {rows.map((row) => (
              <tr key={row.key} className={cn(row.total && "bg-background-gray-secondary_alt_2 text-sm leading-5 font-semibold text-text-primary")}>
                {row.cells.map((cell, index) => (
                  <td
                    key={head[index]?.label ?? index}
                    className={cn("px-3 py-2 align-middle whitespace-nowrap", cell.align === "right" && "text-right tabular-nums", cell.className)}
                  >
                    {cell.value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function EmptyNote() {
  return <p className="px-3 py-3 text-[13px] leading-5 text-text-secondary">No records</p>;
}

function DataTable({ sourceCount, minWidth, head, rows }: { sourceCount: number; minWidth?: string; head: Column[]; rows: ReportRow[] }) {
  if (sourceCount === 0) return <EmptyNote />;
  return <ReportTable minWidth={minWidth} head={head} rows={rows} />;
}

function Stamp({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-1 text-center">
      <p className="text-xs leading-4 text-text-secondary">{label}</p>
      <p className="text-sm leading-5 font-medium break-words text-text-primary">{value}</p>
    </div>
  );
}

function cashAmount(value: string) {
  return field(money(asNumber(value)), "right", amountClass(asNumber(value)));
}

export function RestaurantDayEndSections({ dayEnd }: { dayEnd: RestaurantDayEndSectionsData }) {
  const departments = dayEnd.department_sales;
  const departmentTotal = {
    trans: departments.reduce((total, row) => total + row.trans, 0),
    qty: sum(departments.map((row) => row.qty)),
    amount: sum(departments.map((row) => row.amount)),
    discount: sum(departments.map((row) => row.discount)),
    subtotal: sum(departments.map((row) => row.subtotal)),
    tax: sum(departments.map((row) => row.tax)),
    total: sum(departments.map((row) => row.total)),
  };
  const serviceTotal = {
    count: dayEnd.service_summary.reduce((total, row) => total + row.count, 0),
    amount: sum(dayEnd.service_summary.map((row) => row.amount)),
  };
  const taxTotal = {
    taxable: sum(dayEnd.tax_summary.map((row) => row.taxable)),
    tax: sum(dayEnd.tax_summary.map((row) => row.tax)),
  };
  const tenderTotal = {
    count: dayEnd.tender_summary.reduce((total, row) => total + row.count, 0),
    sale: sum(dayEnd.tender_summary.map((row) => row.sale)),
    return: sum(dayEnd.tender_summary.map((row) => row.return)),
    void: sum(dayEnd.tender_summary.map((row) => row.void)),
    net: sum(dayEnd.tender_summary.map((row) => row.net)),
  };
  const tipsTotal = {
    count: dayEnd.tips_fees.reduce((total, row) => total + row.count, 0),
    amount: sum(dayEnd.tips_fees.map((row) => row.amount)),
  };
  const cardTotal = {
    count: dayEnd.card_summary.reduce((total, row) => total + row.count, 0),
    sale: sum(dayEnd.card_summary.map((row) => row.sale)),
    tip: sum(dayEnd.card_summary.map((row) => row.tip)),
    total: sum(dayEnd.card_summary.map((row) => row.total)),
  };
  const deviceTotal = {
    count: dayEnd.device_summary.reduce((total, row) => total + row.count, 0),
    card_amount: sum(dayEnd.device_summary.map((row) => row.card_amount)),
    surcharge: sum(dayEnd.device_summary.map((row) => row.surcharge)),
    total: sum(dayEnd.device_summary.map((row) => row.total)),
  };
  const cashTotal = Object.fromEntries(
    cashMoneyKeys.map((key) => [key, sum(dayEnd.cash_audit.map((row) => row[key]))]),
  ) as Record<(typeof cashMoneyKeys)[number], number>;
  const roundingTotal = sum(dayEnd.rounding_adjustment.map((row) => row.amount));
  const externalTotal = {
    count: dayEnd.external_payment.reduce((total, row) => total + row.count, 0),
    amount: sum(dayEnd.external_payment.map((row) => row.amount)),
  };
  const giftPayTotal = {
    count: dayEnd.gift_card_payment.reduce((total, row) => total + row.count, 0),
    amount: sum(dayEnd.gift_card_payment.map((row) => row.amount)),
  };
  const giftBuyTotal = {
    count: dayEnd.gift_card_purchase.reduce((total, row) => total + row.count, 0),
    amount: sum(dayEnd.gift_card_purchase.map((row) => row.amount)),
  };
  const voidCount = dayEnd.void_items.reduce((total, row) => total + row.count, 0);
  const returnTotal = sum(dayEnd.return_void_trans.map((row) => row.amount));
  const discountTotal = {
    before: sum(dayEnd.discounts.map((row) => row.before)),
    amount: sum(dayEnd.discounts.map((row) => row.amount)),
    after: sum(dayEnd.discounts.map((row) => row.after)),
  };
  const clockTotal = {
    trans: dayEnd.employee_clock.reduce((total, row) => total + row.trans, 0),
    total_sale: sum(dayEnd.employee_clock.map((row) => row.total_sale)),
  };

  return (
    <>
      <Section title="1. Summary overview">
        <div className="overflow-x-auto">
          <div className="grid min-w-full grid-cols-2 divide-x divide-y divide-card-border md:grid-cols-3 xl:grid-cols-6">
            {dayEnd.summary.lines.map((item) => (
              <div key={item.label} className="px-3 py-2">
                <p className="text-[13px] leading-4 text-text-secondary">{item.label}</p>
                <p className={cn("mt-0.5 text-lg leading-6 font-semibold whitespace-nowrap tabular-nums", item.kind === "money" ? amountClass(asNumber(item.value)) : "text-text-primary")}>
                  {item.kind === "money" ? money(asNumber(item.value)) : item.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section title="2. Department sales summary">
        <DataTable
          sourceCount={departments.length}
          minWidth="46rem"
          head={[
            { label: "#" },
            { label: "Department" },
            { label: "Trans", align: "right" },
            { label: "Qty", align: "right" },
            { label: "Amount", align: "right" },
            { label: "Discount", align: "right" },
            { label: "Disc %", align: "right" },
            { label: "Subtotal", align: "right" },
            { label: "Tax", align: "right" },
            { label: "Total", align: "right" },
            { label: "Sales %", align: "right" },
          ]}
          rows={[
            ...departments.map((row) => ({
              key: `${row.no}-${row.name}`,
              cells: [
                field(row.no),
                field(row.name, "left", "font-medium text-text-primary"),
                field(row.trans, "right"),
                field(quantity(row.qty), "right"),
                field(money(asNumber(row.amount)), "right"),
                field(money(asNumber(row.discount)), "right", amountClass(asNumber(row.discount))),
                field(pct(asNumber(row.discount_pct)), "right"),
                field(money(asNumber(row.subtotal)), "right"),
                field(money(asNumber(row.tax)), "right"),
                field(money(asNumber(row.total)), "right", "font-medium text-text-primary"),
                field(pct(asNumber(row.sales_pct)), "right"),
              ],
            })),
            {
              key: "department-total",
              total: true,
              cells: [
                field(" "),
                field("Grand total"),
                field(departmentTotal.trans, "right"),
                field(quantity(departmentTotal.qty.toFixed(2)), "right"),
                field(money(departmentTotal.amount), "right"),
                field(money(departmentTotal.discount), "right", amountClass(departmentTotal.discount)),
                field(pct(departments.length ? 100 : 0), "right"),
                field(money(departmentTotal.subtotal), "right"),
                field(money(departmentTotal.tax), "right"),
                field(money(departmentTotal.total), "right"),
                field(pct(departments.length ? 100 : 0), "right"),
              ],
            },
          ]}
        />
      </Section>

      <div className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-2">
        <Section title="3. Order type / service summary">
          <DataTable
            sourceCount={dayEnd.service_summary.length}
            head={[{ label: "#" }, { label: "Order type" }, { label: "Count", align: "right" }, { label: "Amount", align: "right" }]}
            rows={[
              ...dayEnd.service_summary.map((row) => ({
                key: `${row.no}-${row.name}`,
                cells: [
                  field(row.no),
                  field(row.name, "left", "font-medium text-text-primary"),
                  field(row.count, "right"),
                  field(money(asNumber(row.amount)), "right"),
                ],
              })),
              { key: "service-total", total: true, cells: [field(" "), field("Total"), field(serviceTotal.count, "right"), field(money(serviceTotal.amount), "right")] },
            ]}
          />
        </Section>
        <Section title="4. Tax summary">
          <DataTable
            sourceCount={dayEnd.tax_summary.length}
            head={[{ label: "#" }, { label: "Tax name" }, { label: "Taxable", align: "right" }, { label: "Tax", align: "right" }]}
            rows={[
              ...dayEnd.tax_summary.map((row) => ({
                key: `${row.no}-${row.name}`,
                cells: [
                  field(row.no),
                  field(row.name, "left", "font-medium text-text-primary"),
                  field(money(asNumber(row.taxable)), "right"),
                  field(money(asNumber(row.tax)), "right"),
                ],
              })),
              { key: "tax-total", total: true, cells: [field(" "), field("Total"), field(money(taxTotal.taxable), "right"), field(money(taxTotal.tax), "right")] },
            ]}
          />
        </Section>
      </div>

      <Section title="5. Tender / payment summary">
        <DataTable
          sourceCount={dayEnd.tender_summary.length}
          minWidth="40rem"
          head={[
            { label: "#" },
            { label: "Tender" },
            { label: "Count", align: "right" },
            { label: "Sale", align: "right" },
            { label: "Return", align: "right" },
            { label: "Void", align: "right" },
            { label: "Net amount", align: "right" },
          ]}
          rows={[
            ...dayEnd.tender_summary.map((row) => ({
              key: `${row.no}-${row.name}`,
              cells: [
                field(row.no),
                field(row.name, "left", "font-medium text-text-primary"),
                field(row.count, "right"),
                field(money(asNumber(row.sale)), "right"),
                cashAmount(row.return),
                cashAmount(row.void),
                field(money(asNumber(row.net)), "right", amountClass(asNumber(row.net), true)),
              ],
            })),
            {
              key: "tender-total",
              total: true,
              cells: [
                field(" "),
                field("Total"),
                field(tenderTotal.count, "right"),
                field(money(tenderTotal.sale), "right"),
                field(money(tenderTotal.return), "right", amountClass(tenderTotal.return)),
                field(money(tenderTotal.void), "right", amountClass(tenderTotal.void)),
                field(money(tenderTotal.net), "right"),
              ],
            },
          ]}
        />
      </Section>

      <Section title="6. Tips & fees summary">
        <DataTable
          sourceCount={dayEnd.tips_fees.length}
          head={[{ label: "#" }, { label: "Description" }, { label: "Count", align: "right" }, { label: "Amount", align: "right" }]}
          rows={[
            ...dayEnd.tips_fees.map((row) => ({
              key: `${row.no}-${row.name}`,
              cells: [
                field(row.no),
                field(row.name, "left", "font-medium text-text-primary"),
                field(row.count, "right"),
                field(money(asNumber(row.amount)), "right"),
              ],
            })),
            { key: "tips-total", total: true, cells: [field(" "), field("Total"), field(tipsTotal.count, "right"), field(money(tipsTotal.amount), "right")] },
          ]}
        />
      </Section>

      <div className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-2">
        <Section title="7. Card payment summary">
          <DataTable
            sourceCount={dayEnd.card_summary.length}
            head={[{ label: "#" }, { label: "Card" }, { label: "Count", align: "right" }, { label: "Sale", align: "right" }, { label: "Tip", align: "right" }, { label: "Total", align: "right" }]}
            rows={[
              ...dayEnd.card_summary.map((row) => ({
                key: `${row.no}-${row.name}`,
                cells: [
                  field(row.no),
                  field(row.name, "left", "font-medium text-text-primary"),
                  field(row.count, "right"),
                  field(money(asNumber(row.sale)), "right"),
                  field(money(asNumber(row.tip)), "right"),
                  field(money(asNumber(row.total)), "right", "font-medium text-text-primary"),
                ],
              })),
              {
                key: "card-total",
                total: true,
                cells: [field(" "), field("Total"), field(cardTotal.count, "right"), field(money(cardTotal.sale), "right"), field(money(cardTotal.tip), "right"), field(money(cardTotal.total), "right")],
              },
            ]}
          />
        </Section>
        <Section title="8. Device amount summary">
          <DataTable
            sourceCount={dayEnd.device_summary.length}
            head={[{ label: "#" }, { label: "Device" }, { label: "Count", align: "right" }, { label: "Card amount", align: "right" }, { label: "Surcharge", align: "right" }, { label: "Total", align: "right" }]}
            rows={[
              ...dayEnd.device_summary.map((row) => ({
                key: `${row.no}-${row.name}`,
                cells: [
                  field(row.no),
                  field(row.name, "left", "font-medium text-text-primary"),
                  field(row.count, "right"),
                  field(money(asNumber(row.card_amount)), "right"),
                  field(money(asNumber(row.surcharge)), "right"),
                  field(money(asNumber(row.total)), "right", "font-medium text-text-primary"),
                ],
              })),
              {
                key: "device-total",
                total: true,
                cells: [field(" "), field("Total"), field(deviceTotal.count, "right"), field(money(deviceTotal.card_amount), "right"), field(money(deviceTotal.surcharge), "right"), field(money(deviceTotal.total), "right")],
              },
            ]}
          />
        </Section>
      </div>

      <Section title="9. Cash audit summary">
        <DataTable
          sourceCount={dayEnd.cash_audit.length}
          minWidth="58rem"
          head={[
            { label: "#" },
            { label: "Shift" },
            { label: "Employee" },
            { label: "Open", align: "right" },
            { label: "Sales", align: "right" },
            { label: "Tip", align: "right" },
            { label: "Close", align: "right" },
            { label: "Total", align: "right" },
            { label: "Cash grat.", align: "right" },
            { label: "NC tip", align: "right" },
            { label: "Cash tip", align: "right" },
            { label: "NC withheld", align: "right" },
            { label: "Grat. withheld", align: "right" },
            { label: "Owed to rest", align: "right" },
            { label: "Received", align: "right" },
          ]}
          rows={[
            ...dayEnd.cash_audit.map((row) => ({
              key: `${row.no}-${row.employee}`,
              cells: [
                field(row.no),
                field(row.shift),
                field(row.employee, "left", "font-medium text-text-primary"),
                field(money(asNumber(row.open)), "right"),
                field(money(asNumber(row.sales)), "right"),
                field(money(asNumber(row.tip)), "right"),
                field(money(asNumber(row.close)), "right"),
                field(money(asNumber(row.total)), "right"),
                field(money(asNumber(row.cash_gratuity)), "right"),
                field(money(asNumber(row.non_cash_tip)), "right"),
                field(money(asNumber(row.cash_tip)), "right"),
                field(money(asNumber(row.non_cash_tip_withheld)), "right"),
                field(money(asNumber(row.gratuity_withheld)), "right"),
                field(money(asNumber(row.owed_to_rest)), "right", amountClass(asNumber(row.owed_to_rest))),
                field(money(asNumber(row.received)), "right"),
              ],
            })),
            {
              key: "cash-total",
              total: true,
              cells: [
                field(" "),
                field(" "),
                field("Total"),
                ...cashMoneyKeys.map((key) => field(money(cashTotal[key]), "right", key === "owed_to_rest" ? amountClass(cashTotal[key]) : undefined)),
              ],
            },
          ]}
        />
      </Section>

      <div className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-2">
        <Section title="10. Rounding adjustment summary">
          <DataTable
            sourceCount={dayEnd.rounding_adjustment.length}
            head={[{ label: "Description" }, { label: "Amount", align: "right" }]}
            rows={[
              ...dayEnd.rounding_adjustment.map((row, index) => ({
                key: `${index}-${row.label}`,
                cells: [field(row.label, "left", "font-medium text-text-primary"), cashAmount(row.amount)],
              })),
              { key: "rounding-total", total: true, cells: [field("Total rounding adjustment"), field(money(roundingTotal), "right", amountClass(roundingTotal))] },
            ]}
          />
        </Section>
        <Section title="11. External payment summary">
          <DataTable
            sourceCount={dayEnd.external_payment.length}
            head={[{ label: "#" }, { label: "Type" }, { label: "Count", align: "right" }, { label: "Amount", align: "right" }]}
            rows={[
              ...dayEnd.external_payment.map((row) => ({
                key: `${row.no}-${row.type}`,
                cells: [field(row.no), field(row.type, "left", "font-medium text-text-primary"), field(row.count, "right"), field(money(asNumber(row.amount)), "right")],
              })),
              { key: "external-total", total: true, cells: [field(" "), field("Total"), field(externalTotal.count, "right"), field(money(externalTotal.amount), "right")] },
            ]}
          />
        </Section>
        <Section title="12. Gift card payment summary">
          <DataTable
            sourceCount={dayEnd.gift_card_payment.length}
            head={[{ label: "#" }, { label: "Gift card" }, { label: "Count", align: "right" }, { label: "Amount", align: "right" }]}
            rows={[
              ...dayEnd.gift_card_payment.map((row) => ({
                key: `${row.no}-${row.name}`,
                cells: [field(row.no), field(row.name, "left", "font-medium text-text-primary"), field(row.count, "right"), field(money(asNumber(row.amount)), "right")],
              })),
              { key: "gift-pay-total", total: true, cells: [field(" "), field("Total"), field(giftPayTotal.count, "right"), field(money(giftPayTotal.amount), "right")] },
            ]}
          />
        </Section>
        <Section title="13. Gift card purchase summary">
          <DataTable
            sourceCount={dayEnd.gift_card_purchase.length}
            head={[{ label: "#" }, { label: "Gift card" }, { label: "Count", align: "right" }, { label: "Amount", align: "right" }]}
            rows={[
              ...dayEnd.gift_card_purchase.map((row) => ({
                key: `${row.no}-${row.name}`,
                cells: [field(row.no), field(row.name, "left", "font-medium text-text-primary"), field(row.count, "right"), field(money(asNumber(row.amount)), "right")],
              })),
              { key: "gift-buy-total", total: true, cells: [field(" "), field("Total"), field(giftBuyTotal.count, "right"), field(money(giftBuyTotal.amount), "right")] },
            ]}
          />
        </Section>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-2">
        <Section title="14. Void items">
          <DataTable
            sourceCount={dayEnd.void_items.length}
            head={[{ label: "#" }, { label: "Void reason" }, { label: "Count", align: "right" }, { label: "Employee" }, { label: "Shift", align: "right" }]}
            rows={[
              ...dayEnd.void_items.map((row) => ({
                key: `${row.no}-${row.reason}`,
                cells: [field(row.no), field(row.reason, "left", "font-medium text-text-primary"), field(row.count, "right"), field(row.employee), field(row.shift, "right")],
              })),
              { key: "void-total", total: true, cells: [field(" "), field("Total"), field(voidCount, "right"), field(" "), field(" ")] },
            ]}
          />
        </Section>
        <Section title="15. Return / void transaction" className="min-w-0">
          <DataTable
            sourceCount={dayEnd.return_void_trans.length}
            minWidth="40rem"
            head={[
              { label: "#" },
              { label: "Check #" },
              { label: "Type" },
              { label: "Tender" },
              { label: "Amount", align: "right" },
              { label: "Performed by" },
              { label: "Terminal" },
            ]}
            rows={[
              ...dayEnd.return_void_trans.map((row) => ({
                key: `${row.no}-${row.check}-${row.type}`,
                cells: [
                  field(row.no),
                  field(row.check, "left", "font-medium text-text-primary"),
                  field(
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs leading-4 font-semibold whitespace-nowrap",
                        row.type === "VOID" ? "bg-badge-error-background text-badge-error-text" : "bg-badge-warning-background text-badge-warning-text",
                      )}
                    >
                      {row.type}
                    </span>,
                  ),
                  field(row.tender),
                  field(money(asNumber(row.amount)), "right", amountClass(asNumber(row.amount), true)),
                  field(row.by),
                  field(row.terminal),
                ],
              })),
              {
                key: "return-total",
                total: true,
                cells: [field(" "), field(" "), field("Total"), field(" "), field(money(returnTotal), "right", amountClass(returnTotal)), field(" "), field(" ")],
              },
            ]}
          />
        </Section>
        <Section title="16. Discount summary" className="min-w-0">
          <DataTable
            sourceCount={dayEnd.discounts.length}
            minWidth="36rem"
            head={[
              { label: "#" },
              { label: "Check #" },
              { label: "Discount name" },
              { label: "Reason" },
              { label: "Before", align: "right" },
              { label: "Amount", align: "right" },
              { label: "After", align: "right" },
            ]}
            rows={[
              ...dayEnd.discounts.map((row) => ({
                key: `${row.no}-${row.check}-${row.reason}`,
                cells: [
                  field(row.no),
                  field(row.check, "left", "font-medium text-text-primary"),
                  field(row.name),
                  field(row.reason),
                  field(money(asNumber(row.before)), "right", amountClass(asNumber(row.before))),
                  field(money(asNumber(row.amount)), "right", amountClass(asNumber(row.amount))),
                  field(money(asNumber(row.after)), "right", amountClass(asNumber(row.after))),
                ],
              })),
              {
                key: "discount-total",
                total: true,
                cells: [
                  field(" "),
                  field(" "),
                  field("Total"),
                  field(" "),
                  field(money(discountTotal.before), "right"),
                  field(money(discountTotal.amount), "right", amountClass(discountTotal.amount)),
                  field(money(discountTotal.after), "right"),
                ],
              },
            ]}
          />
        </Section>
      </div>

      <Section title="17. Employee clock in / out">
        <DataTable
          sourceCount={dayEnd.employee_clock.length}
          minWidth="44rem"
          head={[
            { label: "#" },
            { label: "Employee" },
            { label: "#Trans", align: "right" },
            { label: "Role" },
            { label: "Clock in" },
            { label: "Clock out" },
            { label: "Break" },
            { label: "Work hours" },
            { label: "Total sale", align: "right" },
          ]}
          rows={[
            ...dayEnd.employee_clock.map((row) => ({
              key: `${row.no}-${row.employee}`,
              cells: [
                field(row.no),
                field(row.employee, "left", "font-medium text-text-primary"),
                field(row.trans, "right"),
                field(row.role),
                field(row.clock_in),
                field(row.clock_out),
                field(row.break_hours),
                field(row.work_hours),
                field(money(asNumber(row.total_sale)), "right"),
              ],
            })),
            {
              key: "clock-total",
              total: true,
              cells: [field(" "), field("Total"), field(clockTotal.trans, "right"), field(" "), field(" "), field(" "), field(" "), field(" "), field(money(clockTotal.total_sale), "right")],
            },
          ]}
        />
      </Section>

      <Section title="18. Menu item stock status">
        <DataTable
          sourceCount={dayEnd.menu_item_stock.length}
          head={[{ label: "#" }, { label: "Item" }, { label: "SKU" }, { label: "On hand", align: "right" }, { label: "Status" }]}
          rows={dayEnd.menu_item_stock.map((row) => ({
            key: `${row.no}-${row.sku}`,
            cells: [field(row.no), field(row.name, "left", "font-medium text-text-primary"), field(row.sku), field(row.on_hand, "right"), field(row.status)],
          }))}
        />
      </Section>
    </>
  );
}

export default function RestaurantDayEndDetail({ id }: { id: string }) {
  const router = useRouter();
  const { selectedStore } = useStore();
  const storeCode = selectedStore?.storeCode ?? "";
  const report = useQuery({
    queryKey: reportingQueryKey(storeCode, { report: "restaurant-day-end-detail", id }),
    enabled: Boolean(storeCode),
    queryFn: async ({ signal }): Promise<DayEndDetailResponse> => {
      const params = new URLSearchParams({ store_code: storeCode, id });
      const response = await fetch(`/api/reporting/restaurant/day-end?${params}`, { signal, cache: "no-store" });
      if (response.status === 404) return { timezone: selectedStore?.timezone ?? "UTC", day_end: null };
      const body = (await response.json()) as DayEndDetailResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load this day-end report.");
      return body;
    },
  });
  const dayEnd = report.data?.day_end;
  const timezone = report.data?.timezone ?? selectedStore?.timezone ?? "UTC";
  const [printedAt, setPrintedAt] = useState("");
  useEffect(() => {
    // The stamp is the browser clock at open, matching the shift report header.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- captured once from the browser clock
    setPrintedAt(printedAtLabel(new Date()));
  }, []);

  if (!storeCode) {
    return <p className="px-4 py-4 text-[13px] text-text-secondary">Select a restaurant store to open this day-end report.</p>;
  }
  if (report.isSuccess && !dayEnd) notFound();
  if (!dayEnd) {
    if (!report.error) return <ReportSkeleton />;
    return (
      <div className="px-4 py-4 text-sm text-text-secondary sm:px-6">
        <span role="alert" className="text-error-500">
          {report.error.message}{" "}
          <Button size="xs" appearance="outline" onPress={() => void report.refetch()}>
            Retry
          </Button>
        </span>
      </div>
    );
  }

  return (
    <div className="mt-2 min-w-0 max-w-full space-y-2.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:mt-3 lg:px-4">
      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <Button appearance="outline" size="sm" className="w-fit gap-1.5" onPress={() => router.push("/report/day-end-report")}>
            <ArrowLeft />
            Day End report
          </Button>
          <h1 className="text-center text-[22px] leading-7 font-semibold text-text-primary">Day End Report</h1>
          <span aria-hidden className="hidden sm:block" />
        </div>
        <p className="text-center text-[13px] leading-5 text-text-secondary">
          {dayEnd.batch_code} · {dayEnd.terminal_name ?? ""} · {dayEnd.summary.user_name ?? ""}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-card-border bg-card-surface-area px-2 py-2 sm:grid-cols-3 xl:grid-cols-6">
        <Stamp label="Business date" value={businessDateLabel(dayEnd.business_date)} />
        <Stamp label="Day start" value={clock(dayEnd.batch_start, timezone)} />
        <Stamp label="Day end" value={clock(dayEnd.batch_end, timezone)} />
        <Stamp label="Batch" value={dayEnd.batch_code} />
        <Stamp label="Terminal" value={dayEnd.terminal_name ?? ""} />
        <Stamp label="Printed" value={printedAt} />
      </div>

      <RestaurantDayEndSections dayEnd={dayEnd} />

    </div>
  );
}
