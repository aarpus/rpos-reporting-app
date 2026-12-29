import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidTimeZone,
  parseStoreInput,
  parseStoreUpdate,
  parseUserIds,
} from "../src/lib/store-admin-validation.ts";

test("store input normalizes the code and trims editable fields", () => {
  assert.deepEqual(parseStoreInput({
    storeCode: " dt01 ",
    name: " Downtown Store ",
    timezone: " Asia/Kolkata ",
    storeType: "RESTAURANT",
  }), {
    data: { storeCode: "DT01", name: "Downtown Store", timezone: "Asia/Kolkata", storeType: "RESTAURANT" },
  });
  assert.equal(parseStoreInput({
    storeCode: "RT01",
    name: "Retail",
    timezone: "UTC",
    storeType: "RETAIL",
  }).data.storeType, "RETAIL");
});

test("store input rejects missing fields, oversized values, and invalid timezones", () => {
  assert.equal("error" in parseStoreInput({ storeCode: "", name: "Store", timezone: "UTC", storeType: "RESTAURANT" }), true);
  assert.equal("error" in parseStoreInput({ storeCode: "A".repeat(65), name: "Store", timezone: "UTC", storeType: "RESTAURANT" }), true);
  assert.equal("error" in parseStoreInput({ storeCode: "A", name: " ", timezone: "UTC", storeType: "RESTAURANT" }), true);
  assert.equal("error" in parseStoreInput({ storeCode: "A", name: "Store", timezone: "Moon/Base", storeType: "RESTAURANT" }), true);
  assert.equal("error" in parseStoreInput({ storeCode: "A", name: "Store", timezone: "UTC" }), true);
  assert.equal("error" in parseStoreInput({ storeCode: "A", name: "Store", timezone: "UTC", storeType: "WAREHOUSE" }), true);
  assert.equal(isValidTimeZone("UTC"), true);
});

test("store update accepts supported fields and rejects empty updates", () => {
  assert.deepEqual(parseStoreUpdate({ name: " Airport ", active: false }), {
    data: { name: "Airport", active: false },
  });
  assert.equal("error" in parseStoreUpdate({}), true);
  assert.equal("error" in parseStoreUpdate({ active: "yes" }), true);
  assert.equal("error" in parseStoreUpdate({ name: "Airport", storeType: "RETAIL" }), true);
});

test("access user IDs are positive integers and are deduplicated", () => {
  assert.deepEqual(parseUserIds({ userIds: [1, "2", 1] }), { data: [1, 2] });
  assert.equal("error" in parseUserIds({ userIds: [0] }), true);
  assert.equal("error" in parseUserIds({ userIds: ["abc"] }), true);
  assert.equal("error" in parseUserIds({}), true);
});


const contact = { address: "12 Main St", city: "Boston", state: "MA", zipcode: "02108", phone: "+1 (617) 555-0100", fax: "001-617-555-0101" };

test("store contact fields trim text, preserve formatting, and allow clearing", () => {
  const padded = Object.fromEntries(Object.entries(contact).map(([key, value]) => [key, ` ${value} `]));
  assert.deepEqual(parseStoreUpdate(padded), { data: contact });
  const created = parseStoreInput({ storeCode: "A", name: "Store", timezone: "UTC", storeType: "RETAIL", ...padded });
  for (const field of Object.keys(contact)) assert.equal(created.data[field], contact[field]);
  assert.deepEqual(parseStoreUpdate({ phone: " " }), { data: { phone: "" } });
  assert.deepEqual(parseStoreUpdate({ active: false }), { data: { active: false } });
});

test("store contact fields reject nontext and oversized values on create and edit", () => {
  const base = { storeCode: "A", name: "Store", timezone: "UTC", storeType: "RESTAURANT" };
  for (const [field, limit] of Object.entries({ address: 500, city: 120, state: 120, zipcode: 20, phone: 40, fax: 40 })) {
    for (const value of [null, 123, {}, "x".repeat(limit + 1)]) {
      assert.ok(parseStoreInput({ ...base, [field]: value }).error);
      assert.ok(parseStoreUpdate({ [field]: value }).error);
    }
    assert.equal(parseStoreUpdate({ [field]: "x".repeat(limit) }).data[field].length, limit);
  }
});
