import type { Client } from "pg";
import type { EmployeeClockBreak, RestaurantEmployeeClock, RestaurantEmployeeClockSnapshot } from "./restaurant-employee-clock-snapshot.ts";
import { ReportingError, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";

export type RestaurantEmployeeClockSyncResult = {
  status: "accepted" | "duplicate";
  request_id: string;
  clock_id: string;
};

function clockTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_employee_clock`;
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

function jsonValue(value: unknown, name: string) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new ReportingError(`Invalid stored ${name}.`, 503);
  }
}

function money(value: unknown) {
  const number = typeof value === "string" ? value : String(value ?? "");
  if (!/^-?\d+\.\d{2}$/.test(number)) throw new ReportingError("Invalid stored total_tip.", 503);
  return number;
}

export function storedRestaurantEmployeeClock(record: Record<string, unknown>): RestaurantEmployeeClock {
  const status = record.status;
  if (status !== "CLOCK_IN" && status !== "CLOCKED_OUT") throw new ReportingError("Invalid stored status.", 503);
  const business_date = String(record.business_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(business_date)) throw new ReportingError("Invalid stored business_date.", 503);
  const breaks = jsonValue(record.breaks, "breaks");
  if (!Array.isArray(breaks)) throw new ReportingError("Invalid stored breaks.", 503);
  return {
    clock_id: String(record.clock_id),
    business_date,
    employee_name: String(record.employee_name),
    status,
    clock_in: String(record.clock_in),
    clock_out: record.clock_out === null || record.clock_out === undefined ? null : String(record.clock_out),
    total_break: String(record.total_break),
    total_work: String(record.total_work),
    total_tip: money(record.total_tip),
    breaks: breaks as EmployeeClockBreak[],
  };
}

function sameClock(left: RestaurantEmployeeClock, right: RestaurantEmployeeClock) {
  return left.clock_id === right.clock_id
    && left.business_date === right.business_date
    && left.employee_name === right.employee_name
    && left.status === right.status
    && left.clock_in === right.clock_in
    && left.clock_out === right.clock_out
    && left.total_break === right.total_break
    && left.total_work === right.total_work
    && left.total_tip === right.total_tip
    && sameJson(left.breaks, right.breaks);
}

const columns = `"clock_id"::text, "business_date"::text, "employee_name", "status", "clock_in", "clock_out", "total_break", "total_work", "total_tip"::text, "breaks"`;

export async function syncRestaurantEmployeeClock(
  db: Pick<Client, "query">,
  scope: ReportingScope,
  snapshot: RestaurantEmployeeClockSnapshot,
): Promise<RestaurantEmployeeClockSyncResult> {
  const clockId = snapshot.employee_clock.clock_id;
  await db.query("BEGIN");
  try {
    await assertRestaurantScope(db, scope);
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
      `${scope.schemaName}:restaurant:employee-clock:${scope.storeCode}`,
      clockId,
    ]);
    const existingResult = await db.query(
      `SELECT ${columns} FROM ${clockTable(scope.schemaName)} WHERE "clock_id" = $1::bigint FOR UPDATE`,
      [clockId],
    );
    if ((existingResult.rowCount ?? 0) > 1) throw new ReportingError("clock_id is already duplicated in this store.", 409);
    const existing = existingResult.rowCount ? storedRestaurantEmployeeClock(existingResult.rows[0] as Record<string, unknown>) : null;
    if (existing && sameClock(existing, snapshot.employee_clock)) {
      await db.query("COMMIT");
      return { status: "duplicate", request_id: snapshot.request_id, clock_id: clockId };
    }
    const row = snapshot.employee_clock;
    const values = [row.clock_id, row.business_date, row.employee_name, row.status, row.clock_in, row.clock_out, row.total_break, row.total_work, row.total_tip, JSON.stringify(row.breaks)];
    if (existing) {
      const result = await db.query(
        `UPDATE ${clockTable(scope.schemaName)} SET
          "business_date" = $2::date, "employee_name" = $3, "status" = $4, "clock_in" = $5, "clock_out" = $6,
          "total_break" = $7, "total_work" = $8, "total_tip" = $9::numeric, "breaks" = $10::jsonb
         WHERE "clock_id" = $1::bigint`,
        values,
      );
      if (result.rowCount !== 1) throw new ReportingError("Restaurant employee clock update did not match one record.", 409);
    } else {
      await db.query(
        `INSERT INTO ${clockTable(scope.schemaName)} (
          "clock_id", "business_date", "employee_name", "status", "clock_in", "clock_out", "total_break", "total_work", "total_tip", "breaks"
        ) VALUES ($1::bigint, $2::date, $3, $4, $5, $6, $7, $8, $9::numeric, $10::jsonb)`,
        values,
      );
    }
    await db.query("COMMIT");
    return { status: "accepted", request_id: snapshot.request_id, clock_id: clockId };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
