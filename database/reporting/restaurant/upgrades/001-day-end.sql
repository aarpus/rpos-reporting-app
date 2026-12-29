-- Existing restaurant stores only. New stores already get tbl_rpt_day_end from 001-tables.sql.
-- Also drops store_id, and the foreign and unique keys, from tbl_rpt_shift.
-- Safe to run more than once.

DO $$
DECLARE
  restaurant_schema text;
  constraint_name text;
BEGIN
  FOR restaurant_schema IN
    SELECT r.schema_name
    FROM public.store_reporting_schemas r
    JOIN public.stores s ON s.store_code = r.store_code
    WHERE s.store_type = 'RESTAURANT'
  LOOP
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS %I.tbl_rpt_day_end (
         id bigserial PRIMARY KEY,
         batch_id bigint,
         batch_code varchar(50) NOT NULL,
         status varchar(20),
         business_date date NOT NULL,
         batch_start timestamptz(6),
         batch_end timestamptz(6),
         terminal_name varchar(500),
         summary jsonb NOT NULL DEFAULT ''{}''::jsonb,
         department_sales jsonb NOT NULL DEFAULT ''[]''::jsonb,
         service_summary jsonb NOT NULL DEFAULT ''[]''::jsonb,
         tax_summary jsonb NOT NULL DEFAULT ''[]''::jsonb,
         tender_summary jsonb NOT NULL DEFAULT ''[]''::jsonb,
         tips_fees jsonb NOT NULL DEFAULT ''[]''::jsonb,
         card_summary jsonb NOT NULL DEFAULT ''[]''::jsonb,
         device_summary jsonb NOT NULL DEFAULT ''[]''::jsonb,
         cash_audit jsonb NOT NULL DEFAULT ''[]''::jsonb,
         rounding_adjustment jsonb NOT NULL DEFAULT ''[]''::jsonb,
         external_payment jsonb NOT NULL DEFAULT ''[]''::jsonb,
         gift_card_payment jsonb NOT NULL DEFAULT ''[]''::jsonb,
         gift_card_purchase jsonb NOT NULL DEFAULT ''[]''::jsonb,
         void_items jsonb NOT NULL DEFAULT ''[]''::jsonb,
         return_void_trans jsonb NOT NULL DEFAULT ''[]''::jsonb,
         discounts jsonb NOT NULL DEFAULT ''[]''::jsonb,
         employee_clock jsonb NOT NULL DEFAULT ''[]''::jsonb,
         menu_item_stock jsonb NOT NULL DEFAULT ''[]''::jsonb,
         created_at timestamptz(6) NOT NULL DEFAULT now()
       )',
      restaurant_schema
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS tbl_rpt_day_end_business_date_idx ON %I.tbl_rpt_day_end (business_date)',
      restaurant_schema
    );

    FOR constraint_name IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = restaurant_schema
        AND t.relname = 'tbl_rpt_shift'
        AND c.contype IN ('u', 'f')
    LOOP
      EXECUTE format(
        'ALTER TABLE %I.tbl_rpt_shift DROP CONSTRAINT IF EXISTS %I',
        restaurant_schema,
        constraint_name
      );
    END LOOP;

    EXECUTE format(
      'ALTER TABLE %I.tbl_rpt_shift DROP COLUMN IF EXISTS store_id',
      restaurant_schema
    );
  END LOOP;
END $$;
