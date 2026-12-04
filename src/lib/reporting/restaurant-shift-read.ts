import type { Client } from "pg";
import { storedRestaurantShift } from "./restaurant-shift-sync.ts";
import type { RestaurantShiftReport, RestaurantShiftStatus } from "./restaurant-shift-snapshot.ts";
import { ReportingError, businessDate, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";

export type RestaurantReportScope = ReportingScope & { timezone: string };
export type RestaurantShiftListRow = {
  id: string;
  shift_id: string;
  shift_code: string | null;
  station_code: string | null;
  station_name: string | null;
  business_date: string;
  batchid: string | null;
  batch_code: string;
  shift_start: string | null;
  shift_end: string | null;
  status: RestaurantShiftStatus;
};
export type RestaurantShiftDetail = RestaurantShiftReport & { id: string };

function reportTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_shift`;
}

function iso(value: unknown, name: string) {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(typeof value === "string" || typeof value === "number" ? value : "");
  if (!Number.isFinite(date.getTime())) throw new ReportingError(`Invalid stored ${name}.`, 503);
  return date.toISOString();
}

function listRow(record: Record<string, unknown>): RestaurantShiftListRow {
  const status = record.status;
  if (status !== "Open" && status !== "Close") throw new ReportingError("Invalid stored status.", 503);
  const business_date = String(record.business_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(business_date)) throw new ReportingError("Invalid stored business_date.", 503);
  return {
    id: String(record.id),
    shift_id: String(record.shift_id),
    shift_code: record.shift_code === null || record.shift_code === undefined ? null : String(record.shift_code),
    station_code: record.station_code === null || record.station_code === undefined ? null : String(record.station_code),
    station_name: record.station_name === null || record.station_name === undefined ? null : String(record.station_name),
    business_date,
    batchid: record.batchid === null || record.batchid === undefined ? null : String(record.batchid),
    batch_code: String(record.batch_code),
    shift_start: iso(record.shift_start, "shift_start"),
    shift_end: iso(record.shift_end, "shift_end"),
    status,
  };
}

export async function resolveRestaurantReportingScope(db: Pick<Client, "query">, user: { id: string; role: string }, storeCode: string): Promise<RestaurantReportScope> {
  const result = await db.query<{ schema_name: string; timezone: string }>(`
    SELECT r.schema_name, s.timezone
    FROM public.stores s JOIN public.store_reporting_schemas r ON r.store_code = s.store_code
    JOIN public.auth_users u ON u.id = $2
    WHERE s.store_code = $1 AND s.active AND s.store_type = 'RESTAURANT' AND r.reporting_version = 1 AND u.active
      AND (u.role = 'ADMIN' OR EXISTS (SELECT 1 FROM public.store_access a WHERE a.user_id = u.id AND a.store_code = s.store_code))`, [storeCode, user.id]);
  const row = result.rows[0];
  if (!row) throw new ReportingError("Store reporting is unavailable or not accessible.", 403);
  return { schemaName: row.schema_name, storeCode, timezone: row.timezone };
}

export function parseRestaurantShiftFilters(params: URLSearchParams) {
  const from = businessDate(params.get("from"));
  const to = businessDate(params.get("to"));
  if (from > to) throw new ReportingError("from must not be after to.");
  return { from, to };
}

export function parseRestaurantShiftId(value: string) {
  if (!/^\d+$/.test(value) || value.length > 19 || BigInt(value) <= BigInt(0) || BigInt(value) > BigInt("9223372036854775807"))
    throw new ReportingError("Invalid shift report id.");
  return value;
}

export async function readRestaurantShiftList(db: Pick<Client, "query">, scope: RestaurantReportScope, filters: { from: string; to: string }) {
  const result = await db.query(
    `SELECT "id"::text AS id, "shift_id"::text AS shift_id, "shift_code", "station_code", "station_name",
      "business_date"::text AS business_date, "batchid"::text AS batchid, "batch_code", "shift_start", "shift_end", "status"
     FROM ${reportTable(scope.schemaName)}
     WHERE "store_id" = $1 AND "business_date" >= $2::date AND "business_date" <= $3::date
     ORDER BY "shift_start" DESC NULLS LAST, "id" DESC`,
    [scope.storeCode, filters.from, filters.to],
  );
  return result.rows.map((row) => listRow(row as Record<string, unknown>));
}

export async function readRestaurantShiftDetail(db: Pick<Client, "query">, scope: RestaurantReportScope, id: string): Promise<RestaurantShiftDetail | null> {
  const result = await db.query(
    `SELECT "id"::text AS id, "shift_id"::text AS shift_id, "shift_code", "station_code", "station_name",
      "business_date"::text AS business_date, "batchid"::text AS batchid, "batch_code", "shift_start", "shift_end", "status",
      "summary", "department_sales", "cash_audit", "card_payments", "return_void_trans", "discounts", "void_items"
     FROM ${reportTable(scope.schemaName)} WHERE "store_id" = $1 AND "id" = $2::bigint`,
    [scope.storeCode, id],
  );
  if (!result.rowCount) return null;
  const record = result.rows[0] as Record<string, unknown>;
  return { id: String(record.id), ...storedRestaurantShift(record) };
}
