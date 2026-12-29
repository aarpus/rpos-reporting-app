import { formatDecimal } from "./retail-columns.ts";
import { ReportingError, businessDate } from "./snapshot.ts";

export type TransactionDetailItem = { id: string; name: string; sku: string; qty: string; amount: string };
export type TransactionDetailPayment = { id: string; method: string; amount: string };
export type RestaurantTransactionDetail = {
  transaction_id: string;
  business_date: string;
  transacted_at: string;
  check_no: string;
  subtotal: string;
  tax: string;
  discount: string;
  gratuity: string;
  fees: string;
  tips: string;
  total: string;
  paid_by: string;
  terminal_name: string;
  cashier_name: string;
  trans_type: string;
  credit_card: string;
  department_code: string;
  department_name: string;
  items: TransactionDetailItem[];
  payments: TransactionDetailPayment[];
};
export type RestaurantTransactionDetailSnapshot = { request_id: string; transaction_detail: RestaurantTransactionDetail };

const detailKeys = new Set([
  "transaction_id",
  "business_date",
  "transacted_at",
  "check_no",
  "subtotal",
  "tax",
  "discount",
  "gratuity",
  "fees",
  "tips",
  "total",
  "paid_by",
  "terminal_name",
  "cashier_name",
  "trans_type",
  "credit_card",
  "department_code",
  "department_name",
  "items",
  "payments",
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

function optionalText(value: unknown, name: string, maxLength: number) {
  if (value === undefined || value === null || value === "") return "";
  return text(value, name, maxLength);
}

function money(value: unknown, name: string) {
  if (typeof value !== "string" && typeof value !== "number") throw new ReportingError(`Invalid decimal ${name}.`);
  if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 100))
    throw new ReportingError(`Send large ${name} values as exact decimal strings.`);
  return formatDecimal(String(value), 18, 2, name);
}

function quantity(value: unknown, name: string) {
  if (typeof value !== "string" && typeof value !== "number") throw new ReportingError(`Invalid decimal ${name}.`);
  const parsed = formatDecimal(String(value), 12, 3, name);
  if (parsed.startsWith("-") || parsed === "0.000") throw new ReportingError(`${name} must be greater than zero.`);
  return parsed;
}

function timestamp(value: unknown, name: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)))
    throw new ReportingError(`${name} must be an ISO timestamp with an offset (millisecond precision).`);
  businessDate(value.slice(0, 10));
  return new Date(value).toISOString();
}

function exactKeys(row: Record<string, unknown>, keys: string[], name: string) {
  if (Object.keys(row).some((key) => !keys.includes(key)) || keys.some((key) => !(key in row)))
    throw new ReportingError(`Invalid ${name}.`);
}

function items(value: unknown): TransactionDetailItem[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw new ReportingError("items must be an array with at most 100 rows.");
  return value.map((row, index) => {
    const name = `items[${index}]`;
    if (!object(row)) throw new ReportingError(`Invalid ${name}.`);
    exactKeys(row, ["id", "name", "sku", "qty", "amount"], name);
    return {
      id: text(row.id, `${name}.id`, 50),
      name: text(row.name, `${name}.name`, 200),
      sku: text(row.sku, `${name}.sku`, 100),
      qty: quantity(row.qty, `${name}.qty`),
      amount: money(row.amount, `${name}.amount`),
    };
  });
}

function payments(value: unknown): TransactionDetailPayment[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) throw new ReportingError("payments must be an array with at most 20 rows.");
  return value.map((row, index) => {
    const name = `payments[${index}]`;
    if (!object(row)) throw new ReportingError(`Invalid ${name}.`);
    exactKeys(row, ["id", "method", "amount"], name);
    return {
      id: text(row.id, `${name}.id`, 50),
      method: text(row.method, `${name}.method`, 100),
      amount: money(row.amount, `${name}.amount`),
    };
  });
}

export function parseRestaurantTransactionDetail(value: unknown): RestaurantTransactionDetailSnapshot {
  if (Array.isArray(value))
    throw new ReportingError("This endpoint accepts one transaction detail object per request, not an array. Send each transaction separately to /api/pos/reporting/restaurant/transaction-detail.");
  if (!object(value) || Object.keys(value).some((key) => key !== "request_id" && key !== "transaction_detail"))
    throw new ReportingError("Invalid transaction detail envelope.");
  if (!object(value.transaction_detail) || Object.keys(value.transaction_detail).some((key) => !detailKeys.has(key)))
    throw new ReportingError("Unknown transaction detail field.");
  const row = value.transaction_detail;
  return {
    request_id: requestId(value),
    transaction_detail: {
      transaction_id: positiveBigint(row.transaction_id, "transaction_id"),
      business_date: businessDate(row.business_date),
      transacted_at: timestamp(row.transacted_at, "transacted_at"),
      check_no: text(row.check_no, "check_no", 50),
      subtotal: money(row.subtotal, "subtotal"),
      tax: money(row.tax, "tax"),
      discount: money(row.discount, "discount"),
      gratuity: money(row.gratuity, "gratuity"),
      fees: money(row.fees, "fees"),
      tips: money(row.tips, "tips"),
      total: money(row.total, "total"),
      paid_by: text(row.paid_by, "paid_by", 100),
      terminal_name: text(row.terminal_name, "terminal_name", 100),
      cashier_name: text(row.cashier_name, "cashier_name", 100),
      trans_type: text(row.trans_type, "trans_type", 50),
      credit_card: optionalText(row.credit_card, "credit_card", 150),
      department_code: optionalText(row.department_code, "department_code", 50),
      department_name: optionalText(row.department_name, "department_name", 100),
      items: items(row.items),
      payments: payments(row.payments),
    },
  };
}
