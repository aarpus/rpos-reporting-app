# Cursor handover: start here

## What this project does

AcutePOS is a Next.js 16.3.4/React 19 reporting application for multiple POS stores. Auth.js credentials identify ADMIN/USER accounts. PostgreSQL public metadata records users, access, notifications and credentials. SQL-managed per-store schemas receive signed full order snapshots and serve live order/transaction reports. Cloudflare Workers/OpenNext/Hyperdrive is the configured deployment path. Other summary reports and home metrics remain prototypes.

This snapshot was verified against the **working tree on 2026-10-14**, including substantial existing uncommitted changes. Do not reset those changes. A live deployment/database was not inspected.

## Read in this order

1. Root `AGENTS.md` and this file.
2. [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md), [ARCHITECTURE.md](ARCHITECTURE.md), [APPLICATION_FLOW.md](APPLICATION_FLOW.md).
3. [KNOWN_ISSUES.md](KNOWN_ISSUES.md) and [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).
4. [ENV_SETUP.md](ENV_SETUP.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md).
5. [BUSINESS_LOGIC.md](BUSINESS_LOGIC.md), [AUTH_SECURITY.md](AUTH_SECURITY.md), [DEVELOPMENT_GUIDELINES.md](DEVELOPMENT_GUIDELINES.md), [DEPENDENCIES.md](DEPENDENCIES.md), [FOLDER_STRUCTURE.md](FOLDER_STRUCTURE.md).

## Navigation map

| Work | Source of truth |
| --- | --- |
| Authentication | `src/auth.ts`, `src/lib/password.mjs`, `src/app/auth/` |
| Permissions/store selection | `src/lib/store-access.ts`, `src/lib/admin-auth.ts`, `src/components/store/` |
| Layout/themes/shared UI | `src/app/layout.tsx`, `src/app/providers.tsx`, `src/components/layout/`, `src/components/tailgrids/core/`, `src/app/css/` |
| Store/user admin | `src/lib/store-admin.ts`, `src/lib/user-admin.ts`, corresponding validators, `/admin` pages and APIs |
| Snapshot validation/sync | `src/lib/reporting/{columns.json,snapshot.ts,sync.ts,pos-auth.ts}` |
| Report reads and UI | `src/lib/reporting/{read.ts,transaction-read.ts}`, `/report/orders`, `/report/transaction-detail` |
| Notifications/push | `src/lib/{pos-events.ts,push.ts,notification-types.ts}`, notification APIs/settings, `public/sw.js` |
| Schema/provisioning | `prisma/schema.prisma`, migration SQL, `database/reporting/`, `scripts/install-reporting.mjs` |
| Hosting | `wrangler.jsonc`, `open-next.config.ts`, `scripts/cloudflare.mjs` |
| Tests | `tests/*.test.mjs`; PGlite isolation, Node 24 native TS execution |
| API HTML docs | `docs/ai-handover/API_DOCUMENTATION.md` is the full contract. `@api` comments sit above POS route handlers. `npm run docs:api` regenerates `public/apidoc` for those POS groups only, served at `/apidoc` |

## Rules that must survive future edits

Never trust a client-provided schema or selected-store cookie for access. Recheck active user and store access in APIs; use registered schemas and bound SQL. Snapshots contain one complete order and all child arrays; omitted children are deleted, not retained. Preserve revision/idempotency behavior, locking and atomic rollback. Keep card attempts outside payment revenue. Preserve exact decimal strings at API boundaries and distinguish business-date order reports from store-local created-at transaction dates. USER management cannot grant ADMIN through submitted role fields.

## Current progress and blockers

Modal layout (2026-12-24): the shared dialog now has a fixed backdrop above the dashboard header and a viewport-bounded scrollable panel. Add/Edit Store were visually checked in Chrome, including Edit Store scrolling at 125% zoom and the timezone popover. Browser zoom was restored and no form was submitted.

Theme compatibility (2026-12-24): the root layout uses `src/components/theme-provider.tsx` to keep the next-themes bootstrap executable in server HTML and inert on client renders. This addresses the React 19 script warning without changing theme storage, data-theme CSS, or theme-toggle APIs.

Store contact details (2026-12-24): Add/Edit Store supports optional address, city, state, zipcode, phone, and fax. Apply the standalone additive SQL in `prisma/migrations/20261224000000_store_contact_fields/migration.sql` before using updated store administration. It has not been applied to a live database. Report usage is deferred to the next phase. Existing ID migration drift is unchanged.

