-- Existing retail stores only. New stores already get qty from 001-tables.sql.
-- Nullable so current invoice rows and inserts keep working. Safe to run more than once.
-- numeric(18,2) is PostgreSQL DECIMAL(18,2).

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
      'ALTER TABLE %I."tbl_invoice_report" ADD COLUMN IF NOT EXISTS "qty" numeric(18,2)',
      retail_schema
    );
  END LOOP;
END $$;
