-- Existing restaurant stores only. New stores already get tbl_rpt_employee_clock from 001-tables.sql.
-- Safe to run more than once.

DO $$
DECLARE
  restaurant_schema text;
BEGIN
  FOR restaurant_schema IN
    SELECT r.schema_name
    FROM public.store_reporting_schemas r
    JOIN public.stores s ON s.store_code = r.store_code
    WHERE s.store_type = 'RESTAURANT'
  LOOP
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS %I.tbl_rpt_employee_clock (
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
         breaks jsonb NOT NULL DEFAULT ''[]''::jsonb,
         created_at timestamptz(6) NOT NULL DEFAULT now()
       )',
      restaurant_schema
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS tbl_rpt_employee_clock_business_date_idx ON %I.tbl_rpt_employee_clock (business_date)',
      restaurant_schema
    );
  END LOOP;
END $$;
