import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { parseTransactionFilters, readTransactionReport } from "../src/lib/reporting/transaction-read.ts";
import { parseRestaurantTransactionDetail } from "../src/lib/reporting/restaurant-transaction-detail-snapshot.ts";
import { syncRestaurantTransactionDetail } from "../src/lib/reporting/restaurant-transaction-detail-sync.ts";
import { resolveReportingScope } from "../src/lib/reporting/read.ts";

const filters = (extra = {}) => parseTransactionFilters(new URLSearchParams({ from: "2026-09-22", to: "2026-09-22", ...extra }));

test("transaction filter validation and independent receipt lookup", () => {
  for (const extra of [{ from: "2026-02-30" }, { to: "2026-09-21" }, { limit: "201" }, { limit: "0" }, { offset: "-1" }, { offset: "9007199254740992" }, { id: "" }, { sku: "x".repeat(101) }]) {
    assert.throws(() => filters(extra));
  }
  const detail = parseTransactionFilters(new URLSearchParams({ id: "12" }));
  assert.equal(detail.from, undefined);
  assert.equal(detail.id, "12");
});

test("transaction detail reads the stored ticket, not order tables", async (t) => {
  const engine = new PGlite();
  t.after(() => engine.close());
  const db = { query: async (sql, values = []) => {
    const result = await engine.query(sql, values);
    return { rows: result.rows, rowCount: result.affectedRows || result.rows.length };
  } };
  await engine.exec(`CREATE TABLE public.stores (store_code varchar(64) PRIMARY KEY, timezone text, active boolean, store_type text NOT NULL DEFAULT 'RESTAURANT');
    CREATE TABLE public.auth_users (id text PRIMARY KEY, role text, active boolean);
    CREATE TABLE public.store_access (user_id text, store_code text);
    CREATE TABLE public.store_reporting_schemas (store_code text, schema_name text, reporting_version int);
    INSERT INTO public.stores (store_code, timezone, active) VALUES ('DT01', 'Asia/Kolkata', true), ('WS01', 'America/New_York', true);
    INSERT INTO public.auth_users VALUES ('user', 'USER', true), ('admin', 'ADMIN', true);
    INSERT INTO public.store_access VALUES ('user', 'DT01');
    INSERT INTO public.store_reporting_schemas VALUES ('DT01', 'store_dt01', 1), ('WS01', 'store_ws01', 1);`);
  for (const schema of ["store_dt01", "store_ws01"]) {
    await engine.exec(`CREATE SCHEMA ${schema};
      CREATE TABLE ${schema}.tbl_rpt_transaction_detail (
        id bigserial PRIMARY KEY,
        transaction_id bigint NOT NULL,
        business_date date NOT NULL,
        transacted_at timestamptz(6) NOT NULL,
        check_no varchar(50) NOT NULL,
        subtotal numeric(18,2) NOT NULL,
        tax numeric(18,2) NOT NULL,
        discount numeric(18,2) NOT NULL,
        gratuity numeric(18,2) NOT NULL,
        fees numeric(18,2) NOT NULL,
        tips numeric(18,2) NOT NULL,
        total numeric(18,2) NOT NULL,
        paid_by varchar(100) NOT NULL,
        terminal_name varchar(100) NOT NULL,
        cashier_name varchar(100) NOT NULL,
        trans_type varchar(50) NOT NULL,
        credit_card varchar(150) NOT NULL DEFAULT '',
        department_code varchar(50) NOT NULL DEFAULT '',
        department_name varchar(100) NOT NULL DEFAULT '',
        items jsonb NOT NULL DEFAULT '[]'::jsonb,
        payments jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_at timestamptz(6) NOT NULL DEFAULT now()
      );`);
  }
  const scope = await resolveReportingScope(db, { id: "user", role: "USER" }, "DT01");
  await assert.rejects(resolveReportingScope(db, { id: "user", role: "USER" }, "WS01"), (error) => error.status === 403);
  const samples = JSON.parse(await readFile(new URL("../docs/postman/store-reporting-restaurant-transaction-detail.postman_data.json", import.meta.url), "utf8"));
  for (const sample of samples) assert.equal((await syncRestaurantTransactionDetail(db, scope, parseRestaurantTransactionDetail(sample))).status, "accepted");
  const report = await readTransactionReport(db, scope, filters({ limit: "1" }));
  assert.equal(report.count, 3);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].transactionNo, "1003");
  assert.equal(report.totals.sales, "68.64");
  assert.equal(report.totals.refunds, "31.24");
  assert.equal(report.totals.tips, "4.00");
  assert.equal(report.totals.gratuity, "2.00");
  assert.equal(report.totals.fees, "1.00");
  const paid = await readTransactionReport(db, scope, filters({ transaction_no: "1001" }));
  assert.equal(paid.rows.length, 1);
  assert.equal(paid.rows[0].subtotal, "42.00");
  assert.equal(paid.rows[0].cashier, "Acute POS");
  assert.equal(paid.rows[0].terminal, "REG1");
  for (const extra of [{ check_no: "18" }, { paid_by: "Cash" }, { department: "DRINK" }, { sku: "D11" }]) {
    const result = await readTransactionReport(db, scope, filters(extra));
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].transactionNo, "1002");
  }
  assert.equal((await readTransactionReport(db, scope, filters({ menu_item: "burger" }))).count, 2);
  assert.equal((await readTransactionReport(db, scope, filters({ credit_card: "1111" }))).count, 2);
  assert.equal((await readTransactionReport(db, scope, filters({ trans_type: "RETURN" }))).rows[0].transactionNo, "1003");
  assert.equal((await readTransactionReport(db, scope, filters({ menu_item: "%" }))).count, 0);
  assert.equal((await readTransactionReport(db, scope, filters({ from: "2026-09-21", to: "2026-09-21" }))).count, 0);
  const storedId = (await db.query("SELECT id::text AS id FROM store_dt01.tbl_rpt_transaction_detail WHERE transaction_id = 1001")).rows[0].id;
  const receipt = await readTransactionReport(db, scope, parseTransactionFilters(new URLSearchParams({ id: storedId })));
  assert.equal(receipt.detail.items.length, 2);
  assert.equal(receipt.detail.payments[0].method, "Visa");
  assert.equal(receipt.detail.payments[0].amount, "53.36");
  await assert.rejects(readTransactionReport(db, scope, parseTransactionFilters(new URLSearchParams({ id: "999999" }))), (error) => error.status === 404);
  const west = await resolveReportingScope(db, { id: "admin", role: "ADMIN" }, "WS01");
  assert.equal((await readTransactionReport(db, west, filters())).count, 0);
  await assert.rejects(readTransactionReport(db, west, parseTransactionFilters(new URLSearchParams({ id: storedId }))), (error) => error.status === 404);
  assert.deepEqual((await readTransactionReport(db, scope, filters())).options.statuses, ["PAID", "RETURN"]);
  assert.deepEqual((await readTransactionReport(db, scope, filters())).options.tenders, ["Cash", "Visa"]);
  assert.equal((await readTransactionReport(db, scope, filters())).options.departments.length, 2);
});
