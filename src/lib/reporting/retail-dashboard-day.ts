import type { Client } from "pg";
import { quoteRetailIdent } from "./retail-columns.ts";
import { ReportingError, businessDate, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";

export type DashboardDay = {
  batch_id: string;
  business_date: string;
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
export type DashboardDaySnapshot = { request_id: string; dashboard_day: DashboardDay };
export type DashboardDayTotals = Omit<DashboardDay, "batch_id" | "business_date">;
export type DashboardDayScope = ReportingScope & { timezone: string };

const bodyKeys = new Set([
  "batch_id",
  "business_date",
  "totaltransactions",
  "grosssale",
  "netsale",
  "voiditems",
  "discardtransactions",
  "holdtransactions",
  "holdsale",
  "pendingpo",
  "openinvoices",
  "totalinventorycase",
  "totalinventoryunit",
  "inventoryvalue",
]);
const bigintMin = BigInt("-9223372036854775808");
const bigintMax = BigInt("9223372036854775807");

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requestId(value: Record<string, unknown>) {
  if (typeof value.request_id !== "string" || !value.request_id.trim() || value.request_id.length > 160 || value.request_id.includes("\u0000"))
    throw new ReportingError("request_id is required (maximum 160 characters).");
  return value.request_id;
}

function rawNumber(value: unknown, name: string) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new ReportingError(`Invalid ${name}.`);
    return String(value);
  }
  if (typeof value !== "string") throw new ReportingError(`Invalid ${name}.`);
  return value.trim();
}

function count(value: unknown, name: string) {
  const match = /^(-?)(\d+)$/.exec(rawNumber(value, name));
  if (!match || match[2].length > 19) throw new ReportingError(`Invalid ${name}.`);
  const number = BigInt(`${match[1] === "-" ? "-" : ""}${match[2]}`);
  if (number < bigintMin || number > bigintMax) throw new ReportingError(`Invalid ${name}.`);
  return number.toString();
}

function quantity(value: unknown, name: string) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(rawNumber(value, name));
  if (!match || match[2].length > 18 || (match[3] !== undefined && !/^0+$/.test(match[3])))
    throw new ReportingError(`Invalid ${name}.`);
  const whole = match[2].replace(/^0+(?=\d)/, "");
  if (whole === "0") return "0";
  return `${match[1] === "-" ? "-" : ""}${whole}`;
}

function money(value: unknown, name: string) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(rawNumber(value, name));
  if (!match || (match[3] && match[3].length > 2) || match[2].length > 16)
    throw new ReportingError(`Invalid ${name}.`);
  const whole = match[2].replace(/^0+(?=\d)/, "");
  const cents = (match[3] ?? "").padEnd(2, "0");
  if (whole === "0" && cents === "00") return "0.00";
  return `${match[1] === "-" ? "-" : ""}${whole}.${cents}`;
}

function dashboardDay(body: Record<string, unknown>): DashboardDay {
  const batchId = count(body.batch_id, "batch_id");
  if (BigInt(batchId) <= BigInt(0)) throw new ReportingError("batch_id must be a positive id.");
  return {
    batch_id: batchId,
    business_date: businessDate(body.business_date),
    totaltransactions: count(body.totaltransactions, "totaltransactions"),
    grosssale: money(body.grosssale, "grosssale"),
    netsale: money(body.netsale, "netsale"),
    voiditems: count(body.voiditems, "voiditems"),
    discardtransactions: count(body.discardtransactions, "discardtransactions"),
    holdtransactions: count(body.holdtransactions, "holdtransactions"),
    holdsale: money(body.holdsale, "holdsale"),
    pendingpo: count(body.pendingpo, "pendingpo"),
    openinvoices: count(body.openinvoices, "openinvoices"),
    totalinventorycase: quantity(body.totalinventorycase, "totalinventorycase"),
    totalinventoryunit: quantity(body.totalinventoryunit, "totalinventoryunit"),
    inventoryvalue: money(body.inventoryvalue, "inventoryvalue"),
  };
}

