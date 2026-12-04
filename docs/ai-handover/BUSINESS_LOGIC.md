# Business logic and invariants

Monthly sales tax grids validate by header: `TaxName` is text (empty allowed), `TaxRate` is an exact four-decimal string, and other columns after `Date` are exact two-decimal money. Extra trailing zeros normalize without rounding (`-30.390` to `-30.39`). The report Total sums only money columns; tax name and rate cells are blank. Existing money-only grids remain supported.

## Access and administration

`src/lib/store-access.ts`: store codes trim and keep their entered case; ADMIN can access every active store, USER requires `store_access`. APIs re-read active user/role. Selected cookie is a preference, not an authorization grant. Stores are global identities; customer ownership is legacy and does not determine current access.

`store-admin-validation.ts`: code 1–64 characters, name 1–160, timezone 1–80 and accepted by Intl. SQL provisioning additionally limits the sanitized schema suffix to 57 characters and rejects collisions. Store updates allow name/timezone/active only; codes are immutable through the API.

`user-admin-validation.ts`: trimmed name 1–120, lowercase valid email up to 254, password 8–256. Blank password on PATCH means leave it unchanged. Role is not editable. CLI administrator creation has a different policy: password must be nonempty and at most 256, with no eight-character minimum.

Assignments deduplicate up to 10,000 positive user IDs or normalized store codes. Store-centric assignment allows only USER identities; user-centric assignment targets only USER accounts. Inactive users/stores may be assigned but cannot access until active. PUT performs replacement under a transaction and row lock. Review cross-orientation concurrency before changing assignment logic.

## Snapshot contract

Sources: `src/lib/reporting/snapshot.ts`, `columns.json`, `sync.ts`, SQL tables.

- Exactly one order envelope per request. Only `request_id`, `source_revision`, `order`, `items`, `payments`, and `card_payments` are accepted. Every child array is required and capped at 2,000.
- Batch uses `POST /api/pos/reporting/restaurant/batch`. The envelope is `request_id`, `source_revision`, and one `batch` object. Shift end uses `POST /api/pos/reporting/restaurant/shift`. That envelope is `request_id` and one `shift` object. It does not use `source_revision`, and it does not require a `tbl_rpt_batch` row.
- Unknown/server-managed row fields are rejected. Missing required fields fail. Missing optional fields become their declared default or null. Explicit null fails for required fields or fields with non-null defaults.
- Child `store_code`, `order_code`, and `business_date` must match the parent; cards must reference a payment in the same snapshot. Child codes are unique in their array and cannot move between orders in SQL upsert logic.
- Large integers must be strings; bigint bounds are enforced. Revisions are positive bigint values. Decimals fit numeric(18,2), normalize to two decimal places, and signed values are retained. JSON objects/arrays cannot contain null characters and nesting is limited to 30.
- Business date is a valid YYYY-MM-DD. Timestamps require explicit offset and seconds with optional 1–3 fractional digits; normalization produces UTC ISO strings. Business date is supplied by POS, not recalculated from timestamps.
- Hash covers normalized content including revision, excludes `request_id`, sorts object keys and child codes. This content hash differs from HMAC, which covers exact raw request text.
- Same request ID + changed hash: 409. Same request ID + same content: duplicate unless its recorded result was stale. New request ID + lower revision: stale. Equal revision + changed content: 409. Equal revision + equal content: duplicate. Higher revision: accepted.
- Accepted order snapshots upsert all supplied fields, remove omitted children (cards before payments before items), and retain server IDs/creation timestamps on updates. Empty arrays intentionally remove all children. Parent, children, and the order receipt either all commit or all roll back. Order `batch_code` and `shift_code` do not insert or delete batch and shift rows.
- Accepted batch snapshots upsert by `batch_code`, keep their own `source_revision` and `snapshot_hash`, and record receipts in `sync_master_requests`. The same request-id, revision, and hash rules apply. Restaurant shift end upserts `tbl_rpt_shift` by `shift_id`. The signed store code is stored as `store_id`. Identical content returns duplicate. Different content for the same `shift_id` overwrites the row. `request_id` is not stored. `Close` requires `shift_end`. The restaurant Shift End list keeps a row whose `business_date` is inside the selected dates. Detail reads that row by its report `id`.
- POS flags and totals are retained without deriving a new order state machine or reconciling money. No validation guarantees totals equal item sums, low-stock quantity is below threshold, or payment status matches flags.

## Retail snapshot contract

Sources: `src/lib/reporting/retail-snapshot.ts`, `retail-sync.ts`, `retail-columns.ts`, and `database/reporting/retail/001-tables.sql`.

