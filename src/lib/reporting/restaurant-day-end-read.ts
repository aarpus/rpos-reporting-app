import type { Client } from "pg";
import type { RestaurantDayEndReport, RestaurantDayEndStatus } from "./restaurant-day-end-snapshot.ts";
import { storedRestaurantDayEnd } from "./restaurant-day-end-sync.ts";
import { resolveRestaurantReportingScope, type RestaurantReportScope } from "./restaurant-shift-read.ts";
import { ReportingError, businessDate, schemaIdentifier } from "./snapshot.ts";

export type RestaurantDayEndDetail = RestaurantDayEndReport & { id: string };

export type RestaurantDayEndListRow = {
  id: string;
  batch_id: string | null;
  batch_code: string;
  status: RestaurantDayEndStatus;
  business_date: string;
  batch_start: string | null;
  batch_end: string | null;
  terminal_name: string | null;
};

function reportTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_day_end`;
}

function iso(value: unknown, name: string) {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(typeof value === "string" || typeof value === "number" ? value : "");
  if (!Number.isFinite(date.getTime())) throw new ReportingError(`Invalid stored ${name}.`, 503);
  return date.toISOString();
}

function listRow(record: Record<string, unknown>): RestaurantDayEndListRow {
  const status = record.status;
  if (status !== "OPEN" && status !== "CLOSED") throw new ReportingError("Invalid stored status.", 503);
  const business_date = String(record.business_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(business_date)) throw new ReportingError("Invalid stored business_date.", 503);
  return {
    id: String(record.id),
    batch_id: record.batch_id === null || record.batch_id === undefined ? null : String(record.batch_id),
    batch_code: String(record.batch_code),
    status,
    business_date,
    batch_start: iso(record.batch_start, "batch_start"),
    batch_end: iso(record.batch_end, "batch_end"),
    terminal_name: record.terminal_name === null || record.terminal_name === undefined ? null : String(record.terminal_name),
  };
}

export function parseRestaurantDayEndFilters(params: URLSearchParams) {
  const from = businessDate(params.get("from"));
  const to = businessDate(params.get("to"));
  if (from > to) throw new ReportingError("from must not be after to.");
  return { from, to };
}

export async function readRestaurantDayEndList(
  db: Pick<Client, "query">,
  scope: RestaurantReportScope,
  filters: { from: string; to: string },
) {
  const result = await db.query(
    `SELECT "id"::text AS id, "batch_id"::text AS batch_id, "batch_code", "status", "business_date"::text AS business_date,
      "batch_start", "batch_end", "terminal_name"
     FROM ${reportTable(scope.schemaName)}
     WHERE "business_date" >= $1::date AND "business_date" <= $2::date
     ORDER BY "batch_end" DESC NULLS LAST, "batch_start" DESC NULLS LAST, "id" DESC`,
    [filters.from, filters.to],
  );
  return result.rows.map((row) => listRow(row as Record<string, unknown>));
}

export function parseRestaurantDayEndId(value: string) {
  if (!/^\d+$/.test(value) || value.length > 19 || BigInt(value) <= BigInt(0) || BigInt(value) > BigInt("9223372036854775807"))
    throw new ReportingError("Invalid day-end report id.");
  return value;
}

const detailColumns = `"id"::text AS id, "batch_id"::text AS batch_id, "batch_code", "status", "business_date"::text AS business_date,
  "batch_start", "batch_end", "terminal_name", "summary", "department_sales", "service_summary", "tax_summary", "tender_summary",
  "tips_fees", "card_summary", "device_summary", "cash_audit", "rounding_adjustment", "external_payment", "gift_card_payment",
  "gift_card_purchase", "void_items", "return_void_trans", "discounts", "employee_clock", "menu_item_stock"`;

export async function readRestaurantDayEndDetail(
  db: Pick<Client, "query">,
  scope: RestaurantReportScope,
  id: string,
): Promise<RestaurantDayEndDetail | null> {
  const result = await db.query(
    `SELECT ${detailColumns} FROM ${reportTable(scope.schemaName)} WHERE "id" = $1::bigint`,
    [id],
  );
  if (!result.rowCount) return null;
  const record = result.rows[0] as Record<string, unknown>;
  return { id: String(record.id), ...storedRestaurantDayEnd(record) };
}

export async function readRestaurantDayEndRange(
  db: Pick<Client, "query">,
  scope: RestaurantReportScope,
  filters: { from: string; to: string },
): Promise<RestaurantDayEndDetail[]> {
  const result = await db.query(
    `SELECT ${detailColumns} FROM ${reportTable(scope.schemaName)}
     WHERE "business_date" >= $1::date AND "business_date" <= $2::date
     ORDER BY "business_date" ASC, "batch_start" ASC NULLS LAST, "id" ASC`,
    [filters.from, filters.to],
  );
  return result.rows.map((row) => {
    const record = row as Record<string, unknown>;
    return { id: String(record.id), ...storedRestaurantDayEnd(record) };
  });
}

export { resolveRestaurantReportingScope };
