import type { Client } from "pg";
import {
  type CardPaymentRow,
  type CashAuditRow,
  type DepartmentSale,
  type DiscountRow,
  type RestaurantShiftReport,
  type RestaurantShiftSnapshot,
  type ReturnVoidRow,
  type ShiftSummary,
  type VoidItemRow,
} from "./restaurant-shift-snapshot.ts";
import { ReportingError, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";

export type RestaurantShiftSyncResult = {
  status: "accepted" | "duplicate";
  request_id: string;
  shift_id: string;
};

function shiftTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_shift`;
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

function sameShift(left: RestaurantShiftReport, right: RestaurantShiftReport) {
  return left.shift_id === right.shift_id
    && left.shift_code === right.shift_code
    && left.station_code === right.station_code
    && left.station_name === right.station_name
    && left.business_date === right.business_date
    && left.batchid === right.batchid
    && left.batch_code === right.batch_code
    && left.shift_start === right.shift_start
    && left.shift_end === right.shift_end
    && left.status === right.status
    && sameJson(left.summary, right.summary)
    && sameJson(left.department_sales, right.department_sales)
    && sameJson(left.cash_audit, right.cash_audit)
    && sameJson(left.card_payments, right.card_payments)
    && sameJson(left.return_void_trans, right.return_void_trans)
    && sameJson(left.discounts, right.discounts)
    && sameJson(left.void_items, right.void_items);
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

function storedSummary(value: unknown): ShiftSummary {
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

export function storedRestaurantShift(record: Record<string, unknown>): RestaurantShiftReport {
  const status = record.status;
  if (status !== "Open" && status !== "Close") throw new ReportingError("Invalid stored status.", 503);
  const business_date = String(record.business_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(business_date)) throw new ReportingError("Invalid stored business_date.", 503);
  return {
    shift_id: String(record.shift_id),
    shift_code: record.shift_code === null || record.shift_code === undefined ? null : String(record.shift_code),
    station_code: record.station_code === null || record.station_code === undefined ? null : String(record.station_code),
    station_name: record.station_name === null || record.station_name === undefined ? null : String(record.station_name),
    business_date,
    batchid: record.batchid === null || record.batchid === undefined ? null : String(record.batchid),
    batch_code: String(record.batch_code),
    shift_start: storedTimestamp(record.shift_start, "shift_start"),
    shift_end: storedTimestamp(record.shift_end, "shift_end"),
    status,
    summary: storedSummary(record.summary),
    department_sales: storedArray<DepartmentSale>(record.department_sales, "department_sales"),
    cash_audit: storedArray<CashAuditRow>(record.cash_audit, "cash_audit"),
    card_payments: storedArray<CardPaymentRow>(record.card_payments, "card_payments"),
    return_void_trans: storedArray<ReturnVoidRow>(record.return_void_trans, "return_void_trans"),
    discounts: storedArray<DiscountRow>(record.discounts, "discounts"),
    void_items: storedArray<VoidItemRow>(record.void_items, "void_items"),
  };
}

function shiftValues(storeCode: string, shift: RestaurantShiftReport) {
  return [
    storeCode,
    shift.shift_id,
    shift.shift_code,
    shift.station_code,
    shift.station_name,
    shift.business_date,
    shift.batchid,
    shift.batch_code,
    shift.shift_start,
    shift.shift_end,
    shift.status,
    JSON.stringify(shift.summary),
    JSON.stringify(shift.department_sales),
    JSON.stringify(shift.cash_audit),
    JSON.stringify(shift.card_payments),
    JSON.stringify(shift.return_void_trans),
    JSON.stringify(shift.discounts),
    JSON.stringify(shift.void_items),
  ];
}

const shiftColumns = `"shift_id"::text, "shift_code", "station_code", "station_name", "business_date"::text,
  "batchid"::text, "batch_code", "shift_start", "shift_end", "status", "summary", "department_sales",
  "cash_audit", "card_payments", "return_void_trans", "discounts", "void_items"`;

export async function syncRestaurantShift(db: Pick<Client, "query">, scope: ReportingScope, snapshot: RestaurantShiftSnapshot): Promise<RestaurantShiftSyncResult> {
  const shiftId = snapshot.shift.shift_id;
  await db.query("BEGIN");
  try {
    await assertRestaurantScope(db, scope);
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
      `${scope.schemaName}:restaurant:shift:${scope.storeCode}`,
      shiftId,
    ]);
    const existingResult = await db.query(
      `SELECT ${shiftColumns} FROM ${shiftTable(scope.schemaName)} WHERE "store_id" = $1 AND "shift_id" = $2::bigint FOR UPDATE`,
      [scope.storeCode, shiftId],
    );
    if ((existingResult.rowCount ?? 0) > 1) throw new ReportingError("shift_id is already duplicated in this store.", 409);
    const existing = existingResult.rowCount ? storedRestaurantShift(existingResult.rows[0] as Record<string, unknown>) : null;
    if (existing && sameShift(existing, snapshot.shift)) {
      await db.query("COMMIT");
      return { status: "duplicate", request_id: snapshot.request_id, shift_id: shiftId };
    }
    const values = shiftValues(scope.storeCode, snapshot.shift);
    if (existing) {
      const result = await db.query(
        `UPDATE ${shiftTable(scope.schemaName)} SET
          "shift_code" = $3, "station_code" = $4, "station_name" = $5, "business_date" = $6::date,
          "batchid" = $7::bigint, "batch_code" = $8, "shift_start" = $9::timestamptz, "shift_end" = $10::timestamptz,
          "status" = $11, "summary" = $12::jsonb, "department_sales" = $13::jsonb, "cash_audit" = $14::jsonb,
          "card_payments" = $15::jsonb, "return_void_trans" = $16::jsonb, "discounts" = $17::jsonb, "void_items" = $18::jsonb
         WHERE "store_id" = $1 AND "shift_id" = $2::bigint`,
        values,
      );
      if (result.rowCount !== 1) throw new ReportingError("Restaurant shift update did not match one record.", 409);
    } else {
      await db.query(
        `INSERT INTO ${shiftTable(scope.schemaName)} (
          "store_id", "shift_id", "shift_code", "station_code", "station_name", "business_date",
          "batchid", "batch_code", "shift_start", "shift_end", "status", "summary", "department_sales",
          "cash_audit", "card_payments", "return_void_trans", "discounts", "void_items"
        ) VALUES (
          $1, $2::bigint, $3, $4, $5, $6::date, $7::bigint, $8, $9::timestamptz, $10::timestamptz, $11,
          $12::jsonb, $13::jsonb, $14::jsonb, $15::jsonb, $16::jsonb, $17::jsonb, $18::jsonb
        )`,
        values,
      );
    }
    await db.query("COMMIT");
    return { status: "accepted", request_id: snapshot.request_id, shift_id: shiftId };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
