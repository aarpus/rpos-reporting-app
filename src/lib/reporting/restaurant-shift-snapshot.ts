import { formatDecimal } from "./retail-columns.ts";
import { ReportingError, businessDate } from "./snapshot.ts";

export type RestaurantShiftStatus = "Open" | "Close";
export type SummaryKind = "money" | "count" | "text";
export type SummaryLine = { label: string; value: string; kind: SummaryKind };
export type ShiftSummary = { user_name: string | null; lines: SummaryLine[] };
export type DepartmentSale = {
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
export type CashAuditRow = {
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
export type CardPaymentRow = { no: number; name: string; count: number; sale: string; tip: string; total: string };
export type ReturnVoidRow = {
  no: number;
  check: string;
  type: string;
  tender: string;
  amount: string;
  by: string;
  approved_by: string;
  terminal: string;
};
export type DiscountRow = {
  no: number;
  check: string;
  name: string;
  reason: string;
  before: string;
  amount: string;
  after: string;
};
export type VoidItemRow = { no: number; reason: string; count: number; employee: string; shift: number };
export type RestaurantShiftReport = {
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
  summary: ShiftSummary;
  department_sales: DepartmentSale[];
  cash_audit: CashAuditRow[];
  card_payments: CardPaymentRow[];
  return_void_trans: ReturnVoidRow[];
  discounts: DiscountRow[];
  void_items: VoidItemRow[];
};
export type RestaurantShiftSnapshot = { request_id: string; shift: RestaurantShiftReport };

const shiftKeys = new Set([
  "shift_id",
  "shift_code",
  "station_code",
  "station_name",
  "business_date",
  "batchid",
  "batch_code",
  "shift_start",
  "shift_end",
  "status",
  "summary",
  "department_sales",
  "cash_audit",
  "card_payments",
  "return_void_trans",
  "discounts",
  "void_items",
]);

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requestId(value: Record<string, unknown>) {
  if (typeof value.request_id !== "string" || !value.request_id.trim() || value.request_id.length > 160 || value.request_id.includes("\u0000"))
    throw new ReportingError("request_id is required (maximum 160 characters).");
  return value.request_id;
}

function integerText(value: unknown, name: string) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw new ReportingError(`Send large ${name} values as strings.`);
  if ((typeof value !== "number" && typeof value !== "string") || !/^-?\d+$/.test(String(value))) throw new ReportingError(`Invalid ${name}.`);
  const number = BigInt(String(value));
  if (number > BigInt("9223372036854775807") || number < BigInt("-9223372036854775808")) throw new ReportingError(`Invalid ${name}.`);
  return number.toString();
}

function positiveBigint(value: unknown, name: string) {
  const parsed = integerText(value, name);
  if (BigInt(parsed) <= BigInt(0)) throw new ReportingError(`${name} must be a positive id.`);
  return parsed;
}

function count(value: unknown, name: string) {
  const parsed = Number(integerText(value, name));
  if (parsed < 0 || parsed > 2147483647) throw new ReportingError(`Invalid ${name}.`);
  return parsed;
}

function text(value: unknown, name: string, maxLength: number) {
  if (typeof value !== "string" || !value.trim() || value.includes("\u0000") || [...value].length > maxLength)
    throw new ReportingError(`Invalid ${name}.`);
  return value;
}

function optionalText(value: unknown, name: string, maxLength: number) {
  if (value === undefined || value === null) return null;
  return text(value, name, maxLength);
}

function blankableText(value: unknown, name: string, maxLength: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.includes("\u0000") || [...value].length > maxLength) throw new ReportingError(`Invalid ${name}.`);
  return value;
}

function money(value: unknown, name: string) {
  if (typeof value !== "string" && typeof value !== "number") throw new ReportingError(`Invalid decimal ${name}.`);
  if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 100))
    throw new ReportingError(`Send large ${name} values as exact decimal strings.`);
  return formatDecimal(String(value), 18, 2, name);
}

function timestamp(value: unknown, name: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)))
    throw new ReportingError(`${name} must be an ISO timestamp with an offset (millisecond precision).`);
  businessDate(value.slice(0, 10));
  return new Date(value).toISOString();
}

