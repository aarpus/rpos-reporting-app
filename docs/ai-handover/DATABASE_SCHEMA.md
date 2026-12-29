# Database schema and ownership

## Two schema sources

`prisma/schema.prisma` describes current **public metadata**; datasource PostgreSQL, generated client at `src/generated/prisma`, URL supplied by `prisma.config.ts`. SQL migrations/functions and `database/reporting/restaurant/001-tables.sql` describe **per-store restaurant reporting**. Retail stores use the bundled `database/reporting/retail/001-tables.sql` when that file contains `CREATE TABLE` statements. Those report tables are not Prisma models. Raw `pg` services are the active application data-access path. Prisma helper/client usage is server-only.

**Current desired Prisma shape is not the same as the migration-created public shape.** Initial and notification migrations use UUID IDs/natural keys; current Prisma uses integer auto-increment surrogate IDs. No ID-conversion migration exists. The field catalog below documents source, not a queried live database. See K1 in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Ownership and relations

```mermaid
erDiagram
  auth_users ||--o{ store_access : assigned
  stores ||--o{ store_access : grants
  stores ||--o| store_reporting_schemas : registered
  customers o|--o{ stores : legacy
  auth_users ||--o{ notification_preferences : opts_in
  notification_types ||--o{ notification_preferences : classifies
  stores ||--o{ notification_events : receives
  notification_events ||--o{ user_notifications : fanout
  auth_users ||--o{ user_notifications : owns
  auth_users ||--o{ push_subscriptions : owns
  stores ||--o{ pos_credentials : authenticates
  reporting_stores ||--o{ tbl_rpt_order : scopes
  tbl_rpt_order ||--o{ tbl_rpt_order_item : contains
  tbl_rpt_order ||--o{ tbl_rpt_payment : paid_by
  tbl_rpt_payment ||--o{ tbl_rpt_card_payment : attempts
  reporting_stores ||--o{ tbl_rpt_batch : batches
```

Diagram edges summarize ownership; exact FK actions, composite keys and fields are cataloged below. Public Store is globally identified by unique immutable `store_code`; integer `id` is internal to current Prisma. Legacy customer_id is optional and retained. There is no current customer-login membership or customer-scoped authorization model.

`store_reporting_schemas` maps each store to unique schema name and version. New naming is `store_` plus lowercased store code with non `[a-z0-9_]` characters replaced by `_`; suffix 1–57. Existing hash-based mappings are preserved. The provisioning function returns an existing version-1 mapping without renaming it. Only trusted backend/provisioning roles should execute schema DDL; function is invoker-security with controlled search_path and revoked PUBLIC execution.

Each reporting schema has `reporting_stores` with one store_code constrained to that store and FK to public stores. Order/item/payment/card rows reference membership and natural parent codes. Batch rows reference the same membership and are shared across orders by `batch_code`; they are not children of one order. `tbl_rpt_shift` is the restaurant shift-end report. It has no `store_id`; the schema already belongs to one store. Its natural key is `shift_id`. `tbl_rpt_day_end` is the restaurant day-end snapshot and also has no `store_id`, foreign key, or unique key. Its write path locks and upserts by `batch_id`. Restaurant Week End and Month End read these rows by `business_date` and do not write the table. Day-end `status` is `OPEN` or `CLOSED`. Report section arrays live in jsonb. Source POS IDs (`order_id`, `batch_id`, and the other source ids) are nullable bigint attributes, not the report primary keys. Report IDs are server-generated bigserial. Decimal money/quantity uses numeric(18,2); timestamp fields use timestamptz(6); business_date is a POS-supplied date. Batch flags `isactive` and `isbatchclose` are smallint. Shift `status` is `Open` or `Close`.

## Keys, constraints and indexes

Public Prisma models below include their exact `@id`, `@unique`, `@@unique`, indexes, defaults, field mappings and relation actions. Important unique business keys are normalized user email, user/store access, preference user/store/type, event store/eventId, notification user/event, subscription endpoint, credential store/keyId, store code and schema name. Cascade deletes cover user-owned records; event store, notification type and schema store references restrict deletion. The SQL history also creates lowercase-email and canonical-store checks that Prisma syntax does not represent.

Reporting orders have UNIQUE(store_code,order_code). Items/payments/cards respectively have UNIQUE(store_code,order_item_code/payment_code/card_payment_code). Batches have UNIQUE(store_code,batch_code). Shifts have no unique or foreign key; the write path locks and upserts by `shift_id`. Shift `batch_code` is required text and does not reference `tbl_rpt_batch`. `tbl_rpt_day_end` has a primary key only; the write path locks and upserts by `batch_id`, and more than one row with that id returns 409. `sync_master_requests` stores batch receipts and is separate from order `sync_requests`. Payments also have UNIQUE(store_code,order_code,payment_code); cards use that triple FK, preventing linkage to a payment in another order. Child/order FKs use DELETE RESTRICT; reconciliation removes dependants explicitly. Order source_revision has CHECK >0. sync_requests has primary key `(store_code,request_id)`, result CHECK accepted/duplicate/stale, and received_at; it is not a foreign-key child of orders.

Indexes: each report table `(store_code,business_date)`; children also `(store_code,order_code)`; sync requests `(store_code,received_at DESC)`. Current transaction filters read created_at and there is no corresponding explicit created_at index in the reporting DDL; assess scale before adding indexes.

## Migration history and operations

| Migration | Effect |
| --- | --- |
| `20260922000000_init` | UUID auth_users and email-keyed throttle, lowercase-email check |
| `20260929000000_store_notifications` | Role enum, stores/sample stores, access/preferences/events/inbox/push/POS credentials; UUID/natural-key public design |
| `20261009000000_customer_reporting` | Customers, optional store customer ownership, membership trigger for legacy customer schemas |
| `20261012000000_store_reporting` | Drops legacy membership trigger, adds store registry and provisioning, copies compatible legacy store data non-destructively; hash-based naming |
| `20261013000000_store_code_schema_names` | Wider schema-name constraint and code-based naming for new stores; existing mappings unchanged |
| `20261014000000_reporting_batch_shift` | Adds `employee_name` and `station_name`, creates per-store batch and shift tables, and replaces provisioning; reporting version stays 1 |
| `20261026000000_store_type` | Adds `stores.store_type` (`RESTAURANT` or `RETAIL`, default `RESTAURANT`) and replaces provisioning so the application supplies the table SQL |

