import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { createStoreWithReporting } from "../src/lib/reporting/store-creation.ts";

test("store contact upgrade preserves existing data and creation saves contact fields atomically", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    CREATE TYPE "StoreType" AS ENUM ('RESTAURANT', 'RETAIL');
    CREATE TABLE public.stores (
      store_code text PRIMARY KEY, name text NOT NULL, timezone text NOT NULL,
      store_type "StoreType" NOT NULL, active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO public.stores (store_code, name, timezone, store_type)
      VALUES ('EXISTING', 'Existing Store', 'UTC', 'RESTAURANT');
    CREATE FUNCTION public.provision_store_reporting(text, text) RETURNS text LANGUAGE plpgsql AS $$
    BEGIN
      IF $1 = 'FAIL' THEN RAISE EXCEPTION 'Provisioning failed'; END IF;
      RETURN 'store_test';
    END; $$;
  `);
  const sql = await readFile(new URL("../prisma/migrations/20261224000000_store_contact_fields/migration.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
  const fields = { address: "12 Main St", city: "Boston", state: "MA", zipcode: "02108", phone: "+1 (617) 555-0100", fax: "001-617-555-0101" };
  const old = (await db.query("SELECT * FROM public.stores WHERE store_code = 'EXISTING'")).rows[0];
  assert.equal(old.name, "Existing Store");
  for (const field of Object.keys(fields)) assert.equal(old[field], "");
  const input = { storeCode: "NEW", name: "New Store", timezone: "UTC", storeType: "RESTAURANT", ...fields };
  const created = await createStoreWithReporting(db, input);
  const saved = (await db.query("SELECT * FROM public.stores WHERE store_code = 'NEW'")).rows[0];
  for (const field of Object.keys(fields)) {
    assert.equal(created[field], fields[field]);
    assert.equal(saved[field], fields[field]);
  }
  const blank = await createStoreWithReporting(db, { storeCode: "BLANK", name: "Blank", timezone: "UTC", storeType: "RETAIL" });
  for (const field of Object.keys(fields)) assert.equal(blank[field], "");
  await assert.rejects(createStoreWithReporting(db, { ...input, storeCode: "FAIL" }), /Provisioning failed/);
  assert.equal((await db.query("SELECT * FROM public.stores WHERE store_code = 'FAIL'")).rows.length, 0);
});
