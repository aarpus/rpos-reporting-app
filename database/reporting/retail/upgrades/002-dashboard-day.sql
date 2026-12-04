-- Existing retail stores only. New stores already get this table from 001-tables.sql.
-- Safe to run more than once.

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
      'CREATE TABLE IF NOT EXISTS %I."tbl_dashboard_day" (
         "id" bigserial PRIMARY KEY NOT NULL,
         "batch_id" bigint NOT NULL,
         "business_date" date NOT NULL,
         "totaltransactions" bigint NOT NULL DEFAULT 0,
         "grosssale" numeric(18,2) NOT NULL DEFAULT 0,
         "netsale" numeric(18,2) NOT NULL DEFAULT 0,
         "voiditems" bigint NOT NULL DEFAULT 0,
         "discardtransactions" bigint NOT NULL DEFAULT 0,
         "holdtransactions" bigint NOT NULL DEFAULT 0,
         "holdsale" numeric(18,2) NOT NULL DEFAULT 0,
         "pendingpo" bigint NOT NULL DEFAULT 0,
         "openinvoices" bigint NOT NULL DEFAULT 0,
         "totalinventorycase" numeric(18,0) NOT NULL DEFAULT 0,
         "totalinventoryunit" numeric(18,0) NOT NULL DEFAULT 0,
         "inventoryvalue" numeric(18,2) NOT NULL DEFAULT 0,
         "created_at" timestamptz(6) NOT NULL DEFAULT now()
       )',
      retail_schema
    );
  END LOOP;
END $$;