`public.stores.store_type` is chosen only when the store is created. Restaurant provisioning reads `database/reporting/restaurant/001-tables.sql`, creates the twelve reporting tables, including `tbl_rpt_day_end`, `tbl_rpt_employee_clock`, and `tbl_rpt_transaction_detail`. Existing restaurant schemas get the day-end table, and lose `tbl_rpt_shift.store_id` plus its foreign and unique keys, from `database/reporting/restaurant/upgrades/001-day-end.sql`. Existing restaurant schemas get `tbl_rpt_employee_clock` from `database/reporting/restaurant/upgrades/003-employee-clock.sql`. Existing restaurant schemas get `tbl_rpt_transaction_detail` from `database/reporting/restaurant/upgrades/004-transaction-detail.sql`. Provisioning optionally copies matching legacy customer's four report tables and receipts for the selected store, preserves report IDs/revisions/timestamps, resets serial sequences, then registers version 1. Legacy copy selects only columns that exist in both schemas and runs only for restaurant stores. Retail provisioning runs `database/reporting/retail/001-tables.sql` inside the new schema and does not create restaurant tables. That file currently creates only `tbl_shift_end_report`, `tbl_day_end_report`, `tbl_transaction_journal_report`, `tbl_creditcard_detail`, `tbl_monthly_sales_tax`, `tbl_invoice_report`, `tbl_noupc_detail`, and `tbl_dashboard_day`. `tbl_dashboard_day` stores one dashboard batch row: counts are `bigint`, money is `numeric(18,2)`, and the two inventory quantities are `numeric(18,0)`. Existing retail schemas get that table from `database/reporting/retail/upgrades/002-dashboard-day.sql`. `POST /api/pos/reporting/retail/dashboard-day` inserts a row when `batch_id` is new and updates that row on every later call. The retail home page reads it through `GET /api/reporting/retail/dashboard-day` and sums every batch for the selected `business_date`. That same response lists Sales Detail from `tbl_day_end_report` when the store-local `start_date_time` is the selected date, using `department_sales.total`, a seven-day Sales Trend from `sales_summary`, the last seven days of `tbl_invoice_report` for Invoices (`invoice_no`, `supplier_name`, `qty`, `amount`), and every invoice whose `po_id` is `0` for Invoice Payment Reminder (`due_date`, `supplier_name`, `vendorno`, `amount`). It does not create checkout or the older retail mirror tables, and this change does not drop those tables from schemas that already have them. Already provisioned retail schemas do not receive these report tables until they are added there. `POST /api/pos/reporting/retail/shift` writes `tbl_shift_end_report` by `shiftid`. `POST /api/pos/reporting/retail/day-end-report` writes `tbl_day_end_report` by `batchid`. Week End and Month End select those rows by `start_date_time` and `end_date_time`. `POST /api/pos/reporting/retail/transaction-journal` writes `tbl_transaction_journal_report` by `transactionid`. List amounts are exact strings. `lines`, `credit_card`, and `paid_by_amounts` are jsonb. The retail Transaction Journal list, eye detail, and print detail read that table. `POST /api/pos/reporting/retail/credit-card-transaction` writes `tbl_creditcard_detail` by `transactionid`. `tender` is `credit`, `debit`, or `external`. Amount is `numeric(14,2)`. The credit-card list and detail read that table. `POST /api/pos/reporting/retail/monthly-sales-tax` writes `tbl_monthly_sales_tax` by `report_month`. `columns` and `rows` are jsonb. The monthly sales and tax screen reads that grid and adds a Total row. `POST /api/pos/reporting/retail/invoice` writes `tbl_invoice_report` by `invoiceid` and `invoice_type`. Header amounts are `numeric(14,2)`. Line tables and the log are jsonb. The invoice list and detail screens read that row. `po_id` (`varchar`), `due_date` (`timestamp`), `ispaid` (`boolean`), `vendorno` (`varchar`), `amount` (`numeric(18,2)`), and `qty` (`numeric(18,2)`) are nullable columns on that table. The invoice write stores them: `po_id` and `vendorno` are strings of at most 100 characters, `due_date` is a UTC timestamp, `ispaid` is a boolean, and `amount` and `qty` are `numeric(18,2)`. Existing retail schemas get the payment columns from `database/reporting/retail/upgrades/001-invoice-report-payment-columns.sql` and `qty` from `database/reporting/retail/upgrades/003-invoice-report-qty.sql`. `POST /api/pos/reporting/retail/no-upc-detail` writes `tbl_noupc_detail` by transaction number, product name, and transaction time. The NoUPC screen groups those lines by department and adds a Sub Total. A later column is added by editing the type's `001-tables.sql` for new stores and adding `database/reporting/<type>/upgrades/NNN-description.sql` for stores that already exist. `database/reporting/legacy-customer-001.sql` is the older customer DDL template; new writes do not use that scope. Installer reuses tracked SQL with idempotent registry/function creation and applies naming, batch/shift, and store-type SQL. `provision_store_reporting(text, text)` executes the supplied DDL. Public import reads the four order `public.tbl_rpt_*` tables, validates complete snapshots, converts naive timestamps in store timezone and syncs with revision 1. It leaves source data intact and can conflict with previously imported changed content.

Do not infer production structure from migrations or Prisma alone. Inspect actual column types, constraints, mapping/version rows, migration ledger and privileges during an explicitly authorized database task. The store-type migration is in the tree; applying it to a database is a separate operation.

## Field catalogs

