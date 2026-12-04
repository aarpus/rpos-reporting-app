---
name: Retail dashboard data
overview: "Fill the retail dashboard from the day-end and invoice tables, and add two POS tables for the figures those tables do not store: hold, inventory, purchase orders, voids, discards, and payment due dates."
todos:
  - id: tables
    content: Add tbl_dashboard_day and tbl_payment_reminder to the retail SQL and fingerprints
    status: pending
  - id: api
    content: Add the two POS push routes, the dashboard read, and Postman samples
    status: pending
  - id: screen
    content: Load the retail dashboard from the read and update handover notes plus the PGlite test
    status: pending
isProject: false
---

# Retail dashboard live data

The retail home page in [`src/components/store/retail-dashboard.tsx`](src/components/store/retail-dashboard.tsx) renders fixed sample numbers. The business date and Refresh do not load a store. This plan keeps that layout and replaces the numbers. The restaurant home page stays as it is.

One read, `GET /api/reporting/retail/dashboard?store_code&date=YYYY-MM-DD`, returns the tiles, the sales rows, the trend, the invoices, and the reminders for the signed-in retail store. Amounts are added in cents. A missing new table on an already provisioned schema returns 503, same as the other retail reads. New stores get the tables from [`database/reporting/retail/001-tables.sql`](database/reporting/retail/001-tables.sql). Existing schemas are not altered by the app.

## What the current tables can show

- **# Transactions, Gross Sale, Net Sale** come from `tbl_day_end_report.sales_summary` for the selected store-local date. The labels are `No of Transaction`, `Gross Sales Amount`, and `Net Sales Amount`. Several batches on that date are added together. No batch means `0` and `$0.00`.
- **Sales Detail** is one row per day-end batch whose start date is in the 7 days ending on the selected date. Date and time is `start_date_time`. Transaction count, gross, and net come from that batch's sales summary. Qty Sold uses `department_sales.total.quantity` when that value is a plain number. A missing total leaves Qty blank.
- **Sales Trend** uses those same gross and net totals, grouped by store-local day, for the last 7 or last 3 days ending on the selected date. A day with no batch is `$0.00`.
- **Open Invoices** is the count of `tbl_invoice_report` rows with status `Unpaid` whose invoice date is on or before the selected date.
- **Invoices (Last 7 Days)** reads `invoice_no`, `supplier_name`, and `total` from `tbl_invoice_report` for that 7-day window. The Qty column stays blank. Line qty is text such as `1U`, so it is not added into the footer.

## What is on the screen and not in any table

These stay on the screen only after POS sends them:

- **# Hold Trans** and **Hold Sale**
- **Inventory** count, the unit detail such as `20864U`, and **Inventory Value**
- **# Pending PO**, **Void Items**, and **Discard Trans**
- **Invoice Payment Reminder**: due date, supplier, and amount. `tbl_invoice_report` has no due date.

## New tables

`tbl_dashboard_day`, one row per business date. POS upserts by `business_date`.

```sql
CREATE TABLE __SCHEMA__."tbl_dashboard_day" (
    "id" bigserial PRIMARY KEY NOT NULL,
    "business_date" date NOT NULL,
    "hold_count" integer NOT NULL DEFAULT 0,
    "hold_sale" numeric(14,2) NOT NULL DEFAULT 0,
    "inventory_count" integer NOT NULL DEFAULT 0,
    "inventory_units" varchar(40) NOT NULL DEFAULT '',
    "inventory_value" numeric(14,2) NOT NULL DEFAULT 0,
    "pending_po_count" integer NOT NULL DEFAULT 0,
    "void_item_count" integer NOT NULL DEFAULT 0,
    "discard_count" integer NOT NULL DEFAULT 0,
    "created_at" timestamptz(6) NOT NULL DEFAULT now(),
    UNIQUE ("business_date"),
    CHECK ("hold_count" >= 0),
    CHECK ("inventory_count" >= 0),
    CHECK ("pending_po_count" >= 0),
    CHECK ("void_item_count" >= 0),
    CHECK ("discard_count" >= 0)
);
```

`hold_sale` and `inventory_value` may be negative. When that date has no row, those eight tiles show a dash. A stored `0` shows `0`.

`tbl_payment_reminder`, one row per reminder. POS upserts by `reminderid`.

```sql
CREATE TABLE __SCHEMA__."tbl_payment_reminder" (
    "id" bigserial PRIMARY KEY NOT NULL,
    "reminderid" bigint NOT NULL,
    "due_datetime" timestamptz(6) NOT NULL,
    "supplier_name" varchar(100) NOT NULL,
    "amount" numeric(14,2) NOT NULL DEFAULT 0,
    "status" varchar(10) NOT NULL,
    "created_at" timestamptz(6) NOT NULL DEFAULT now(),
    UNIQUE ("reminderid"),
    CHECK ("status" IN ('Open', 'Paid'))
);
CREATE INDEX "tbl_payment_reminder_due_idx"
    ON __SCHEMA__."tbl_payment_reminder" ("due_datetime");
```

The reminder panel lists `Open` rows whose store-local due date is on or before the selected date, newest due date first. The footer adds those amounts. Paid rows stay stored and are hidden.

`POST /api/pos/reporting/retail/dashboard-day` accepts `{ request_id, dashboard_day }`. `POST /api/pos/reporting/retail/payment-reminder` accepts `{ request_id, payment_reminder }`. Both use the existing HMAC result: `201 accepted` or `200 duplicate`. Sample files go in `docs/postman/`. Neither table is added to `retailSyncTables`.

The dashboard date change and Refresh call the new read. Add both table names to the retail SQL fingerprint in [`src/lib/reporting/retail-columns.ts`](src/lib/reporting/retail-columns.ts) and [`src/lib/reporting/ddl.ts`](src/lib/reporting/ddl.ts). Update the retail handover notes. Extend the PGlite test with a day-end gross and net, a dashboard-day hold count, an unpaid invoice, an open reminder, and a paid reminder that stays off the list.
