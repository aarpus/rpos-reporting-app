import type { Client } from "pg";
import { storedRestaurantTransactionDetail } from "./restaurant-transaction-detail-sync.ts";
import { ReportingError, businessDate, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";
import type { TransactionDetail, TransactionReport, TransactionRow } from "./transaction-types.ts";

export type TransactionFilters = {
  from?: string; to?: string; id?: string; limit: number; offset: number;
  checkNo: string; transactionNo: string; creditCard: string; menuItem: string;
  sku: string; paidBy: string; department: string; transType: string;
};

function reportId(value: string) {
  if (!/^\d+$/.test(value)) throw new ReportingError("Invalid id.");
  const number = BigInt(value);
  if (number <= BigInt(0) || number > BigInt("9223372036854775807")) throw new ReportingError("Invalid id.");
  return value;
}

export function parseTransactionFilters(params: URLSearchParams): TransactionFilters {
  const text = (key: string, max = 500) => {
    const value = (params.get(key) ?? "").trim();
    if (value.length > max) throw new ReportingError(`Invalid ${key}.`);
    return value;
  };
  const idValue = text("id", 20);
  if (params.has("id") && !idValue) throw new ReportingError("Invalid id.");
  const id = idValue ? reportId(idValue) : undefined;
  const from = id ? undefined : businessDate(params.get("from"));
  const to = id ? undefined : businessDate(params.get("to"));
  if (from && to && from > to) throw new ReportingError("from must not be after to.");
  const limit = params.get("limit") ?? "20";
  const offset = params.get("offset") ?? "0";
  if (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 200 || !/^\d+$/.test(offset) || !Number.isSafeInteger(Number(offset))) {
    throw new ReportingError("Invalid pagination.");
  }
  return {
    from, to, id, limit: Number(limit), offset: Number(offset),
    checkNo: text("check_no"), transactionNo: text("transaction_no"), creditCard: text("credit_card", 150),
    menuItem: text("menu_item"), sku: text("sku", 100), paidBy: text("paid_by", 100),
    department: text("department", 50), transType: text("trans_type", 50),
  };
}

function rowFrom(record: Record<string, unknown>): TransactionRow {
  return {
    id: String(record.id),
    transactionNo: String(record.transaction_no),
    checkNo: String(record.check_no),
    createdAt: record.transacted_at instanceof Date ? record.transacted_at.toISOString() : new Date(String(record.transacted_at)).toISOString(),
    subtotal: String(record.subtotal),
    tax: String(record.tax),
    discount: String(record.discount),
    gratuity: String(record.gratuity),
    fees: String(record.fees),
    tips: String(record.tips),
    total: String(record.total),
    paidBy: String(record.paid_by),
    terminal: String(record.terminal_name),
    cashier: String(record.cashier_name),
    transType: String(record.trans_type),
  };
}

export async function readTransactionReport(
  db: Pick<Client, "query">, scope: ReportingScope & { timezone: string }, filters: TransactionFilters,
): Promise<TransactionReport> {
  const table = `${schemaIdentifier(scope.schemaName)}.tbl_rpt_transaction_detail`;
  const values: unknown[] = [];
  const bind = (value: unknown) => { values.push(value); return `$${values.length}`; };
  const contains = (column: string, value: string) => `strpos(lower(COALESCE(${column}, '')), lower(${bind(value)})) > 0`;
  const conditions: string[] = [];
  if (filters.id) {
    conditions.push(`"id" = ${bind(filters.id)}::bigint`);
  } else {
    conditions.push(`"business_date" >= ${bind(filters.from)}::date AND "business_date" <= ${bind(filters.to)}::date`);
    if (filters.checkNo) conditions.push(contains(`"check_no"`, filters.checkNo));
    if (filters.transactionNo) conditions.push(contains(`"transaction_id"::text`, filters.transactionNo));
    if (filters.creditCard) conditions.push(contains(`"credit_card"`, filters.creditCard));
    if (filters.paidBy) conditions.push(`"paid_by" = ${bind(filters.paidBy)}`);
    if (filters.department) conditions.push(`"department_code" = ${bind(filters.department)}`);
    if (filters.transType) conditions.push(`"trans_type" = ${bind(filters.transType)}`);
    if (filters.menuItem) conditions.push(`EXISTS (SELECT 1 FROM jsonb_array_elements("items") item WHERE ${contains(`item->>'name'`, filters.menuItem)})`);
    if (filters.sku) conditions.push(`EXISTS (SELECT 1 FROM jsonb_array_elements("items") item WHERE ${contains(`item->>'sku'`, filters.sku)})`);
  }
  const where = conditions.join(" AND ");
  const listColumns = `"id"::text AS id, "transaction_id"::text AS transaction_no, "check_no", "transacted_at",
    "subtotal"::text, "tax"::text, "discount"::text, "gratuity"::text, "fees"::text, "tips"::text, "total"::text,
    "paid_by", "terminal_name", "cashier_name", "trans_type"`;
  const summary = (await db.query(
    `SELECT count(*)::int AS count,
      COALESCE(sum("total") FILTER (WHERE "trans_type" = 'PAID'), 0)::numeric(18,2)::text AS sales,
      abs(COALESCE(sum("total") FILTER (WHERE "trans_type" = 'RETURN'), 0))::numeric(18,2)::text AS refunds,
      COALESCE(avg("total") FILTER (WHERE "trans_type" = 'PAID'), 0)::numeric(18,2)::text AS average,
      COALESCE(sum("tips"), 0)::numeric(18,2)::text AS tips,
      COALESCE(sum("gratuity"), 0)::numeric(18,2)::text AS gratuity,
      COALESCE(sum("fees"), 0)::numeric(18,2)::text AS fees
     FROM ${table} WHERE ${where}`,
    values,
  )).rows[0] as Record<string, string | number>;
  const rows = (await db.query(
    `SELECT ${listColumns} FROM ${table} WHERE ${where}
     ORDER BY "transacted_at" DESC, "id" DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, filters.id ? 1 : filters.limit, filters.id ? 0 : filters.offset],
  )).rows.map((row) => rowFrom(row as Record<string, unknown>));
  const tenders = (await db.query(
    `SELECT DISTINCT "paid_by" AS value FROM ${table} WHERE NULLIF("paid_by", '') IS NOT NULL ORDER BY value`,
  )).rows.map((row) => (row as { value: string }).value);
  const departments = (await db.query(
    `SELECT "department_code" AS id, COALESCE(max(NULLIF("department_name", '')), "department_code") AS label
     FROM ${table} WHERE NULLIF("department_code", '') IS NOT NULL GROUP BY "department_code" ORDER BY label`,
  )).rows as { id: string; label: string }[];
  const statuses = (await db.query(
    `SELECT DISTINCT "trans_type" AS value FROM ${table} WHERE NULLIF("trans_type", '') IS NOT NULL ORDER BY value`,
  )).rows.map((row) => (row as { value: string }).value);
  let detail: TransactionDetail | null = null;
  if (filters.id) {
    if (!rows.length) throw new ReportingError("Transaction not found.", 404);
    const stored = (await db.query(
      `SELECT "items", "payments" FROM ${table} WHERE "id" = $1::bigint`,
      [filters.id],
    )).rows[0] as Record<string, unknown>;
    const parsed = storedRestaurantTransactionDetail({ ...stored, transaction_id: rows[0].transactionNo, business_date: "2026-01-01", transacted_at: rows[0].createdAt, check_no: rows[0].checkNo, subtotal: rows[0].subtotal, tax: rows[0].tax, discount: rows[0].discount, gratuity: rows[0].gratuity, fees: rows[0].fees, tips: rows[0].tips, total: rows[0].total, paid_by: rows[0].paidBy, terminal_name: rows[0].terminal, cashier_name: rows[0].cashier, trans_type: rows[0].transType, credit_card: "", department_code: "", department_name: "" });
    detail = { ...rows[0], items: parsed.items, payments: parsed.payments };
  }
  const { count, sales, refunds, average, tips, gratuity, fees } = summary;
  return {
    storeCode: scope.storeCode,
    timezone: scope.timezone,
    rows,
    count: Number(count),
    totals: { sales: String(sales), refunds: String(refunds), average: String(average), tips: String(tips), gratuity: String(gratuity), fees: String(fees) },
    options: { tenders, departments, statuses },
    detail,
  };
}