The following catalogs are generated directly from the current Prisma source, reporting payload metadata and latest provisioning SQL. Relation pseudo-fields are shown in Prisma declarations for completeness; they are not physical columns. Payload catalog documents accepted source fields; separate SQL catalog includes server-managed IDs/timestamps/hash/revision and receipt/membership fields.

### Prisma AuthRole

```prisma
ADMIN
  USER
```

### Prisma AuthUser

```prisma
id           Int      @id @default(autoincrement())
  name         String   @db.VarChar(120)
  email        String   @unique @db.VarChar(254)
  passwordHash String   @map("password_hash")
  role         AuthRole @default(USER)
  active       Boolean  @default(true)
  createdAt    DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  storeAccess             StoreAccess[]
  notificationPreferences NotificationPreference[]
  notifications           UserNotification[]
  pushSubscriptions       PushSubscription[]

  @@map("auth_users")
```

### Prisma AuthLoginAttempt

```prisma
id          Int      @id @default(autoincrement())
  email       String   @unique @db.VarChar(254)
  attempts    Int      @default(0)
  windowStart DateTime @default(now()) @map("window_start") @db.Timestamptz(6)

  @@map("auth_login_attempts")
```

### Prisma LegacyReportingCustomer

```prisma
id               Int      @id @default(autoincrement())
  name             String   @db.VarChar(160)
  schemaName       String   @unique @map("schema_name") @db.VarChar(63)
  active           Boolean  @default(true)
  reportingVersion Int      @default(0) @map("reporting_version")
  createdAt        DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  stores           Store[]

  @@map("customers")
```

### Prisma StoreReportingSchema

```prisma
storeCode String @id @map("store_code") @db.VarChar(64)
  schemaName String @unique @map("schema_name") @db.VarChar(63)
  reportingVersion Int @default(0) @map("reporting_version")
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  store Store @relation(fields: [storeCode], references: [storeCode], onDelete: Restrict, onUpdate: Restrict)

  @@map("store_reporting_schemas")
```

### Prisma Store

```prisma
id        Int      @id @default(autoincrement()) @map("id")
  storeCode String   @unique @map("store_code") @db.VarChar(64)
  name      String   @db.VarChar(160)
  address   String   @default("") @db.VarChar(500)
  city      String   @default("") @db.VarChar(120)
  state     String   @default("") @db.VarChar(120)
  zipcode   String   @default("") @db.VarChar(20)
  phone     String   @default("") @db.VarChar(40)
  fax       String   @default("") @db.VarChar(40)
  timezone  String   @default("UTC") @db.VarChar(80)
  storeType StoreType @default(RESTAURANT) @map("store_type")
  active    Boolean  @default(true)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  legacyCustomerId Int? @map("customer_id")
  legacyCustomer LegacyReportingCustomer? @relation(fields: [legacyCustomerId], references: [id], onDelete: Restrict)
  reportingSchema StoreReportingSchema?

  access                  StoreAccess[]
  notificationPreferences NotificationPreference[]
  notificationEvents      NotificationEvent[]
  notifications           UserNotification[]
  posCredentials          PosCredential[]

  @@unique([legacyCustomerId, storeCode], map: "stores_customer_code_unique")
  @@index([legacyCustomerId], map: "stores_customer_id_idx")
  @@map("stores")
```

### Prisma StoreAccess

```prisma
id        Int      @id @default(autoincrement())
  userId    Int      @map("user_id")
  storeCode String   @map("store_code") @db.VarChar(64)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  user  AuthUser @relation(fields: [userId], references: [id], onDelete: Cascade)
  store Store    @relation(fields: [storeCode], references: [storeCode], onDelete: Cascade, onUpdate: Restrict)

  @@unique([userId, storeCode])
  @@index([storeCode])
  @@map("store_access")
```

### Prisma NotificationType

```prisma
id        Int      @id @default(autoincrement())
  key       String   @unique @db.VarChar(40)
  label     String   @db.VarChar(100)
  active    Boolean  @default(true)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  preferences NotificationPreference[]
  events      NotificationEvent[]

  @@map("notification_types")
```

### Prisma NotificationPreference

```prisma
id        Int      @id @default(autoincrement())
  userId    Int      @map("user_id")
  storeCode String   @map("store_code") @db.VarChar(64)
  type      String   @map("notification_type") @db.VarChar(40)
  enabled   Boolean  @default(false)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  user             AuthUser         @relation(fields: [userId], references: [id], onDelete: Cascade)
  store            Store            @relation(fields: [storeCode], references: [storeCode], onDelete: Cascade, onUpdate: Restrict)
  notificationType NotificationType @relation(fields: [type], references: [key], onDelete: Restrict, onUpdate: Restrict)

  @@unique([userId, storeCode, type])
  @@index([storeCode, type, enabled])
  @@map("notification_preferences")
```

### Prisma NotificationEvent

```prisma
id         Int      @id @default(autoincrement())
  eventId    String   @map("event_id") @db.VarChar(160)
  storeCode  String   @map("store_code") @db.VarChar(64)
  type       String   @map("notification_type") @db.VarChar(40)
  occurredAt DateTime @map("occurred_at") @db.Timestamptz(6)
  payload    Json
  title      String   @db.VarChar(180)
  body       String   @db.VarChar(500)
  targetPath String   @map("target_path") @db.VarChar(500)
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  store            Store              @relation(fields: [storeCode], references: [storeCode], onDelete: Restrict, onUpdate: Restrict)
  notificationType NotificationType   @relation(fields: [type], references: [key], onDelete: Restrict, onUpdate: Restrict)
  notifications    UserNotification[]

  @@unique([storeCode, eventId])
  @@index([storeCode, createdAt(sort: Desc)])
  @@map("notification_events")
```

### Prisma UserNotification

