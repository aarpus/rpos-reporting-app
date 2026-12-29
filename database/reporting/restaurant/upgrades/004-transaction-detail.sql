-- Existing restaurant stores only. New stores already get tbl_rpt_transaction_detail from 001-tables.sql.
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
      'CREATE TABLE IF NOT EXISTS %I.tbl_rpt_transaction_detail (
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
         credit_card varchar(150) NOT NULL DEFAULT '''',
         department_code varchar(50) NOT NULL DEFAULT '''',
         department_name varchar(100) NOT NULL DEFAULT '''',
         items jsonb NOT NULL DEFAULT ''[]''::jsonb,
         payments jsonb NOT NULL DEFAULT ''[]''::jsonb,
         created_at timestamptz(6) NOT NULL DEFAULT now()
       )',
      restaurant_schema
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS tbl_rpt_transaction_detail_business_date_idx ON %I.tbl_rpt_transaction_detail (business_date)',
      restaurant_schema
    );
  END LOOP;
END $$;