- Restaurant ingestion is `POST /api/pos/reporting/restaurant/batch`, `/shift`, and `/orders`. Retail ingestion is `POST /api/pos/reporting/retail/shift`, `/day-end-report`, `/transaction-journal`, `/credit-card-transaction`, `/monthly-sales-tax`, `/invoice`, `/no-upc-detail`, and `/dashboard-day`. The registered `store_type` is the only selector. Restaurant routes reject `RETAIL`; retail routes reject `RESTAURANT`.
- Each retail report route is one `request_id` plus one object (`shift`, `day_end`, `transaction_journal`, `credit_card`, `monthly_sales_tax`, `invoice`, `no_upc_detail`, or `dashboard_day`). There is no `source_revision`. Identical stored content returns duplicate. Different content for the same POS id overwrites it. `dashboard_day` is the exception: a new `batch_id` is inserted, and every later call for that `batch_id` updates the row.
- `POST /api/pos/reporting/retail/shift` upserts `tbl_shift_end_report` by `shiftid`. Card columns are ordered `{label,value}` arrays. The retail Shift End read keeps a shift when its store-local start date is on or before the filter end and its end date is on or after the filter start. A null end stays included when the start date is on or before the filter end. `POST /api/pos/reporting/retail/day-end-report` upserts `tbl_day_end_report` by `batchid`. Day End, Week End, and Month End use the same overlap on `start_date_time` and `end_date_time`. Day End prints one stored batch. Week End and Month End add the matching batches into one Department Sales table, one sales-total card, one Sales Breakdown card, and one Tax Detail table. Counts and money are summed. Discount percent and sales share are recalculated from those totals. A tax rate stays only when every matching tax row has the same rate. `POST /api/pos/reporting/retail/transaction-journal` upserts `tbl_transaction_journal_report` by `transactionid`. The list keeps a row when the store-local date of `transaction_date_time` is between `from` and `to`. An optional `transaction_number` substring is case-insensitive. The list footer adds the visible amount strings. The eye view and print detail use the stored `lines`, `credit_card`, and `paid_by_amounts`. `POST /api/pos/reporting/retail/credit-card-transaction` upserts `tbl_creditcard_detail` by `transactionid`. `tender` is `credit`, `debit`, or `external`. `transaction_type` is required only for `external`. The list shows credit and debit rows whose store-local `card_datetime` is between `from` and `to`. View Details adds type, terminal, and brand totals from those rows, and fills External Pay from `external` rows. Counts are row counts. Amounts are added in cents. `POST /api/pos/reporting/retail/monthly-sales-tax` upserts `tbl_monthly_sales_tax` by `report_month`. `columns` is the ordered header list and `rows` is the aligned cell list. A row labeled `Total` is rejected. The screen adds one Total row by summing each money column in cents. `POST /api/pos/reporting/retail/invoice` upserts `tbl_invoice_report` by `invoiceid` and `invoice_type`, including `po_id`, `due_date`, `ispaid`, `vendorno`, `amount`, and `qty`. `qty` is nullable `numeric(18,2)` and is required on a new invoice request. The list keeps a row when the store-local date of `invoice_datetime` is between `from` and `to`, then applies the optional amount, type, supplier, and supplier-invoice filters. View, profit margin, cost variance, quantity variance, and the log read that same row. Profit footer strings are printed as stored. `POST /api/pos/reporting/retail/dashboard-day` inserts `tbl_dashboard_day` when `batch_id` is new and updates that row on every later call. Counts are exact integers. Inventory quantities are exact integers. Money is `numeric(18,2)`. The retail home page sums every batch whose `business_date` equals the selected date. A date with no rows shows zeros. The date defaults to today in the store timezone. Sales Detail lists `tbl_day_end_report` rows whose store-local `start_date_time` is that date. Each row reads `department_sales.total`: transactions from `trans`, quantity from `quantity`, gross from `total`, and net from `subTotal`. Sales Trend covers the seven store-local start dates ending on the selected date and adds `Gross Sales Amount` and `Net Sales Amount` from `sales_summary`. Invoices (Last 7 Days) lists `tbl_invoice_report` rows whose store-local `invoice_datetime` is in those same seven days. The row uses `invoice_no`, `supplier_name`, `qty`, and `amount`. Invoice Payment Reminder lists every invoice whose `po_id` is exactly `0`, with `due_date`, `supplier_name`, `vendorno`, and `amount`. `POST /api/pos/reporting/retail/no-upc-detail` upserts `tbl_noupc_detail` by `transaction_no`, `product_name`, and `transaction_datetime`. The list keeps a line when the store-local date of `transaction_datetime` is between `from` and `to`. The screen groups those lines by department and adds Discount, Subtotal, Tax, and Total Amount in cents. Sold quantity stays the exact string that was sent.
- Money on the shift, day-end, and journal rows stays the exact string the POS sent. Credit-card amounts are `numeric(14,2)` on this report and are not added into sales revenue.

## Calculations and date semantics

`read.ts`: orders use inclusive `business_date BETWEEN from AND to`. Totals separately count orders, sum order `total`, item `subtotal`, and payment `payment_amount`. Void/return rows are included as supplied; card attempts are excluded. Last sync is the latest accepted receipt for the store across all dates. Optional order detail does not filter the list or aggregate totals.

`transaction-read.ts`: dates are store-local boundaries on order `created_at` with an exclusive start of the day after `to`, handling DST. Detail by order code bypasses date/search filters. Each selected order contributes once:

| Value | Formula |
| --- | --- |
| Subtotal | Sum item `subtotal` |
| Tax | Sum item `tax_amt + tran_discount_tax + item_discount_tax` |
| Discount | Sum item `tran_discount + item_discount` |
| Gratuity / fees | Order `gratuity` / `fees` |
| Tips | Sum payment `tip_amount` |
| Total | Sum payment `total_amount - change_amount` |
| Sales | Sum transaction totals whose order `payment_status = 'PAID'` |
| Refunds | Absolute value of sum totals whose status is `RETURN` |
| Average | Average transaction total for `PAID` orders |

No additional void/capture filters are applied to those payment sums. Item/tender searches select whole orders; they do not restrict the items/payments subsequently totaled. Tender names concatenate uniquely. Cashier is a placeholder. Monetary API results remain decimal strings; transaction UI converts them to JavaScript numbers for display.

## Notifications

`pos-events.ts` creates SHIFT_END, DAY_END, LOW_STOCK, VOID_REFUND labels/targets; VOID_REFUND action accepts VOID or REFUND. `notification_preferences` opts in per user/store/type. Ingestion enforces active recipient identity and assignment. Retention is 90 days for inbox reads; read-all updates all ages. Cleanup runs only for newly accepted events, while duplicate events return before cleanup and push. Event time does not determine inbox ordering; database creation time does.