function optionalTimestamp(value: unknown, name: string) {
  if (value === undefined || value === null) return null;
  return timestamp(value, name);
}

function rows<T>(value: unknown, name: string, parse: (row: Record<string, unknown>, name: string) => T): T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 200) throw new ReportingError(`${name} must be an array with at most 200 rows.`);
  return value.map((row, index) => {
    if (!object(row)) throw new ReportingError(`Invalid ${name} row.`);
    return parse(row, `${name}[${index}]`);
  });
}

function exactKeys(row: Record<string, unknown>, keys: string[], name: string) {
  if (Object.keys(row).some((key) => !keys.includes(key)) || keys.some((key) => !(key in row)))
    throw new ReportingError(`Invalid ${name}.`);
}

function summary(value: unknown): ShiftSummary {
  if (value === undefined) return { user_name: null, lines: [] };
  if (!object(value) || Object.keys(value).some((key) => key !== "user_name" && key !== "lines"))
    throw new ReportingError("Invalid summary.");
  const lines = value.lines === undefined ? [] : value.lines;
  if (!Array.isArray(lines) || lines.length > 100) throw new ReportingError("summary.lines must be an array with at most 100 lines.");
  return {
    user_name: optionalText(value.user_name, "summary.user_name", 100),
    lines: lines.map((line, index) => {
      if (!object(line) || Object.keys(line).some((key) => key !== "label" && key !== "value" && key !== "kind"))
        throw new ReportingError(`Invalid summary.lines[${index}].`);
      const kind = line.kind;
      if (kind !== "money" && kind !== "count" && kind !== "text") throw new ReportingError(`Invalid summary.lines[${index}].kind.`);
      const label = text(line.label, `summary.lines[${index}].label`, 80);
      const raw = line.value;
      const parsed = kind === "money"
        ? money(raw, `summary.lines[${index}].value`)
        : kind === "count"
          ? String(count(raw, `summary.lines[${index}].value`))
          : text(raw, `summary.lines[${index}].value`, 40);
      return { label, value: parsed, kind };
    }),
  };
}

function department(row: Record<string, unknown>, name: string): DepartmentSale {
  exactKeys(row, ["no", "name", "trans", "qty", "amount", "discount", "discount_pct", "subtotal", "tax", "total", "sales_pct"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 200),
    trans: count(row.trans, `${name}.trans`),
    qty: money(row.qty, `${name}.qty`),
    amount: money(row.amount, `${name}.amount`),
    discount: money(row.discount, `${name}.discount`),
    discount_pct: money(row.discount_pct, `${name}.discount_pct`),
    subtotal: money(row.subtotal, `${name}.subtotal`),
    tax: money(row.tax, `${name}.tax`),
    total: money(row.total, `${name}.total`),
    sales_pct: money(row.sales_pct, `${name}.sales_pct`),
  };
}

function cashAudit(row: Record<string, unknown>, name: string): CashAuditRow {
  const keys = ["no", "shift", "employee", "open", "sales", "tip", "close", "total", "cash_gratuity", "non_cash_tip", "cash_tip", "non_cash_tip_withheld", "gratuity_withheld", "owed_to_rest", "received"];
  exactKeys(row, keys, name);
  return {
    no: count(row.no, `${name}.no`),
    shift: count(row.shift, `${name}.shift`),
    employee: text(row.employee, `${name}.employee`, 100),
    open: money(row.open, `${name}.open`),
    sales: money(row.sales, `${name}.sales`),
    tip: money(row.tip, `${name}.tip`),
    close: money(row.close, `${name}.close`),
    total: money(row.total, `${name}.total`),
    cash_gratuity: money(row.cash_gratuity, `${name}.cash_gratuity`),
    non_cash_tip: money(row.non_cash_tip, `${name}.non_cash_tip`),
    cash_tip: money(row.cash_tip, `${name}.cash_tip`),
    non_cash_tip_withheld: money(row.non_cash_tip_withheld, `${name}.non_cash_tip_withheld`),
    gratuity_withheld: money(row.gratuity_withheld, `${name}.gratuity_withheld`),
    owed_to_rest: money(row.owed_to_rest, `${name}.owed_to_rest`),
    received: money(row.received, `${name}.received`),
  };
}