```prisma
id                  Int       @id @default(autoincrement())
  userId              Int       @map("user_id")
  notificationEventId Int       @map("notification_event_id")
  storeCode           String    @map("store_code") @db.VarChar(64)
  readAt              DateTime? @map("read_at") @db.Timestamptz(6)
  createdAt           DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

  user  AuthUser          @relation(fields: [userId], references: [id], onDelete: Cascade)
  event NotificationEvent @relation(fields: [notificationEventId], references: [id], onDelete: Cascade)
  store Store             @relation(fields: [storeCode], references: [storeCode], onDelete: Cascade, onUpdate: Restrict)

  @@unique([userId, notificationEventId])
  @@index([userId, storeCode, createdAt(sort: Desc)])
  @@map("user_notifications")
```

### Prisma PushSubscription

```prisma
id             Int       @id @default(autoincrement())
  userId         Int       @map("user_id")
  endpoint       String    @unique
  p256dh         String
  auth           String
  expirationTime DateTime? @map("expiration_time") @db.Timestamptz(6)
  userAgent      String?   @map("user_agent") @db.VarChar(500)
  failureCount   Int       @default(0) @map("failure_count")
  lastSeenAt     DateTime  @default(now()) @map("last_seen_at") @db.Timestamptz(6)
  createdAt      DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)

  user AuthUser @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("push_subscriptions")
```

### Prisma PosCredential

```prisma
id              Int       @id @default(autoincrement())
  storeCode       String    @map("store_code") @db.VarChar(64)
  keyId           String    @map("key_id") @db.VarChar(80)
  encryptedSecret String    @map("encrypted_secret")
  iv              String    @db.VarChar(64)
  active          Boolean   @default(true)
  createdAt       DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  rotatedAt       DateTime? @map("rotated_at") @db.Timestamptz(6)

  store Store @relation(fields: [storeCode], references: [storeCode], onDelete: Cascade, onUpdate: Restrict)

  @@unique([storeCode, keyId])
  @@map("pos_credentials")
```

### Payload fields: tbl_rpt_order

Natural record key: `order_code`. Database constraints/columns follow below.

| Column | Kind | Required in payload | Max length | Missing default |
| --- | --- | --- | --- | --- |
| `order_id` | bigint | false | ? | `null` |
| `order_code` | string | true | 50 | `required` |
| `order_number` | string | false | 100 | `null` |
| `checkid` | string | false | 20 | `null` |
| `store_code` | string | true | 64 | `required` |
| `station_code` | string | false | 50 | `null` |
| `shift_code` | string | false | 50 | `null` |
| `batch_code` | string | false | 50 | `null` |
| `order_type` | string | false | 50 | `null` |
| `order_status` | string | false | 50 | `null` |
| `customer_code` | string | false | 40 | `null` |
| `customer_name` | string | false | 200 | `null` |
| `subtotal` | decimal | false | ? | `"0.00"` |
| `tax` | decimal | false | ? | `"0.00"` |
| `discount` | decimal | false | ? | `"0.00"` |
| `fees` | decimal | false | ? | `"0.00"` |
| `surcharge` | decimal | false | ? | `"0.00"` |
| `tip_amount` | decimal | false | ? | `"0.00"` |
| `gratuity` | decimal | false | ? | `"0.00"` |
| `total` | decimal | false | ? | `"0.00"` |
| `paid_amount` | decimal | false | ? | `"0.00"` |
| `balance_amount` | decimal | false | ? | `"0.00"` |
| `payment_method` | string | false | 50 | `null` |
| `payment_status` | string | false | 50 | `null` |
| `is_void` | boolean | false | ? | `false` |
| `is_return` | boolean | false | ? | `false` |
| `is_tax_exempt` | boolean | false | ? | `false` |
| `is_split` | boolean | false | ? | `false` |
| `order_fees` | jsonb | false | ? | `{}` |
| `created_by` | bigint | false | ? | `null` |
| `created_by_code` | string | false | 30 | `null` |
| `employee_name` | string | false | 100 | `null` |
| `business_date` | date | true | ? | `required` |
| `created_at` | timestamp | true | ? | `required` |
| `completed_at` | timestamp | false | ? | `null` |

### Payload fields: tbl_rpt_order_item

Natural record key: `order_item_code`. Database constraints/columns follow below.

| Column | Kind | Required in payload | Max length | Missing default |
| --- | --- | --- | --- | --- |
| `order_id` | bigint | false | ? | `null` |
| `order_code` | string | true | 50 | `required` |
| `order_number` | string | true | 100 | `required` |
| `order_item_id` | bigint | false | ? | `null` |
| `order_item_code` | string | true | 50 | `required` |
| `business_date` | date | true | ? | `required` |
| `store_code` | string | true | 64 | `required` |
| `station_code` | string | false | 50 | `null` |
| `shift_code` | string | false | 50 | `null` |
| `batch_code` | string | false | 50 | `null` |
| `department_code` | string | false | 50 | `null` |
| `department_name` | string | false | 200 | `null` |
| `category_code` | string | false | 50 | `null` |
| `category_name` | string | false | 200 | `null` |
| `menu_item_code` | string | false | 100 | `null` |
| `item_name` | string | false | 500 | `null` |
| `quantity` | decimal | false | ? | `"0.00"` |
| `price` | decimal | false | ? | `"0.00"` |
| `subtotal` | decimal | false | ? | `"0.00"` |
| `tax_code` | string | false | 50 | `null` |
| `tax_name` | string | false | 50 | `null` |
| `tax_amt` | decimal | false | ? | `"0.00"` |
| `discount_amt` | decimal | false | ? | `"0.00"` |
| `gift_card_code` | string | false | 50 | `null` |
| `tran_discount_code` | string | false | 50 | `null` |
| `tran_discount_name` | string | false | 50 | `null` |
| `tran_discount` | decimal | false | ? | `"0.00"` |
| `tran_discount_tax` | decimal | false | ? | `"0.00"` |
| `item_discount_code` | string | false | 50 | `null` |
| `item_discount_name` | string | false | 50 | `null` |
| `item_discount` | decimal | false | ? | `"0.00"` |
| `item_discount_tax` | decimal | false | ? | `"0.00"` |
| `comno_header` | string | false | 100 | `null` |
| `combo_group_name` | string | false | 100 | `null` |
| `combo_discount` | decimal | false | ? | `"0.00"` |
| `combo_discount_tax` | decimal | false | ? | `"0.00"` |
| `discount_code` | string | false | 50 | `null` |
| `discount_type` | string | false | 50 | `null` |
| `discount_reason` | string | false | 255 | `null` |
| `discount_approved_by` | string | false | 50 | `null` |
| `cash_price` | decimal | false | ? | `"0.00"` |
| `card_price` | decimal | false | ? | `"0.00"` |
| `is_discounted_row` | boolean | false | ? | `false` |
| `is_void` | boolean | false | ? | `false` |
| `void_reason` | string | false | 500 | `null` |
| `is_return` | boolean | false | ? | `false` |
| `return_quantity` | decimal | false | ? | `"0.00"` |
| `created_at` | timestamp | false | ? | `null` |

