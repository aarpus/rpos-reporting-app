import { formatDecimal } from "./retail-columns.ts";
import { ReportingError, businessDate } from "./snapshot.ts";

export type EmployeeClockStatus = "CLOCK_IN" | "CLOCKED_OUT";
export type EmployeeClockBreak = { start: string; end: string; duration: string };
export type RestaurantEmployeeClock = {
  clock_id: string;
  business_date: string;
  employee_name: string;
  status: EmployeeClockStatus;
  clock_in: string;
  clock_out: string | null;
  total_break: string;
  total_work: string;
  total_tip: string;
  breaks: EmployeeClockBreak[];
};
export type RestaurantEmployeeClockSnapshot = { request_id: string; employee_clock: RestaurantEmployeeClock };

const clockKeys = new Set([
  "clock_id",
  "business_date",
  "employee_name",
  "status",
  "clock_in",
  "clock_out",
  "total_break",
  "total_work",
  "total_tip",
  "breaks",
]);

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requestId(value: Record<string, unknown>) {
  if (typeof value.request_id !== "string" || !value.request_id.trim() || value.request_id.length > 160 || value.request_id.includes("\u0000"))
    throw new ReportingError("request_id is required (maximum 160 characters).");
  return value.request_id;
}

function positiveBigint(value: unknown, name: string) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw new ReportingError(`Send large ${name} values as strings.`);
  if ((typeof value !== "number" && typeof value !== "string") || !/^\d+$/.test(String(value))) throw new ReportingError(`Invalid ${name}.`);
  const number = BigInt(String(value));
  if (number <= BigInt(0) || number > BigInt("9223372036854775807")) throw new ReportingError(`${name} must be a positive id.`);
  return number.toString();
}

function text(value: unknown, name: string, maxLength: number) {
  if (typeof value !== "string" || !value.trim() || value.includes("\u0000") || [...value].length > maxLength)
    throw new ReportingError(`Invalid ${name}.`);
  return value;
}

function clockTime(value: unknown, name: string) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new ReportingError(`${name} must be HH:MM.`);
  return value;
}

function duration(value: unknown, name: string) {
  if (typeof value !== "string" || !/^\d{2,4}:[0-5]\d$/.test(value)) throw new ReportingError(`${name} must be HH:MM.`);
  return value;
}

function money(value: unknown, name: string) {
  if (typeof value !== "string" && typeof value !== "number") throw new ReportingError(`Invalid decimal ${name}.`);
  if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 100))
    throw new ReportingError(`Send large ${name} values as exact decimal strings.`);
  return formatDecimal(String(value), 18, 2, name);
}

function breaks(value: unknown): EmployeeClockBreak[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) throw new ReportingError("breaks must be an array with at most 20 rows.");
  return value.map((row, index) => {
    const name = `breaks[${index}]`;
    if (!object(row) || Object.keys(row).some((key) => key !== "start" && key !== "end" && key !== "duration") || !("start" in row) || !("end" in row) || !("duration" in row))
      throw new ReportingError(`Invalid ${name}.`);
    return { start: clockTime(row.start, `${name}.start`), end: clockTime(row.end, `${name}.end`), duration: duration(row.duration, `${name}.duration`) };
  });
}

export function parseRestaurantEmployeeClock(value: unknown): RestaurantEmployeeClockSnapshot {
  if (Array.isArray(value))
    throw new ReportingError("This endpoint accepts one employee clock object per request, not an array. Send each session separately to /api/pos/reporting/restaurant/employee-clock.");
  if (!object(value) || Object.keys(value).some((key) => key !== "request_id" && key !== "employee_clock"))
    throw new ReportingError("Invalid employee clock envelope.");
  if (!object(value.employee_clock) || Object.keys(value.employee_clock).some((key) => !clockKeys.has(key)))
    throw new ReportingError("Unknown employee clock field.");
  const status = value.employee_clock.status;
  if (status !== "CLOCK_IN" && status !== "CLOCKED_OUT") throw new ReportingError("Invalid status.");
  const clock_out = value.employee_clock.clock_out;
  if (status === "CLOCK_IN" && clock_out !== undefined && clock_out !== null) throw new ReportingError("clock_out must be omitted while status is CLOCK_IN.");
  if (status === "CLOCKED_OUT" && (clock_out === undefined || clock_out === null)) throw new ReportingError("clock_out is required when status is CLOCKED_OUT.");
  return {
    request_id: requestId(value),
    employee_clock: {
      clock_id: positiveBigint(value.employee_clock.clock_id, "clock_id"),
      business_date: businessDate(value.employee_clock.business_date),
      employee_name: text(value.employee_clock.employee_name, "employee_name", 100),
      status,
      clock_in: clockTime(value.employee_clock.clock_in, "clock_in"),
      clock_out: status === "CLOCKED_OUT" ? clockTime(clock_out, "clock_out") : null,
      total_break: duration(value.employee_clock.total_break, "total_break"),
      total_work: duration(value.employee_clock.total_work, "total_work"),
      total_tip: money(value.employee_clock.total_tip, "total_tip"),
      breaks: breaks(value.employee_clock.breaks),
    },
  };
}