function cardPayment(row: Record<string, unknown>, name: string): CardPaymentRow {
  exactKeys(row, ["no", "name", "count", "sale", "tip", "total"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 50),
    count: count(row.count, `${name}.count`),
    sale: money(row.sale, `${name}.sale`),
    tip: money(row.tip, `${name}.tip`),
    total: money(row.total, `${name}.total`),
  };
}

function returnVoid(row: Record<string, unknown>, name: string): ReturnVoidRow {
  exactKeys(row, ["no", "check", "type", "tender", "amount", "by", "approved_by", "terminal"], name);
  return {
    no: count(row.no, `${name}.no`),
    check: text(row.check, `${name}.check`, 50),
    type: text(row.type, `${name}.type`, 20),
    tender: text(row.tender, `${name}.tender`, 50),
    amount: money(row.amount, `${name}.amount`),
    by: text(row.by, `${name}.by`, 100),
    approved_by: blankableText(row.approved_by, `${name}.approved_by`, 100),
    terminal: text(row.terminal, `${name}.terminal`, 50),
  };
}

function discount(row: Record<string, unknown>, name: string): DiscountRow {
  exactKeys(row, ["no", "check", "name", "reason", "before", "amount", "after"], name);
  return {
    no: count(row.no, `${name}.no`),
    check: text(row.check, `${name}.check`, 50),
    name: text(row.name, `${name}.name`, 100),
    reason: text(row.reason, `${name}.reason`, 100),
    before: money(row.before, `${name}.before`),
    amount: money(row.amount, `${name}.amount`),
    after: money(row.after, `${name}.after`),
  };
}

function voidItem(row: Record<string, unknown>, name: string): VoidItemRow {
  exactKeys(row, ["no", "reason", "count", "employee", "shift"], name);
  return {
    no: count(row.no, `${name}.no`),
    reason: text(row.reason, `${name}.reason`, 200),
    count: count(row.count, `${name}.count`),
    employee: text(row.employee, `${name}.employee`, 100),
    shift: count(row.shift, `${name}.shift`),
  };
}

export function parseRestaurantShift(value: unknown): RestaurantShiftSnapshot {
  if (Array.isArray(value))
    throw new ReportingError("This endpoint accepts one shift object per request, not an array. Send each shift separately to /api/pos/reporting/restaurant/shift.");
  if (!object(value) || Object.keys(value).some((key) => key !== "request_id" && key !== "shift"))
    throw new ReportingError("Invalid shift envelope.");
  if (!object(value.shift) || Object.keys(value.shift).some((key) => !shiftKeys.has(key)))
    throw new ReportingError("Unknown shift field.");
  const status = value.shift.status;
  if (status !== "Open" && status !== "Close") throw new ReportingError("Invalid status.");
  const shift_end = optionalTimestamp(value.shift.shift_end, "shift_end");
  if (status === "Close" && !shift_end) throw new ReportingError("shift_end is required when status is Close.");
  const batchid = value.shift.batchid === undefined || value.shift.batchid === null ? null : positiveBigint(value.shift.batchid, "batchid");
  const shift: RestaurantShiftReport = {
    shift_id: positiveBigint(value.shift.shift_id, "shift_id"),
    shift_code: optionalText(value.shift.shift_code, "shift_code", 100),
    station_code: optionalText(value.shift.station_code, "station_code", 50),
    station_name: optionalText(value.shift.station_name, "station_name", 100),
    business_date: businessDate(value.shift.business_date),
    batchid,
    batch_code: text(value.shift.batch_code, "batch_code", 100),
    shift_start: optionalTimestamp(value.shift.shift_start, "shift_start"),
    shift_end,
    status,
    summary: summary(value.shift.summary),
    department_sales: rows(value.shift.department_sales, "department_sales", department),
    cash_audit: rows(value.shift.cash_audit, "cash_audit", cashAudit),
    card_payments: rows(value.shift.card_payments, "card_payments", cardPayment),
    return_void_trans: rows(value.shift.return_void_trans, "return_void_trans", returnVoid),
    discounts: rows(value.shift.discounts, "discounts", discount),
    void_items: rows(value.shift.void_items, "void_items", voidItem),
  };
  return { request_id: requestId(value), shift };
}
