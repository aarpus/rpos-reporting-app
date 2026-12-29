import { formatDecimal } from "./retail-columns.ts";
import { ReportingError, businessDate } from "./snapshot.ts";

export type RestaurantDayEndStatus = "OPEN" | "CLOSED";
export type SummaryKind = "money" | "count" | "text";
export type SummaryLine = { label: string; value: string; kind: SummaryKind };
export type DayEndSummary = { user_name: string | null; lines: SummaryLine[] };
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
export type ServiceSummaryRow = { no: number; name: string; count: number; amount: string };
export type TaxSummaryRow = { no: number; name: string; taxable: string; tax: string };
export type TenderSummaryRow = { no: number; name: string; count: number; sale: string; return: string; void: string; net: string };
export type TipsFeeRow = { no: number; name: string; count: number; amount: string };
export type CardSummaryRow = { no: number; name: string; count: number; sale: string; tip: string; total: string };
export type DeviceSummaryRow = { no: number; name: string; count: number; card_amount: string; surcharge: string; total: string };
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
export type RoundingRow = { label: string; amount: string };
export type ExternalPaymentRow = { no: number; type: string; count: number; amount: string };
export type GiftCardRow = { no: number; name: string; count: number; amount: string };
export type VoidItemRow = { no: number; reason: string; count: number; employee: string; shift: number };
export type ReturnVoidRow = { no: number; check: string; type: string; tender: string; amount: string; by: string; terminal: string };
export type DiscountRow = { no: number; check: string; name: string; reason: string; before: string; amount: string; after: string };
export type EmployeeClockRow = {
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
export type MenuItemStockRow = { no: number; name: string; sku: string; on_hand: string; status: string };
export type RestaurantDayEndReport = {
  batch_id: string;
  batch_code: string;
  status: RestaurantDayEndStatus;
  business_date: string;
  batch_start: string | null;
  batch_end: string | null;
  terminal_name: string | null;
  summary: DayEndSummary;
  department_sales: DepartmentSale[];
  service_summary: ServiceSummaryRow[];
  tax_summary: TaxSummaryRow[];
  tender_summary: TenderSummaryRow[];
  tips_fees: TipsFeeRow[];
  card_summary: CardSummaryRow[];
  device_summary: DeviceSummaryRow[];
  cash_audit: CashAuditRow[];
  rounding_adjustment: RoundingRow[];
  external_payment: ExternalPaymentRow[];
  gift_card_payment: GiftCardRow[];
  gift_card_purchase: GiftCardRow[];
  void_items: VoidItemRow[];
  return_void_trans: ReturnVoidRow[];
  discounts: DiscountRow[];
  employee_clock: EmployeeClockRow[];
  menu_item_stock: MenuItemStockRow[];
};
export type RestaurantDayEndSnapshot = { request_id: string; day_end: RestaurantDayEndReport };

const dayEndKeys = new Set([
  "batch_id",
  "batch_code",
  "status",
  "business_date",
  "batch_start",
  "batch_end",
  "terminal_name",
  "summary",
  "department_sales",
  "service_summary",
  "tax_summary",
  "tender_summary",
  "tips_fees",
  "card_summary",
  "device_summary",
  "cash_audit",
  "rounding_adjustment",
  "external_payment",
  "gift_card_payment",
  "gift_card_purchase",
  "void_items",
  "return_void_trans",
  "discounts",
  "employee_clock",
  "menu_item_stock",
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

function summary(value: unknown): DayEndSummary {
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

function service(row: Record<string, unknown>, name: string): ServiceSummaryRow {
  exactKeys(row, ["no", "name", "count", "amount"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 50),
    count: count(row.count, `${name}.count`),
    amount: money(row.amount, `${name}.amount`),
  };
}

function taxSummary(row: Record<string, unknown>, name: string): TaxSummaryRow {
  exactKeys(row, ["no", "name", "taxable", "tax"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 80),
    taxable: money(row.taxable, `${name}.taxable`),
    tax: money(row.tax, `${name}.tax`),
  };
}

function tender(row: Record<string, unknown>, name: string): TenderSummaryRow {
  exactKeys(row, ["no", "name", "count", "sale", "return", "void", "net"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 50),
    count: count(row.count, `${name}.count`),
    sale: money(row.sale, `${name}.sale`),
    return: money(row.return, `${name}.return`),
    void: money(row.void, `${name}.void`),
    net: money(row.net, `${name}.net`),
  };
}

function tips(row: Record<string, unknown>, name: string): TipsFeeRow {
  exactKeys(row, ["no", "name", "count", "amount"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 80),
    count: count(row.count, `${name}.count`),
    amount: money(row.amount, `${name}.amount`),
  };
}

function card(row: Record<string, unknown>, name: string): CardSummaryRow {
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

function device(row: Record<string, unknown>, name: string): DeviceSummaryRow {
  exactKeys(row, ["no", "name", "count", "card_amount", "surcharge", "total"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 50),
    count: count(row.count, `${name}.count`),
    card_amount: money(row.card_amount, `${name}.card_amount`),
    surcharge: money(row.surcharge, `${name}.surcharge`),
    total: money(row.total, `${name}.total`),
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

function rounding(row: Record<string, unknown>, name: string): RoundingRow {
  exactKeys(row, ["label", "amount"], name);
  return {
    label: text(row.label, `${name}.label`, 80),
    amount: money(row.amount, `${name}.amount`),
  };
}

function external(row: Record<string, unknown>, name: string): ExternalPaymentRow {
  exactKeys(row, ["no", "type", "count", "amount"], name);
  return {
    no: count(row.no, `${name}.no`),
    type: text(row.type, `${name}.type`, 50),
    count: count(row.count, `${name}.count`),
    amount: money(row.amount, `${name}.amount`),
  };
}

function giftCard(row: Record<string, unknown>, name: string): GiftCardRow {
  exactKeys(row, ["no", "name", "count", "amount"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 50),
    count: count(row.count, `${name}.count`),
    amount: money(row.amount, `${name}.amount`),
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

function returnVoid(row: Record<string, unknown>, name: string): ReturnVoidRow {
  exactKeys(row, ["no", "check", "type", "tender", "amount", "by", "terminal"], name);
  return {
    no: count(row.no, `${name}.no`),
    check: text(row.check, `${name}.check`, 50),
    type: text(row.type, `${name}.type`, 20),
    tender: text(row.tender, `${name}.tender`, 50),
    amount: money(row.amount, `${name}.amount`),
    by: text(row.by, `${name}.by`, 100),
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

function employeeClock(row: Record<string, unknown>, name: string): EmployeeClockRow {
  exactKeys(row, ["no", "employee", "trans", "role", "clock_in", "clock_out", "break_hours", "work_hours", "total_sale"], name);
  return {
    no: count(row.no, `${name}.no`),
    employee: text(row.employee, `${name}.employee`, 100),
    trans: count(row.trans, `${name}.trans`),
    role: text(row.role, `${name}.role`, 50),
    clock_in: text(row.clock_in, `${name}.clock_in`, 40),
    clock_out: blankableText(row.clock_out, `${name}.clock_out`, 40),
    break_hours: text(row.break_hours, `${name}.break_hours`, 20),
    work_hours: text(row.work_hours, `${name}.work_hours`, 20),
    total_sale: money(row.total_sale, `${name}.total_sale`),
  };
}

function menuStock(row: Record<string, unknown>, name: string): MenuItemStockRow {
  exactKeys(row, ["no", "name", "sku", "on_hand", "status"], name);
  return {
    no: count(row.no, `${name}.no`),
    name: text(row.name, `${name}.name`, 200),
    sku: text(row.sku, `${name}.sku`, 50),
    on_hand: text(row.on_hand, `${name}.on_hand`, 20),
    status: text(row.status, `${name}.status`, 40),
  };
}

export function parseRestaurantDayEnd(value: unknown): RestaurantDayEndSnapshot {
  if (Array.isArray(value))
    throw new ReportingError("This endpoint accepts one day-end object per request, not an array. Send each batch separately to /api/pos/reporting/restaurant/day-end.");
  if (!object(value) || Object.keys(value).some((key) => key !== "request_id" && key !== "day_end"))
    throw new ReportingError("Invalid day-end envelope.");
  if (!object(value.day_end) || Object.keys(value.day_end).some((key) => !dayEndKeys.has(key)))
    throw new ReportingError("Unknown day-end field.");
  const status = value.day_end.status;
  if (status !== "OPEN" && status !== "CLOSED") throw new ReportingError("Invalid status.");
  const batch_end = optionalTimestamp(value.day_end.batch_end, "batch_end");
  if (status === "CLOSED" && !batch_end) throw new ReportingError("batch_end is required when status is CLOSED.");
  const day_end: RestaurantDayEndReport = {
    batch_id: positiveBigint(value.day_end.batch_id, "batch_id"),
    batch_code: text(value.day_end.batch_code, "batch_code", 50),
    status,
    business_date: businessDate(value.day_end.business_date),
    batch_start: optionalTimestamp(value.day_end.batch_start, "batch_start"),
    batch_end,
    terminal_name: optionalText(value.day_end.terminal_name, "terminal_name", 500),
    summary: summary(value.day_end.summary),
    department_sales: rows(value.day_end.department_sales, "department_sales", department),
    service_summary: rows(value.day_end.service_summary, "service_summary", service),
    tax_summary: rows(value.day_end.tax_summary, "tax_summary", taxSummary),
    tender_summary: rows(value.day_end.tender_summary, "tender_summary", tender),
    tips_fees: rows(value.day_end.tips_fees, "tips_fees", tips),
    card_summary: rows(value.day_end.card_summary, "card_summary", card),
    device_summary: rows(value.day_end.device_summary, "device_summary", device),
    cash_audit: rows(value.day_end.cash_audit, "cash_audit", cashAudit),
    rounding_adjustment: rows(value.day_end.rounding_adjustment, "rounding_adjustment", rounding),
    external_payment: rows(value.day_end.external_payment, "external_payment", external),
    gift_card_payment: rows(value.day_end.gift_card_payment, "gift_card_payment", giftCard),
    gift_card_purchase: rows(value.day_end.gift_card_purchase, "gift_card_purchase", giftCard),
    void_items: rows(value.day_end.void_items, "void_items", voidItem),
    return_void_trans: rows(value.day_end.return_void_trans, "return_void_trans", returnVoid),
    discounts: rows(value.day_end.discounts, "discounts", discount),
    employee_clock: rows(value.day_end.employee_clock, "employee_clock", employeeClock),
    menu_item_stock: rows(value.day_end.menu_item_stock, "menu_item_stock", menuStock),
  };
  return { request_id: requestId(value), day_end };
}
