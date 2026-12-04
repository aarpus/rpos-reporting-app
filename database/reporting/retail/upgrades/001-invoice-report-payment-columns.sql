-- Existing retail stores only. New stores already get these columns from 001-tables.sql.
-- Columns are nullable so current invoice inserts keep working. Safe to run more than once.

DO $$
DECLARE
  retail_schema text;
BEGIN
  FOR retail_schema IN
    SELECT r.schema_name
    FROM public.store_reporting_schemas r
    JOIN public.stores s ON s.store_code = r.store_code
    WHERE s.store_type = 'RETAIL'
  LOOP
    EXECUTE format(
      'ALTER TABLE %I."tbl_invoice_report"
         ADD COLUMN IF NOT EXISTS "po_id" varchar,
         ADD COLUMN IF NOT EXISTS "due_date" timestamp,
         ADD COLUMN IF NOT EXISTS "ispaid" boolean,
         ADD COLUMN IF NOT EXISTS "vendorno" varchar,
         ADD COLUMN IF NOT EXISTS "amount" numeric(18,2)',
      retail_schema
    );
  END LOOP;
END $$;
