import type { Client } from "pg";
import { storedRestaurantEmployeeClock } from "./restaurant-employee-clock-sync.ts";
import type { RestaurantEmployeeClock } from "./restaurant-employee-clock-snapshot.ts";
import { resolveRestaurantReportingScope, type RestaurantReportScope } from "./restaurant-shift-read.ts";
import { ReportingError, businessDate, schemaIdentifier } from "./snapshot.ts";

export type RestaurantEmployeeClockRow = RestaurantEmployeeClock & { id: string };

function reportTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_employee_clock`;
}

const columns = `"id"::text AS id, "clock_id"::text AS clock_id, "business_date"::text AS business_date, "employee_name", "status",
  "clock_in", "clock_out", "total_break", "total_work", "total_tip"::text AS total_tip, "breaks"`;

function clockRow(record: Record<string, unknown>): RestaurantEmployeeClockRow {
  return { id: String(record.id), ...storedRestaurantEmployeeClock(record) };
}

export function parseRestaurantEmployeeClockFilters(params: URLSearchParams) {
  const from = businessDate(params.get("from"));
  const to = businessDate(params.get("to"));
  if (from > to) throw new ReportingError("from must not be after to.");
  return { from, to };
}

export async function readRestaurantEmployeeClockList(
  db: Pick<Client, "query">,
  scope: RestaurantReportScope,
  filters: { from: string; to: string },
): Promise<RestaurantEmployeeClockRow[]> {
  const result = await db.query(
    `SELECT ${columns} FROM ${reportTable(scope.schemaName)}
     WHERE "business_date" >= $1::date AND "business_date" <= $2::date
     ORDER BY "business_date" DESC, "clock_in" DESC, "id" DESC`,
    [filters.from, filters.to],
  );
  return result.rows.map((row) => clockRow(row as Record<string, unknown>));
}

export { resolveRestaurantReportingScope };
