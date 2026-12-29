import type { Client } from "pg";
import type {
  RestaurantTransactionDetail,
  RestaurantTransactionDetailSnapshot,
  TransactionDetailItem,
  TransactionDetailPayment,
} from "./restaurant-transaction-detail-snapshot.ts";
import { ReportingError, schemaIdentifier } from "./snapshot.ts";
import type { ReportingScope } from "./sync.ts";

export type RestaurantTransactionDetailSyncResult = {
  status: "accepted" | "duplicate";
  request_id: string;
  transaction_id: string;
};

function detailTable(schemaName: string) {
  return `${schemaIdentifier(schemaName)}.tbl_rpt_transaction_detail`;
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

function money(value: unknown, name: string) {
  const number = typeof value === "string" ? value : String(value ?? "");
  if (!/^-?\d+\.\d{2}$/.test(number)) throw new ReportingError(`Invalid stored ${name}.`, 503);
  return number;
}

function iso(value: unknown) {
  const date = value instanceof Date ? value : new Date(String(value ?? ""));
  if (!Number.isFinite(date.getTime())) throw new ReportingError("Invalid stored transacted_at.", 503);
  return date.toISOString();
}

export function storedRestaurantTransactionDetail(record: Record<string, unknown>): RestaurantTransactionDetail {
  const business_date = String(record.business_date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(business_date)) throw new ReportingError("Invalid stored business_date.", 503);
  const items = jsonValue(record.items, "items");
  const payments = jsonValue(record.payments, "payments");
  if (!Array.isArray(items) || !Array.isArray(payments)) throw new ReportingError("Invalid stored transaction lines.", 503);
  return {
    transaction_id: String(record.transaction_id),
    business_date,
    transacted_at: iso(record.transacted_at),
    check_no: String(record.check_no),
    subtotal: money(record.subtotal, "subtotal"),
    tax: money(record.tax, "tax"),
    discount: money(record.discount, "discount"),
    gratuity: money(record.gratuity, "gratuity"),
    fees: money(record.fees, "fees"),
    tips: money(record.tips, "tips"),
    total: money(record.total, "total"),
    paid_by: String(record.paid_by),
    terminal_name: String(record.terminal_name),
    cashier_name: String(record.cashier_name),
    trans_type: String(record.trans_type),
    credit_card: String(record.credit_card ?? ""),
    department_code: String(record.department_code ?? ""),
    department_name: String(record.department_name ?? ""),
    items: items as TransactionDetailItem[],
    payments: payments as TransactionDetailPayment[],
  };
}

function sameDetail(left: RestaurantTransactionDetail, right: RestaurantTransactionDetail) {
  return left.transaction_id === right.transaction_id
    && left.business_date === right.business_date
    && left.transacted_at === right.transacted_at
    && left.check_no === right.check_no
    && left.subtotal === right.subtotal
    && left.tax === right.tax
    && left.discount === right.discount
    && left.gratuity === right.gratuity
    && left.fees === right.fees
    && left.tips === right.tips
    && left.total === right.total
    && left.paid_by === right.paid_by
    && left.terminal_name === right.terminal_name
    && left.cashier_name === right.cashier_name
    && left.trans_type === right.trans_type
    && left.credit_card === right.credit_card
    && left.department_code === right.department_code
    && left.department_name === right.department_name
    && sameJson(left.items, right.items)
    && sameJson(left.payments, right.payments);
}

const columns = `"transaction_id"::text, "business_date"::text, "transacted_at", "check_no",
  "subtotal"::text, "tax"::text, "discount"::text, "gratuity"::text, "fees"::text, "tips"::text, "total"::text,
  "paid_by", "terminal_name", "cashier_name", "trans_type", "credit_card", "department_code", "department_name", "items", "payments"`;

export async function syncRestaurantTransactionDetail(
  db: Pick<Client, "query">,
  scope: ReportingScope,
  snapshot: RestaurantTransactionDetailSnapshot,
): Promise<RestaurantTransactionDetailSyncResult> {
  const transactionId = snapshot.transaction_detail.transaction_id;
  await db.query("BEGIN");
  try {
    await assertRestaurantScope(db, scope);
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [
      `${scope.schemaName}:restaurant:transaction-detail:${scope.storeCode}`,
      transactionId,
    ]);
    const existingResult = await db.query(
      `SELECT ${columns} FROM ${detailTable(scope.schemaName)} WHERE "transaction_id" = $1::bigint FOR UPDATE`,
      [transactionId],
    );
    if ((existingResult.rowCount ?? 0) > 1) throw new ReportingError("transaction_id is already duplicated in this store.", 409);
    const existing = existingResult.rowCount ? storedRestaurantTransactionDetail(existingResult.rows[0] as Record<string, unknown>) : null;
    if (existing && sameDetail(existing, snapshot.transaction_detail)) {
      await db.query("COMMIT");
      return { status: "duplicate", request_id: snapshot.request_id, transaction_id: transactionId };
    }
    const row = snapshot.transaction_detail;
    const values = [
      row.transaction_id, row.business_date, row.transacted_at, row.check_no, row.subtotal, row.tax, row.discount,
      row.gratuity, row.fees, row.tips, row.total, row.paid_by, row.terminal_name, row.cashier_name, row.trans_type,
      row.credit_card, row.department_code, row.department_name, JSON.stringify(row.items), JSON.stringify(row.payments),
    ];
    if (existing) {
      const result = await db.query(
        `UPDATE ${detailTable(scope.schemaName)} SET
          "business_date" = $2::date, "transacted_at" = $3::timestamptz, "check_no" = $4,
          "subtotal" = $5::numeric, "tax" = $6::numeric, "discount" = $7::numeric, "gratuity" = $8::numeric,
          "fees" = $9::numeric, "tips" = $10::numeric, "total" = $11::numeric, "paid_by" = $12,
          "terminal_name" = $13, "cashier_name" = $14, "trans_type" = $15, "credit_card" = $16,
          "department_code" = $17, "department_name" = $18, "items" = $19::jsonb, "payments" = $20::jsonb
         WHERE "transaction_id" = $1::bigint`,
        values,
      );
      if (result.rowCount !== 1) throw new ReportingError("Restaurant transaction detail update did not match one record.", 409);
    } else {
      await db.query(
        `INSERT INTO ${detailTable(scope.schemaName)} (
          "transaction_id", "business_date", "transacted_at", "check_no", "subtotal", "tax", "discount", "gratuity",
          "fees", "tips", "total", "paid_by", "terminal_name", "cashier_name", "trans_type", "credit_card",
          "department_code", "department_name", "items", "payments"
        ) VALUES (
          $1::bigint, $2::date, $3::timestamptz, $4, $5::numeric, $6::numeric, $7::numeric, $8::numeric,
          $9::numeric, $10::numeric, $11::numeric, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, $20::jsonb
        )`,
        values,
      );
    }
    await db.query("COMMIT");
    return { status: "accepted", request_id: snapshot.request_id, transaction_id: transactionId };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
