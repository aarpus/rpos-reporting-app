import type { Client } from "pg";
import {
  type CardSummaryRow,
  type CashAuditRow,
  type DayEndSummary,
  type DepartmentSale,
  type DeviceSummaryRow,
  type DiscountRow,
  type EmployeeClockRow,
  type ExternalPaymentRow,
  type GiftCardRow,
  type MenuItemStockRow,
  type RestaurantDayEndReport,
  type RestaurantDayEndSnapshot,
  type ReturnVoidRow,
  type RoundingRow,
  type ServiceSummaryRow,
  type TaxSummaryRow,
  type TenderSummaryRow,
  type TipsFeeRow,
  type VoidItemRow,
} from "./restaurant-day-end-snapshot.ts";
import { ReportingError, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";

export type RestaurantDayEndSyncResult = {
  status: "accepted" | "duplicate";
  request_id: string;
  batch_id: string;
};

function dayEndTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_day_end`;
}

async function assertRestaurantScope(db: Pick<Client, "query">, scope: ReportingScope) {
  const active = await db.query(
    `SELECT 1 FROM public.stores s JOIN public.store_reporting_schemas r ON r.store_code = s.store_code
     WHERE s.store_code = $1 AND r.schema_name = $2
     AND s.active AND s.store_type = 'RESTAURANT' AND r.reporting_version = 1
     FOR SHARE OF s, r`,
    [scope.storeCode, scope.schemaName],
  );
  if (!active.rowCount) throw new ReportingError("Store reporting scope unavailable.", 403);
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, canonical(record[key])]));
  }
  return value;
}

function sameJson(left: unknown, right: unknown) {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}

function sameDayEnd(left: RestaurantDayEndReport, right: RestaurantDayEndReport) {
  return left.batch_id === right.batch_id
    && left.batch_code === right.batch_code
    && left.status === right.status
    && left.business_date === right.business_date
    && left.batch_start === right.batch_start
    && left.batch_end === right.batch_end
    && left.terminal_name === right.terminal_name
    && sameJson(left.summary, right.summary)
    && sameJson(left.department_sales, right.department_sales)
    && sameJson(left.service_summary, right.service_summary)
    && sameJson(left.tax_summary, right.tax_summary)
    && sameJson(left.tender_summary, right.tender_summary)
    && sameJson(left.tips_fees, right.tips_fees)
    && sameJson(left.card_summary, right.card_summary)
    && sameJson(left.device_summary, right.device_summary)
    && sameJson(left.cash_audit, right.cash_audit)
    && sameJson(left.rounding_adjustment, right.rounding_adjustment)
    && sameJson(left.external_payment, right.external_payment)
    && sameJson(left.gift_card_payment, right.gift_card_payment)
    && sameJson(left.gift_card_purchase, right.gift_card_purchase)
    && sameJson(left.void_items, right.void_items)
    && sameJson(left.return_void_trans, right.return_void_trans)
    && sameJson(left.discounts, right.discounts)
    && sameJson(left.employee_clock, right.employee_clock)
    && sameJson(left.menu_item_stock, right.menu_item_stock);
}

function storedTimestamp(value: unknown, name: string) {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(typeof value === "string" || typeof value === "number" ? value : "");
  if (!Number.isFinite(date.getTime())) throw new ReportingError(`Invalid stored ${name}.`, 503);
  return date.toISOString();
}

function jsonValue(value: unknown, name: string) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new ReportingError(`Invalid stored ${name}.`, 503);
  }
}

function storedSummary(value: unknown): DayEndSummary {
  const parsed = jsonValue(value, "summary");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new ReportingError("Invalid stored summary.", 503);
  const record = parsed as Record<string, unknown>;
  const lines = record.lines === undefined ? [] : record.lines;
  if (!Array.isArray(lines)) throw new ReportingError("Invalid stored summary.", 503);
  return {
    user_name: record.user_name === null || record.user_name === undefined ? null : String(record.user_name),
    lines: lines.map((line) => {
      if (!line || typeof line !== "object" || Array.isArray(line)) throw new ReportingError("Invalid stored summary.", 503);
      const row = line as Record<string, unknown>;
      if (row.kind !== "money" && row.kind !== "count" && row.kind !== "text") throw new ReportingError("Invalid stored summary.", 503);
      if (typeof row.label !== "string" || typeof row.value !== "string") throw new ReportingError("Invalid stored summary.", 503);
      return { label: row.label, value: row.value, kind: row.kind };
    }),
  };
}

function storedArray<T>(value: unknown, name: string): T[] {
  const parsed = jsonValue(value, name);
  if (!Array.isArray(parsed)) throw new ReportingError(`Invalid stored ${name}.`, 503);
  return parsed as T[];
}

export function storedRestaurantDayEnd(record: Record<string, unknown>): RestaurantDayEndReport {
  const status = record.status;
  if (status !== "OPEN" && status !== "CLOSED") throw new ReportingError("Invalid stored status.", 503);
  const business_date = String(record.business_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(business_date)) throw new ReportingError("Invalid stored business_date.", 503);
  return {
    batch_id: String(record.batch_id),
    batch_code: String(record.batch_code),
    status,
    business_date,
    batch_start: storedTimestamp(record.batch_start, "batch_start"),
    batch_end: storedTimestamp(record.batch_end, "batch_end"),
    terminal_name: record.terminal_name === null || record.terminal_name === undefined ? null : String(record.terminal_name),
    summary: storedSummary(record.summary),
    department_sales: storedArray<DepartmentSale>(record.department_sales, "department_sales"),
    service_summary: storedArray<ServiceSummaryRow>(record.service_summary, "service_summary"),
    tax_summary: storedArray<TaxSummaryRow>(record.tax_summary, "tax_summary"),
    tender_summary: storedArray<TenderSummaryRow>(record.tender_summary, "tender_summary"),
    tips_fees: storedArray<TipsFeeRow>(record.tips_fees, "tips_fees"),
    card_summary: storedArray<CardSummaryRow>(record.card_summary, "card_summary"),
    device_summary: storedArray<DeviceSummaryRow>(record.device_summary, "device_summary"),
    cash_audit: storedArray<CashAuditRow>(record.cash_audit, "cash_audit"),
    rounding_adjustment: storedArray<RoundingRow>(record.rounding_adjustment, "rounding_adjustment"),
    external_payment: storedArray<ExternalPaymentRow>(record.external_payment, "external_payment"),
    gift_card_payment: storedArray<GiftCardRow>(record.gift_card_payment, "gift_card_payment"),
    gift_card_purchase: storedArray<GiftCardRow>(record.gift_card_purchase, "gift_card_purchase"),
    void_items: storedArray<VoidItemRow>(record.void_items, "void_items"),
    return_void_trans: storedArray<ReturnVoidRow>(record.return_void_trans, "return_void_trans"),
    discounts: storedArray<DiscountRow>(record.discounts, "discounts"),
    employee_clock: storedArray<EmployeeClockRow>(record.employee_clock, "employee_clock"),
    menu_item_stock: storedArray<MenuItemStockRow>(record.menu_item_stock, "menu_item_stock"),
  };
}

function dayEndValues(dayEnd: RestaurantDayEndReport) {
  return [
    dayEnd.batch_id,
    dayEnd.batch_code,
    dayEnd.status,
    dayEnd.business_date,
    dayEnd.batch_start,
    dayEnd.batch_end,
    dayEnd.terminal_name,
    JSON.stringify(dayEnd.summary),
    JSON.stringify(dayEnd.department_sales),
    JSON.stringify(dayEnd.service_summary),
    JSON.stringify(dayEnd.tax_summary),
    JSON.stringify(dayEnd.tender_summary),
    JSON.stringify(dayEnd.tips_fees),
    JSON.stringify(dayEnd.card_summary),
    JSON.stringify(dayEnd.device_summary),
    JSON.stringify(dayEnd.cash_audit),
    JSON.stringify(dayEnd.rounding_adjustment),
    JSON.stringify(dayEnd.external_payment),
    JSON.stringify(dayEnd.gift_card_payment),
    JSON.stringify(dayEnd.gift_card_purchase),
    JSON.stringify(dayEnd.void_items),
    JSON.stringify(dayEnd.return_void_trans),
    JSON.stringify(dayEnd.discounts),
    JSON.stringify(dayEnd.employee_clock),
    JSON.stringify(dayEnd.menu_item_stock),
  ];
}

const dayEndColumns = `"batch_id"::text, "batch_code", "status", "business_date"::text, "batch_start", "batch_end", "terminal_name",
  "summary", "department_sales", "service_summary", "tax_summary", "tender_summary", "tips_fees", "card_summary", "device_summary",
  "cash_audit", "rounding_adjustment", "external_payment", "gift_card_payment", "gift_card_purchase", "void_items",
  "return_void_trans", "discounts", "employee_clock", "menu_item_stock"`;

export async function syncRestaurantDayEnd(db: Pick<Client, "query">, scope: ReportingScope, snapshot: RestaurantDayEndSnapshot): Promise<RestaurantDayEndSyncResult> {
  const batchId = snapshot.day_end.batch_id;
  await db.query("BEGIN");
  try {
    await assertRestaurantScope(db, scope);
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
      `${scope.schemaName}:restaurant:day-end:${scope.storeCode}`,
      batchId,
    ]);
    const existingResult = await db.query(
      `SELECT ${dayEndColumns} FROM ${dayEndTable(scope.schemaName)} WHERE "batch_id" = $1::bigint FOR UPDATE`,
      [batchId],
    );
    if ((existingResult.rowCount ?? 0) > 1) throw new ReportingError("batch_id is already duplicated in this store.", 409);
    const existing = existingResult.rowCount ? storedRestaurantDayEnd(existingResult.rows[0] as Record<string, unknown>) : null;
    if (existing && sameDayEnd(existing, snapshot.day_end)) {
      await db.query("COMMIT");
      return { status: "duplicate", request_id: snapshot.request_id, batch_id: batchId };
    }
    const values = dayEndValues(snapshot.day_end);
    if (existing) {
      const result = await db.query(
        `UPDATE ${dayEndTable(scope.schemaName)} SET
          "batch_code" = $2, "status" = $3, "business_date" = $4::date, "batch_start" = $5::timestamptz, "batch_end" = $6::timestamptz,
          "terminal_name" = $7, "summary" = $8::jsonb, "department_sales" = $9::jsonb, "service_summary" = $10::jsonb,
          "tax_summary" = $11::jsonb, "tender_summary" = $12::jsonb, "tips_fees" = $13::jsonb, "card_summary" = $14::jsonb,
          "device_summary" = $15::jsonb, "cash_audit" = $16::jsonb, "rounding_adjustment" = $17::jsonb, "external_payment" = $18::jsonb,
          "gift_card_payment" = $19::jsonb, "gift_card_purchase" = $20::jsonb, "void_items" = $21::jsonb, "return_void_trans" = $22::jsonb,
          "discounts" = $23::jsonb, "employee_clock" = $24::jsonb, "menu_item_stock" = $25::jsonb
         WHERE "batch_id" = $1::bigint`,
        values,
      );
      if (result.rowCount !== 1) throw new ReportingError("Restaurant day-end update did not match one record.", 409);
    } else {
      await db.query(
        `INSERT INTO ${dayEndTable(scope.schemaName)} (
          "batch_id", "batch_code", "status", "business_date", "batch_start", "batch_end", "terminal_name",
          "summary", "department_sales", "service_summary", "tax_summary", "tender_summary", "tips_fees", "card_summary",
          "device_summary", "cash_audit", "rounding_adjustment", "external_payment", "gift_card_payment", "gift_card_purchase",
          "void_items", "return_void_trans", "discounts", "employee_clock", "menu_item_stock"
        ) VALUES (
          $1::bigint, $2, $3, $4::date, $5::timestamptz, $6::timestamptz, $7,
          $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb,
          $15::jsonb, $16::jsonb, $17::jsonb, $18::jsonb, $19::jsonb, $20::jsonb,
          $21::jsonb, $22::jsonb, $23::jsonb, $24::jsonb, $25::jsonb
        )`,
        values,
      );
    }
    await db.query("COMMIT");
    return { status: "accepted", request_id: snapshot.request_id, batch_id: batchId };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