### Payload fields: tbl_rpt_payment

Natural record key: `payment_code`. Database constraints/columns follow below.

| Column | Kind | Required in payload | Max length | Missing default |
| --- | --- | --- | --- | --- |
| `payment_id` | bigint | false | ? | `null` |
| `payment_code` | string | true | 50 | `required` |
| `order_code` | string | true | 50 | `required` |
| `split_code` | string | false | 50 | `null` |
| `business_date` | date | true | ? | `required` |
| `store_code` | string | true | 64 | `required` |
| `station_code` | string | false | 50 | `null` |
| `station_name` | string | false | 100 | `null` |
| `shift_code` | string | false | 50 | `null` |
| `batch_code` | string | false | 50 | `null` |
| `tender_code` | string | false | 50 | `null` |
| `tender_name` | string | false | 50 | `null` |
| `payment_amount` | decimal | false | ? | `"0.00"` |
| `round_off_amt` | decimal | false | ? | `"0.00"` |
| `tip_amount` | decimal | false | ? | `"0.00"` |
| `fees` | decimal | false | ? | `"0.00"` |
| `surcharge` | decimal | false | ? | `"0.00"` |
| `total_amount` | decimal | false | ? | `"0.00"` |
| `payable_amount` | decimal | false | ? | `"0.00"` |
| `change_amount` | decimal | false | ? | `"0.00"` |
| `payment_split_no` | integer | false | ? | `1` |
| `payment_status` | string | false | 50 | `null` |
| `gift_card_no` | string | false | 50 | `null` |
| `card_type` | string | false | 50 | `null` |
| `issuer` | string | false | 150 | `null` |
| `mask_pan` | string | false | 150 | `null` |
| `tran_type` | string | false | 50 | `null` |
| `entry_mode` | string | false | 50 | `null` |
| `is_void` | boolean | false | ? | `false` |
| `is_capture` | boolean | false | ? | `false` |
| `split_json` | jsonb | false | ? | `{}` |
| `created_on` | timestamp | false | ? | `null` |

### Payload fields: tbl_rpt_card_payment

Natural record key: `card_payment_code`. Database constraints/columns follow below.

| Column | Kind | Required in payload | Max length | Missing default |
| --- | --- | --- | --- | --- |
| `card_payment_id` | bigint | false | ? | `null` |
| `card_payment_code` | string | true | 50 | `required` |
| `payment_code` | string | true | 50 | `required` |
| `order_code` | string | true | 50 | `required` |
| `split_code` | string | false | 50 | `null` |
| `business_date` | date | true | ? | `required` |
| `store_code` | string | true | 64 | `required` |
| `station_code` | string | false | 50 | `null` |
| `shift_code` | string | false | 50 | `null` |
| `batch_code` | string | false | 50 | `null` |
| `device_type` | string | false | 50 | `null` |
| `device_serial_no` | string | false | 100 | `null` |
| `mid` | string | false | 50 | `null` |
| `tid` | string | false | 50 | `null` |
| `tran_id` | string | false | 100 | `null` |
| `rrn` | string | false | 150 | `null` |
| `stan_id` | string | false | 50 | `null` |
| `auth_code` | string | false | 50 | `null` |
| `tran_type` | string | false | 50 | `null` |
| `entry_mode` | string | false | 50 | `null` |
| `card_type` | string | false | 50 | `null` |
| `issuer` | string | false | 150 | `null` |
| `mask_pan` | string | false | 150 | `null` |
| `sale_amount` | decimal | false | ? | `"0.00"` |
| `tip_amount` | decimal | false | ? | `"0.00"` |
| `surcharge_amount` | decimal | false | ? | `"0.00"` |
| `total_amount` | decimal | false | ? | `"0.00"` |
| `response_code` | string | false | 20 | `null` |
| `is_void` | boolean | false | ? | `false` |
| `is_capture` | boolean | false | ? | `false` |
| `created_on` | timestamp | false | ? | `null` |
| `response_text` | string | false | 10000 | `null` |

### Payload fields: tbl_rpt_batch

Natural record key: `batch_code`. Shared across orders. Database constraints/columns follow below.

| Column | Kind | Required in payload | Max length | Missing default |
| --- | --- | --- | --- | --- |
| `batch_id` | bigint | false | ? | `null` |
| `batch_code` | string | true | 100 | `required` |
| `batchstart` | timestamp | false | ? | `null` |
| `batchend` | timestamp | false | ? | `null` |
| `isactive` | integer | false | ? | `1` |
| `isbatchclose` | integer | false | ? | `0` |
| `store_code` | string | true | 64 | `required` |
| `is_delete` | boolean | false | ? | `false` |

### Payload fields: tbl_rpt_shift

Natural record key: `shift_id`. The signed store selects the schema; the row does not store `store_id`. `id` and `created_at` are server-managed.