export function parseRetailDashboardDay(value: unknown): DashboardDaySnapshot {
  if (Array.isArray(value) || !object(value) || !("request_id" in value) || !("dashboard_day" in value) || Object.keys(value).some((key) => key !== "request_id" && key !== "dashboard_day"))
    throw new ReportingError("Invalid dashboard_day envelope.");
  if (!object(value.dashboard_day) || Object.keys(value.dashboard_day).some((key) => !bodyKeys.has(key)))
    throw new ReportingError("Invalid dashboard_day.");
  return { request_id: requestId(value), dashboard_day: dashboardDay(value.dashboard_day) };
}

function dayTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.${quoteRetailIdent("tbl_dashboard_day")}`;
}

function dayValues(row: DashboardDay) {
  return [
    row.batch_id, row.business_date, row.totaltransactions, row.grosssale, row.netsale, row.voiditems,
    row.discardtransactions, row.holdtransactions, row.holdsale, row.pendingpo, row.openinvoices,
    row.totalinventorycase, row.totalinventoryunit, row.inventoryvalue,
  ];
}

async function inDayTransaction<T>(db: Pick<Client, "query">, scope: ReportingScope, id: string, work: () => Promise<T>) {
  await db.query("BEGIN");
  try {
    const active = await db.query(
      `SELECT 1 FROM public.stores s JOIN public.store_reporting_schemas r ON r.store_code = s.store_code
       WHERE s.store_code = $1 AND r.schema_name = $2
       AND s.active AND s.store_type = 'RETAIL' AND r.reporting_version = 1
       FOR SHARE OF s, r`,
      [scope.storeCode, scope.schemaName],
    );
    if (!active.rowCount) throw new ReportingError("Store reporting scope unavailable.", 403);
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
      `${scope.schemaName}:retail:dashboard-day:${scope.storeCode}`,
      id,
    ]);
    const result = await work();
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

export async function syncRetailDashboardDay(db: Pick<Client, "query">, scope: ReportingScope, snapshot: DashboardDaySnapshot) {
  const row = snapshot.dashboard_day;
  return inDayTransaction(db, scope, row.batch_id, async () => {
    const existing = await db.query(
      `SELECT "batch_id" FROM ${dayTable(scope.schemaName)} WHERE "batch_id" = $1::bigint FOR UPDATE`,
      [row.batch_id],
    );
    if ((existing.rowCount ?? 0) > 1) throw new ReportingError("batch_id is already duplicated in this store.", 409);
    const values = dayValues(row);
    if ((existing.rowCount ?? 0) === 1) {
      const updated = await db.query(
        `UPDATE ${dayTable(scope.schemaName)} SET
          "business_date" = $2::date, "totaltransactions" = $3::bigint, "grosssale" = $4::numeric, "netsale" = $5::numeric,
          "voiditems" = $6::bigint, "discardtransactions" = $7::bigint, "holdtransactions" = $8::bigint, "holdsale" = $9::numeric,
          "pendingpo" = $10::bigint, "openinvoices" = $11::bigint, "totalinventorycase" = $12::numeric,
          "totalinventoryunit" = $13::numeric, "inventoryvalue" = $14::numeric
         WHERE "batch_id" = $1::bigint`,
        values,
      );
      if (updated.rowCount !== 1) throw new ReportingError("Retail row update did not match one record.", 409);
      return { status: "updated" as const, request_id: snapshot.request_id, batch_id: row.batch_id };
    } else {
      await db.query(
        `INSERT INTO ${dayTable(scope.schemaName)} (
          "batch_id", "business_date", "totaltransactions", "grosssale", "netsale", "voiditems", "discardtransactions",
          "holdtransactions", "holdsale", "pendingpo", "openinvoices", "totalinventorycase", "totalinventoryunit", "inventoryvalue"
        ) VALUES (
          $1::bigint, $2::date, $3::bigint, $4::numeric, $5::numeric, $6::bigint, $7::bigint, $8::bigint, $9::numeric,
          $10::bigint, $11::bigint, $12::numeric, $13::numeric, $14::numeric
        )`,
        values,
      );
    }
    return { status: "accepted" as const, request_id: snapshot.request_id, batch_id: row.batch_id };
  });
}

export async function resolveRetailDashboardScope(db: Pick<Client, "query">, user: { id: string }, storeCode: string): Promise<DashboardDayScope> {
  const result = await db.query<{ schema_name: string; timezone: string }>(`
    SELECT r.schema_name, s.timezone
    FROM public.stores s JOIN public.store_reporting_schemas r ON r.store_code = s.store_code
    JOIN public.auth_users u ON u.id = $2
    WHERE s.store_code = $1 AND s.active AND s.store_type = 'RETAIL' AND r.reporting_version = 1 AND u.active
      AND (u.role = 'ADMIN' OR EXISTS (SELECT 1 FROM public.store_access a WHERE a.user_id = u.id AND a.store_code = s.store_code))`, [storeCode, user.id]);
  const row = result.rows[0];
  if (!row) throw new ReportingError("Store reporting is unavailable or not accessible.", 403);
  return { schemaName: row.schema_name, storeCode, timezone: row.timezone };
}

export function parseDashboardDate(params: URLSearchParams) {
  return businessDate(params.get("date"));
}

export async function readRetailDashboardDay(db: Pick<Client, "query">, scope: ReportingScope, date: string): Promise<DashboardDayTotals> {
  const result = await db.query(
    `SELECT
       COALESCE(SUM("totaltransactions"), 0)::bigint::text AS totaltransactions,
       COALESCE(SUM("grosssale"), 0)::numeric(18,2)::text AS grosssale,
       COALESCE(SUM("netsale"), 0)::numeric(18,2)::text AS netsale,
       COALESCE(SUM("voiditems"), 0)::bigint::text AS voiditems,
       COALESCE(SUM("discardtransactions"), 0)::bigint::text AS discardtransactions,
       COALESCE(SUM("holdtransactions"), 0)::bigint::text AS holdtransactions,
       COALESCE(SUM("holdsale"), 0)::numeric(18,2)::text AS holdsale,
       COALESCE(SUM("pendingpo"), 0)::bigint::text AS pendingpo,
       COALESCE(SUM("openinvoices"), 0)::bigint::text AS openinvoices,
       COALESCE(SUM("totalinventorycase"), 0)::numeric(18,0)::text AS totalinventorycase,
       COALESCE(SUM("totalinventoryunit"), 0)::numeric(18,0)::text AS totalinventoryunit,
       COALESCE(SUM("inventoryvalue"), 0)::numeric(18,2)::text AS inventoryvalue
     FROM ${dayTable(scope.schemaName)}
     WHERE "business_date" = $1::date`,
    [date],
  );
  const record = (result.rows[0] ?? {}) as Record<string, unknown>;
  return {
    totaltransactions: count(record.totaltransactions, "totaltransactions"),
    grosssale: money(record.grosssale, "grosssale"),
    netsale: money(record.netsale, "netsale"),
    voiditems: count(record.voiditems, "voiditems"),
    discardtransactions: count(record.discardtransactions, "discardtransactions"),
    holdtransactions: count(record.holdtransactions, "holdtransactions"),
    holdsale: money(record.holdsale, "holdsale"),
    pendingpo: count(record.pendingpo, "pendingpo"),
    openinvoices: count(record.openinvoices, "openinvoices"),
    totalinventorycase: quantity(record.totalinventorycase, "totalinventorycase"),
    totalinventoryunit: quantity(record.totalinventoryunit, "totalinventoryunit"),
    inventoryvalue: money(record.inventoryvalue, "inventoryvalue"),
  };
}