Monthly sales tax validation fix (2026-12-01): grids may include `TaxName` text and four-decimal `TaxRate` columns. Money accepts extra trailing zeros without rounding and remains two-decimal strings. The screen leaves tax name/rate totals blank. Storage, month replacement, HMAC auth and store scope are unchanged; no database migration is needed.

Live order/transaction reports, store/user administration, POS ingestion, inbox/preferences and PWA push code exist. Restaurant Shift End reads `tbl_rpt_shift` after a business-date search. Restaurant day-end POS writes use `POST /api/pos/reporting/restaurant/day-end` and upsert `tbl_rpt_day_end` by `batch_id`. The restaurant Day End list reads `tbl_rpt_day_end` after a business-date search. The detail reads that row by its report `id`. Restaurant Week End reads the same rows for the selected week and shows one combined report. Restaurant Month End reads those rows for the selected calendar month and shows the same combined report. Restaurant employee clock POS writes use `POST /api/pos/reporting/restaurant/employee-clock` and upsert `tbl_rpt_employee_clock` by `clock_id`. The Employee Clock screen reads that table after a date search. The eye dialog uses the stored breaks. Restaurant transaction detail POS writes use `POST /api/pos/reporting/restaurant/transaction-detail` and upsert `tbl_rpt_transaction_detail` by `transaction_id`. The Transaction Detail screen reads that one table after a single-date or from-to search. The receipt uses the stored items and payments. Retail Shift End, Day-End, Transaction Journal, Credit Card Transaction, Invoice Report, and NoUPC Details open with today's single date applied in the store timezone. Retail Shift End reads `tbl_shift_end_report` after a date search. Retail Day End, Week End, and Month End read `tbl_day_end_report`. Retail Transaction Journal reads `tbl_transaction_journal_report`. Retail Credit Card Transaction reads `tbl_creditcard_detail`. Retail Monthly Sales and Tax reads `tbl_monthly_sales_tax`. Retail Invoice Report reads `tbl_invoice_report`. Retail NoUPC Details reads `tbl_noupc_detail`. Retail POS push routes are shift, day-end-report, transaction-journal, credit-card-transaction, monthly-sales-tax, invoice, no-upc-detail, and dashboard-day. Retail home summary tiles read `tbl_dashboard_day` for one business date. Sales Detail and Sales Trend on that page read `tbl_day_end_report` for the selected date. Invoices (Last 7 Days) reads `tbl_invoice_report`, including the nullable `qty` column. Invoice Payment Reminder reads the same table for rows whose `po_id` is `0`. The rest of Home, the other summary reports, and employee clock reports are sample/empty implementations. Consult status for the latest test and type-check results.

Most critical: current Prisma metadata IDs are integers, but tracked migrations still create UUID IDs without defaults. Do not recommend fresh production migration deployment as working until reconciled. Example environment files contain populated secret-like material; generate fresh secrets rather than copying those values. There is no source proxy despite stale README references. No durable push retry job or deployed environment verification exists.

## Open and continue in Cursor

1. Open Cursor, choose **File > Open Folder**, and select `E:\Ashwin\Nextjs\reporting_dashboard`. The folder must contain `package.json` and root `AGENTS.md`.
2. Read `git status --short` before making edits. Cursor project guidance is stored in `.cursor/rules/project-context.mdc` with `alwaysApply: true`; also explicitly ask the agent to read `AGENTS.md` and this handover.
3. Use Node 24 and npm. Review local environment privately; never paste real credentials into chat. Follow [ENV_SETUP.md](ENV_SETUP.md) and its database compatibility caveat before any database operation.
4. Start an initial read-only task with: **“Read AGENTS.md and docs/ai-handover/CURSOR_HANDOVER.md, inspect the related source and current git diff, summarize the relevant invariants and baseline issues, then implement only my requested change. Preserve API contracts, schemas and tenant isolation; ask before changing those. Report actual validation outcomes.”**
5. For ordinary local UI/source development use `npm run dev`; for checks use documented lint, TypeScript and test commands. Do not deploy, import data or repair schemas merely to clear a check.
6. Plan database-drift remediation and production verification as explicit follow-up tasks. Update the affected handover documents whenever behavior changes.

No private Codex memory, prior chat decisions or production observations are available here beyond files supplied in this workspace. State missing information instead of treating inferred business intent as approved requirements.