| Column | Kind | Required in payload | Max length | Missing default |
| --- | --- | --- | --- | --- |
| `shift_id` | bigint | true | ? | `required` |
| `shift_code` | string | false | 100 | `null` |
| `station_code` | string | false | 50 | `null` |
| `station_name` | string | false | 100 | `null` |
| `business_date` | date | true | ? | `required` |
| `batchid` | bigint | false | ? | `null` |
| `batch_code` | string | true | 100 | `required` |
| `shift_start` | timestamptz | false | ? | `null` |
| `shift_end` | timestamptz | false | ? | `null`; required when `status` is `Close` |
| `status` | string | true | 10 | `Open` or `Close` |
| `summary` | jsonb object | false | ? | `{ user_name: null, lines: [] }` |
| `department_sales` | jsonb array | false | 200 rows | `[]` |
| `cash_audit` | jsonb array | false | 200 rows | `[]` |
| `card_payments` | jsonb array | false | 200 rows | `[]` |
| `return_void_trans` | jsonb array | false | 200 rows | `[]` |
| `discounts` | jsonb array | false | 200 rows | `[]` |
| `void_items` | jsonb array | false | 200 rows | `[]` |

### Physical reporting DDL

Extracted from the current provisioning function. `__SCHEMA__` and `__STORE_CODE__` are replaced server-side with quoted identifiers/literals. Includes every column, default, FK and index; this is a reference, not an instruction to execute placeholder SQL.

```sql
CREATE TABLE __SCHEMA__.reporting_stores (
    store_code varchar(64) PRIMARY KEY CHECK (store_code = __STORE_CODE__),
    FOREIGN KEY (store_code) REFERENCES public.stores(store_code) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE TABLE __SCHEMA__.tbl_rpt_order (
    report_id bigserial PRIMARY KEY,
    order_id bigint,
    order_code varchar(50) NOT NULL,
    order_number varchar(100),
    checkid varchar(20),
    store_code varchar(64) NOT NULL,
    station_code varchar(50),
    shift_code varchar(50),
    batch_code varchar(50),
    order_type varchar(50),
    order_status varchar(50),
    customer_code varchar(40),
    customer_name varchar(200),
    subtotal numeric(18,2) NOT NULL DEFAULT 0,
    tax numeric(18,2) NOT NULL DEFAULT 0,
    discount numeric(18,2) NOT NULL DEFAULT 0,
    fees numeric(18,2) NOT NULL DEFAULT 0,
    surcharge numeric(18,2) NOT NULL DEFAULT 0,
    tip_amount numeric(18,2) NOT NULL DEFAULT 0,
    gratuity numeric(18,2) NOT NULL DEFAULT 0,
    total numeric(18,2) NOT NULL DEFAULT 0,
    paid_amount numeric(18,2) NOT NULL DEFAULT 0,
    balance_amount numeric(18,2) NOT NULL DEFAULT 0,
    payment_method varchar(50),
    payment_status varchar(50),
    is_void boolean NOT NULL DEFAULT false,
    is_return boolean NOT NULL DEFAULT false,
    is_tax_exempt boolean NOT NULL DEFAULT false,
    is_split boolean NOT NULL DEFAULT false,
    order_fees jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_by bigint,
    created_by_code varchar(30),
    employee_name varchar(100),
    business_date date NOT NULL,
    created_at timestamptz(6) NOT NULL,
    completed_at timestamptz(6),
    rpt_created_on timestamptz(6) NOT NULL DEFAULT now(),
    rpt_updated_on timestamptz(6) NOT NULL DEFAULT now(),
    source_revision bigint NOT NULL CHECK (source_revision > 0),
    snapshot_hash varchar(64) NOT NULL,
    UNIQUE (store_code, order_code),
    FOREIGN KEY (store_code) REFERENCES __SCHEMA__.reporting_stores(store_code) ON DELETE RESTRICT
);
CREATE INDEX ON __SCHEMA__.tbl_rpt_order(store_code, business_date);

CREATE TABLE __SCHEMA__.tbl_rpt_order_item (
    report_item_id bigserial PRIMARY KEY,
    order_id bigint,
    order_code varchar(50) NOT NULL,
    order_number varchar(100) NOT NULL,
    order_item_id bigint,
    order_item_code varchar(50) NOT NULL,
    business_date date NOT NULL,
    store_code varchar(64) NOT NULL,
    station_code varchar(50),
    shift_code varchar(50),
    batch_code varchar(50),
    department_code varchar(50),
    department_name varchar(200),
    category_code varchar(50),
    category_name varchar(200),
    menu_item_code varchar(100),
    item_name varchar(500),
    quantity numeric(18,2) NOT NULL DEFAULT 0,
    price numeric(18,2) NOT NULL DEFAULT 0,
    subtotal numeric(18,2) NOT NULL DEFAULT 0,
    tax_code varchar(50),
    tax_name varchar(50),
    tax_amt numeric(18,2) NOT NULL DEFAULT 0,
    discount_amt numeric(18,2) NOT NULL DEFAULT 0,
    gift_card_code varchar(50),
    tran_discount_code varchar(50),
    tran_discount_name varchar(50),
    tran_discount numeric(18,2) NOT NULL DEFAULT 0,
    tran_discount_tax numeric(18,2) NOT NULL DEFAULT 0,
    item_discount_code varchar(50),
    item_discount_name varchar(50),
    item_discount numeric(18,2) NOT NULL DEFAULT 0,
    item_discount_tax numeric(18,2) NOT NULL DEFAULT 0,
    comno_header varchar(100),
    combo_group_name varchar(100),
    combo_discount numeric(18,2) NOT NULL DEFAULT 0,
    combo_discount_tax numeric(18,2) NOT NULL DEFAULT 0,
    discount_code varchar(50),
    discount_type varchar(50),
    discount_reason varchar(255),
    discount_approved_by varchar(50),
    cash_price numeric(18,2) NOT NULL DEFAULT 0,
    card_price numeric(18,2) NOT NULL DEFAULT 0,
    is_discounted_row boolean NOT NULL DEFAULT false,
    is_void boolean NOT NULL DEFAULT false,
    void_reason varchar(500),
    is_return boolean NOT NULL DEFAULT false,
    return_quantity numeric(18,2) NOT NULL DEFAULT 0,
    created_at timestamptz(6),
    rpt_created_on timestamptz(6) NOT NULL DEFAULT now(),
    rpt_updated_on timestamptz(6) NOT NULL DEFAULT now(),
    UNIQUE (store_code, order_item_code),
    FOREIGN KEY (store_code) REFERENCES __SCHEMA__.reporting_stores(store_code) ON DELETE RESTRICT,
    FOREIGN KEY (store_code, order_code) REFERENCES __SCHEMA__.tbl_rpt_order(store_code, order_code) ON DELETE RESTRICT
);
CREATE INDEX ON __SCHEMA__.tbl_rpt_order_item(store_code, business_date);
CREATE INDEX ON __SCHEMA__.tbl_rpt_order_item(store_code, order_code);

CREATE TABLE __SCHEMA__.tbl_rpt_payment (
    report_payment_id bigserial PRIMARY KEY,
    payment_id bigint,
    payment_code varchar(50) NOT NULL,
    order_code varchar(50) NOT NULL,
    split_code varchar(50),
    business_date date NOT NULL,
    store_code varchar(64) NOT NULL,
    station_code varchar(50),
    station_name varchar(100),
    shift_code varchar(50),
    batch_code varchar(50),
    tender_code varchar(50),
    tender_name varchar(50),
    payment_amount numeric(18,2) NOT NULL DEFAULT 0,
    round_off_amt numeric(18,2) NOT NULL DEFAULT 0,
    tip_amount numeric(18,2) NOT NULL DEFAULT 0,
    fees numeric(18,2) NOT NULL DEFAULT 0,
    surcharge numeric(18,2) NOT NULL DEFAULT 0,
    total_amount numeric(18,2) NOT NULL DEFAULT 0,
    payable_amount numeric(18,2) NOT NULL DEFAULT 0,
    change_amount numeric(18,2) NOT NULL DEFAULT 0,
    payment_split_no integer DEFAULT 1,
    payment_status varchar(50),
    gift_card_no varchar(50),
    card_type varchar(50),
    issuer varchar(150),
    mask_pan varchar(150),
    tran_type varchar(50),
    entry_mode varchar(50),
    is_void boolean NOT NULL DEFAULT false,
    is_capture boolean NOT NULL DEFAULT false,
    split_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_on timestamptz(6),
    rpt_created_on timestamptz(6) NOT NULL DEFAULT now(),
    rpt_updated_on timestamptz(6) NOT NULL DEFAULT now(),
    UNIQUE (store_code, payment_code),
    FOREIGN KEY (store_code) REFERENCES __SCHEMA__.reporting_stores(store_code) ON DELETE RESTRICT,
    FOREIGN KEY (store_code, order_code) REFERENCES __SCHEMA__.tbl_rpt_order(store_code, order_code) ON DELETE RESTRICT,
    UNIQUE (store_code, order_code, payment_code)
);
CREATE INDEX ON __SCHEMA__.tbl_rpt_payment(store_code, business_date);
CREATE INDEX ON __SCHEMA__.tbl_rpt_payment(store_code, order_code);

CREATE TABLE __SCHEMA__.tbl_rpt_card_payment (
    report_card_id bigserial PRIMARY KEY,
    card_payment_id bigint,
    card_payment_code varchar(50) NOT NULL,
    payment_code varchar(50) NOT NULL,
    order_code varchar(50) NOT NULL,
    split_code varchar(50),
    business_date date NOT NULL,
    store_code varchar(64) NOT NULL,
    station_code varchar(50),
    shift_code varchar(50),
    batch_code varchar(50),
    device_type varchar(50),
    device_serial_no varchar(100),
    mid varchar(50),
    tid varchar(50),
    tran_id varchar(100),
    rrn varchar(150),
    stan_id varchar(50),
    auth_code varchar(50),
    tran_type varchar(50),
    entry_mode varchar(50),
    card_type varchar(50),
    issuer varchar(150),
    mask_pan varchar(150),
    sale_amount numeric(18,2) NOT NULL DEFAULT 0,
    tip_amount numeric(18,2) NOT NULL DEFAULT 0,
    surcharge_amount numeric(18,2) NOT NULL DEFAULT 0,
    total_amount numeric(18,2) NOT NULL DEFAULT 0,
    response_code varchar(20),
    response_text text,
    is_void boolean NOT NULL DEFAULT false,
    is_capture boolean NOT NULL DEFAULT false,
    created_on timestamptz(6),
    rpt_created_on timestamptz(6) NOT NULL DEFAULT now(),
    rpt_updated_on timestamptz(6) NOT NULL DEFAULT now(),
    UNIQUE (store_code, card_payment_code),
    FOREIGN KEY (store_code) REFERENCES __SCHEMA__.reporting_stores(store_code) ON DELETE RESTRICT,
    FOREIGN KEY (store_code, order_code) REFERENCES __SCHEMA__.tbl_rpt_order(store_code, order_code) ON DELETE RESTRICT,
    FOREIGN KEY (store_code, order_code, payment_code) REFERENCES __SCHEMA__.tbl_rpt_payment(store_code, order_code, payment_code) ON DELETE RESTRICT
);
CREATE INDEX ON __SCHEMA__.tbl_rpt_card_payment(store_code, business_date);
CREATE INDEX ON __SCHEMA__.tbl_rpt_card_payment(store_code, order_code);

CREATE TABLE __SCHEMA__.tbl_rpt_batch (
    report_batch_id bigserial PRIMARY KEY,
    batch_id bigint,
    batch_code varchar(100) NOT NULL,
    batchstart timestamptz(6),
    batchend timestamptz(6),
    isactive smallint NOT NULL DEFAULT 1,
    isbatchclose smallint NOT NULL DEFAULT 0,
    store_code varchar(64) NOT NULL,
    is_delete boolean NOT NULL DEFAULT false,
    source_revision bigint NOT NULL CHECK (source_revision > 0),
    snapshot_hash varchar(64) NOT NULL,
    rpt_created_on timestamptz(6) NOT NULL DEFAULT now(),
    rpt_updated_on timestamptz(6) NOT NULL DEFAULT now(),
    UNIQUE (store_code, batch_code),
    FOREIGN KEY (store_code) REFERENCES __SCHEMA__.reporting_stores(store_code) ON DELETE RESTRICT
);
CREATE INDEX tbl_rpt_batch_store_code_idx ON __SCHEMA__.tbl_rpt_batch(store_code);

CREATE TABLE __SCHEMA__.tbl_rpt_shift (
    id bigserial PRIMARY KEY,
    shift_id bigint NOT NULL,
    shift_code varchar(100),
    station_code varchar(50),
    station_name varchar(100),
    business_date date NOT NULL,
    batchid bigint,
    batch_code varchar(100) NOT NULL,
    shift_start timestamptz(6),
    shift_end timestamptz(6),
    status varchar(10) NOT NULL,
    summary jsonb NOT NULL DEFAULT '{}'::jsonb,
    department_sales jsonb NOT NULL DEFAULT '[]'::jsonb,
    cash_audit jsonb NOT NULL DEFAULT '[]'::jsonb,
    card_payments jsonb NOT NULL DEFAULT '[]'::jsonb,
    return_void_trans jsonb NOT NULL DEFAULT '[]'::jsonb,
    discounts jsonb NOT NULL DEFAULT '[]'::jsonb,
    void_items jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz(6) NOT NULL DEFAULT now(),
    CHECK (status IN ('Open', 'Close'))
);
CREATE INDEX tbl_rpt_shift_business_date_idx ON __SCHEMA__.tbl_rpt_shift(business_date);

CREATE TABLE __SCHEMA__.tbl_rpt_day_end (
    id bigserial PRIMARY KEY,
    batch_id bigint,
    batch_code varchar(50) NOT NULL,
    status varchar(20),
    business_date date NOT NULL,
    batch_start timestamptz(6),
    batch_end timestamptz(6),
    terminal_name varchar(500),
    summary jsonb NOT NULL DEFAULT '{}'::jsonb,
    department_sales jsonb NOT NULL DEFAULT '[]'::jsonb,
    service_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
    tax_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
    tender_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
    tips_fees jsonb NOT NULL DEFAULT '[]'::jsonb,
    card_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
    device_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
    cash_audit jsonb NOT NULL DEFAULT '[]'::jsonb,
    rounding_adjustment jsonb NOT NULL DEFAULT '[]'::jsonb,
    external_payment jsonb NOT NULL DEFAULT '[]'::jsonb,
    gift_card_payment jsonb NOT NULL DEFAULT '[]'::jsonb,
    gift_card_purchase jsonb NOT NULL DEFAULT '[]'::jsonb,
    void_items jsonb NOT NULL DEFAULT '[]'::jsonb,
    return_void_trans jsonb NOT NULL DEFAULT '[]'::jsonb,
    discounts jsonb NOT NULL DEFAULT '[]'::jsonb,
    employee_clock jsonb NOT NULL DEFAULT '[]'::jsonb,
    menu_item_stock jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX tbl_rpt_day_end_business_date_idx ON __SCHEMA__.tbl_rpt_day_end(business_date);

CREATE TABLE __SCHEMA__.tbl_rpt_employee_clock (
    id bigserial PRIMARY KEY,
    clock_id bigint NOT NULL,
    business_date date NOT NULL,
    employee_name varchar(100) NOT NULL,
    status varchar(20) NOT NULL,
    clock_in varchar(5) NOT NULL,
    clock_out varchar(5),
    total_break varchar(8) NOT NULL,
    total_work varchar(8) NOT NULL,
    total_tip numeric(18,2) NOT NULL DEFAULT 0,
    breaks jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX tbl_rpt_employee_clock_business_date_idx ON __SCHEMA__.tbl_rpt_employee_clock(business_date);

CREATE TABLE __SCHEMA__.tbl_rpt_transaction_detail (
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
);
CREATE INDEX tbl_rpt_transaction_detail_business_date_idx ON __SCHEMA__.tbl_rpt_transaction_detail(business_date);

CREATE TABLE __SCHEMA__.sync_requests (
    store_code varchar(64) NOT NULL REFERENCES __SCHEMA__.reporting_stores(store_code),
    request_id varchar(160) NOT NULL,
    order_code varchar(50) NOT NULL,
    source_revision bigint NOT NULL,
    snapshot_hash varchar(64) NOT NULL,
    result varchar(20) NOT NULL CHECK (result IN ('accepted', 'duplicate', 'stale')),
    received_at timestamptz(6) NOT NULL DEFAULT now(),
    PRIMARY KEY (store_code, request_id)
);
CREATE INDEX ON __SCHEMA__.sync_requests(store_code, received_at DESC);

CREATE TABLE __SCHEMA__.sync_master_requests (
    store_code varchar(64) NOT NULL REFERENCES __SCHEMA__.reporting_stores(store_code),
    request_id varchar(160) NOT NULL,
    entity_kind varchar(10) NOT NULL CHECK (entity_kind IN ('batch', 'shift')),
    entity_code varchar(100) NOT NULL,
    source_revision bigint NOT NULL,
    snapshot_hash varchar(64) NOT NULL,
    result varchar(20) NOT NULL CHECK (result IN ('accepted', 'duplicate', 'stale')),
    received_at timestamptz(6) NOT NULL DEFAULT now(),
    PRIMARY KEY (store_code, request_id)
);
CREATE INDEX ON __SCHEMA__.sync_master_requests(store_code, received_at DESC);
```

## Store contact fields (2026-12-24)

`public.stores` now includes `address varchar(500)`, `city varchar(120)`, `state varchar(120)`, `zipcode varchar(20)`, `phone varchar(40)`, and `fax varchar(40)`, all NOT NULL DEFAULT empty string. These store-level metadata columns do not alter reporting schemas or identifiers. Existing stores receive blank values; create/edit admin APIs persist the fields. Apply only `prisma/migrations/20261224000000_store_contact_fields/migration.sql` as the standalone existing-table update. No live database update was performed. The integer/UUID migration-chain caveat still applies.
