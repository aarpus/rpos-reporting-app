-- Sample rows for tbl_rpt_day_end on restaurant stores that already exist.
-- Run database/reporting/restaurant/upgrades/001-day-end.sql first.
-- Skips a batch_code that is already in that schema. Safe to run more than once.

DO $$
DECLARE
  restaurant_schema text;
  sample jsonb := $json$[
  {
    "request_id": "restaurant-day-end-4",
    "day_end": {
      "batch_id": "4",
      "batch_code": "4",
      "status": "CLOSED",
      "business_date": "2026-09-10",
      "batch_start": "2026-09-10T13:40:00+05:30",
      "batch_end": "2026-09-10T14:54:00+05:30",
      "terminal_name": "MJ, MS27",
      "summary": {
        "user_name": "Marco JACK",
        "lines": [
          { "label": "Net Sales", "value": "630.39", "kind": "money" },
          { "label": "Total Tax", "value": "48.33", "kind": "money" },
          { "label": "Total Discounts", "value": "-55.94", "kind": "money" },
          { "label": "Total Tips", "value": "134.50", "kind": "money" },
          { "label": "Total Fees", "value": "59.04", "kind": "money" },
          { "label": "Gross Sales", "value": "678.72", "kind": "money" },
          { "label": "Total Refunds", "value": "-45.72", "kind": "money" },
          { "label": "Total Voids", "value": "-80.32", "kind": "money" },
          { "label": "Payments Received", "value": "787.65", "kind": "money" },
          { "label": "Transactions", "value": "31", "kind": "count" },
          { "label": "Total Working Hours", "value": "1:47", "kind": "text" }
        ]
      },
      "department_sales": [
        { "no": 1, "name": "Beer", "trans": 13, "qty": "34.00", "amount": "212.52", "discount": "-22.84", "discount_pct": "37.52", "subtotal": "189.68", "tax": "17.04", "total": "206.72", "sales_pct": "30.09" },
        { "no": 2, "name": "Beverages", "trans": 5, "qty": "24.00", "amount": "65.53", "discount": "-0.71", "discount_pct": "1.17", "subtotal": "64.82", "tax": "3.87", "total": "68.69", "sales_pct": "10.28" },
        { "no": 3, "name": "Food", "trans": 6, "qty": "16.00", "amount": "107.37", "discount": "-10.02", "discount_pct": "16.46", "subtotal": "97.35", "tax": "5.84", "total": "103.19", "sales_pct": "15.44" },
        { "no": 4, "name": "Gift Card", "trans": 0, "qty": "0.00", "amount": "0.00", "discount": "0.00", "discount_pct": "0.00", "subtotal": "0.00", "tax": "0.00", "total": "0.00", "sales_pct": "0.00" },
        { "no": 5, "name": "Liquor", "trans": 9, "qty": "41.00", "amount": "265.85", "discount": "-25.21", "discount_pct": "41.41", "subtotal": "240.64", "tax": "21.58", "total": "262.22", "sales_pct": "38.17" },
        { "no": 6, "name": "Misc", "trans": 5, "qty": "4.00", "amount": "40.00", "discount": "-2.10", "discount_pct": "3.45", "subtotal": "37.90", "tax": "0.00", "total": "37.90", "sales_pct": "6.01" }
      ],
      "service_summary": [
        { "no": 1, "name": "DINE-IN", "count": 17, "amount": "330.62" },
        { "no": 2, "name": "TO-GO", "count": 5, "amount": "132.59" },
        { "no": 3, "name": "DELIVERY", "count": 5, "amount": "228.06" }
      ],
      "tax_summary": [
        { "no": 1, "name": "Liquor Tax (9.00%)", "taxable": "430.32", "tax": "38.62" },
        { "no": 2, "name": "No Tax (0.00%)", "taxable": "37.90", "tax": "0.00" },
        { "no": 3, "name": "Sales Tax (6.00%)", "taxable": "162.17", "tax": "9.71" }
      ],
      "tender_summary": [
        { "no": 1, "name": "External Pay", "count": 6, "sale": "122.85", "return": "0.00", "void": "0.00", "net": "122.85" },
        { "no": 2, "name": "Gift Card", "count": 4, "sale": "68.03", "return": "0.00", "void": "0.00", "net": "68.03" },
        { "no": 3, "name": "Card", "count": 11, "sale": "363.29", "return": "-4.52", "void": "0.00", "net": "358.77" },
        { "no": 4, "name": "Cash", "count": 16, "sale": "279.20", "return": "-41.20", "void": "-80.32", "net": "238.00" }
      ],
      "tips_fees": [
        { "no": 1, "name": "Total Gratuity", "count": 14, "amount": "49.94" },
        { "no": 2, "name": "Non Cash Tips", "count": 11, "amount": "93.00" },
        { "no": 3, "name": "Cash Tips", "count": 5, "amount": "41.50" },
        { "no": 4, "name": "Non Cash Tips Withheld", "count": 0, "amount": "0.00" },
        { "no": 5, "name": "Gratuity Withheld", "count": 0, "amount": "0.00" }
      ],
      "card_summary": [
        { "no": 1, "name": "VISA", "count": 11, "sale": "358.77", "tip": "60.00", "total": "418.77" }
      ],
      "device_summary": [
        { "no": 1, "name": "Pay@table", "count": 11, "card_amount": "418.77", "surcharge": "10.90", "total": "429.67" }
      ],
      "cash_audit": [
        { "no": 1, "shift": 1, "employee": "Mahir", "open": "0.00", "sales": "145.95", "tip": "10.00", "close": "0.00", "total": "155.95", "cash_gratuity": "32.55", "non_cash_tip": "60.00", "cash_tip": "10.00", "non_cash_tip_withheld": "0.00", "gratuity_withheld": "0.00", "owed_to_rest": "53.40", "received": "102.55" },
        { "no": 2, "shift": 2, "employee": "Marco JACK", "open": "50.00", "sales": "92.05", "tip": "31.50", "close": "20.00", "total": "173.55", "cash_gratuity": "17.39", "non_cash_tip": "219.00", "cash_tip": "31.50", "non_cash_tip_withheld": "0.00", "gratuity_withheld": "0.00", "owed_to_rest": "-114.34", "received": "267.89" }
      ],
      "rounding_adjustment": [
        { "label": "# Cash Transactions (16)", "amount": "0.00" },
        { "label": "+ve Rounding Adj. Amount (0)", "amount": "0.07" },
        { "label": "-ve Rounding Adj. Amount (0)", "amount": "-0.12" }
      ],
      "external_payment": [
        { "no": 1, "type": "Expay", "count": 4, "amount": "65.33" },
        { "no": 2, "type": "External Pay", "count": 2, "amount": "57.52" }
      ],
      "gift_card_payment": [
        { "no": 1, "name": "****6G1", "count": 1, "amount": "25.90" },
        { "no": 2, "name": "****M11", "count": 1, "amount": "4.80" },
        { "no": 3, "name": "****M12", "count": 2, "amount": "46.33" }
      ],
      "gift_card_purchase": [],
      "void_items": [
        { "no": 1, "reason": "INCORRECT ITEM ORDERED", "count": 1, "employee": "Marco JACK", "shift": 7 },
        { "no": 2, "reason": "ITEM NOT AVAILABLE", "count": 1, "employee": "Marco JACK", "shift": 7 }
      ],
      "return_void_trans": [
        { "no": 1, "check": "2026", "type": "RETURN", "tender": "Cash", "amount": "-8.00", "by": "Mahir", "terminal": "MJ" },
        { "no": 2, "check": "2027", "type": "RETURN", "tender": "Cash", "amount": "-22.00", "by": "Mahir", "terminal": "MJ" },
        { "no": 3, "check": "2032", "type": "VOID", "tender": "Cash", "amount": "-17.60", "by": "Mahir", "terminal": "MJ" },
        { "no": 4, "check": "2034", "type": "VOID", "tender": "Cash", "amount": "-56.35", "by": "Mahir", "terminal": "MJ" },
        { "no": 5, "check": "3007", "type": "VOID", "tender": "Cash", "amount": "-1.70", "by": "Marco JACK", "terminal": "MS27" },
        { "no": 6, "check": "3017", "type": "RETURN", "tender": "Creditcard", "amount": "-4.52", "by": "Marco JACK", "terminal": "MS27" },
        { "no": 7, "check": "3019", "type": "RETURN", "tender": "Cash", "amount": "-11.20", "by": "Marco JACK", "terminal": "MS27" },
        { "no": 8, "check": "3035", "type": "VOID", "tender": "Cash", "amount": "-4.70", "by": "Marco JACK", "terminal": "MS27" }
      ],
      "discounts": [
        { "no": 1, "check": "2006", "name": "Custom Discount", "reason": "2 Percent dis", "before": "14.61", "amount": "-0.29", "after": "14.32" },
        { "no": 2, "check": "2015", "name": "Custom Discount", "reason": "Dis", "before": "25.71", "amount": "-5.40", "after": "20.31" },
        { "no": 3, "check": "3012", "name": "Custom Discount", "reason": "transc disc", "before": "72.21", "amount": "-7.94", "after": "64.27" },
        { "no": 4, "check": "2033", "name": "Custom Discount", "reason": "Ds discount", "before": "65.44", "amount": "-13.74", "after": "51.70" },
        { "no": 5, "check": "3031", "name": "Custom Discount", "reason": "TRANSC DISC", "before": "40.45", "amount": "-4.45", "after": "36.00" },
        { "no": 6, "check": "2002", "name": "Custom Discount", "reason": "Transction level discount", "before": "11.71", "amount": "-1.41", "after": "10.30" },
        { "no": 7, "check": "3019", "name": "Custom Discount", "reason": "transc disc", "before": "-10.38", "amount": "1.14", "after": "-9.24" },
        { "no": 8, "check": "2004", "name": "Custom Discount", "reason": "Tt", "before": "11.96", "amount": "-0.24", "after": "11.72" },
        { "no": 9, "check": "3001", "name": "Custom Discount", "reason": "TRANSC DISC", "before": "57.53", "amount": "-6.33", "after": "51.20" },
        { "no": 10, "check": "2014", "name": "Custom Discount", "reason": "Dis", "before": "10.94", "amount": "-0.22", "after": "10.72" },
        { "no": 11, "check": "2009", "name": "Custom Discount", "reason": "% 5 dis", "before": "26.88", "amount": "-1.34", "after": "25.54" },
        { "no": 12, "check": "3008", "name": "Custom Discount", "reason": "transc disc", "before": "62.47", "amount": "-15.61", "after": "46.86" },
        { "no": 13, "check": "2029", "name": "Custom Discount", "reason": "Test", "before": "16.48", "amount": "-1.98", "after": "14.50" },
        { "no": 14, "check": "3017", "name": "Custom Discount", "reason": "transc disc", "before": "-4.36", "amount": "1.09", "after": "-3.27" },
        { "no": 15, "check": "2002", "name": "Custom Discount", "reason": "Item level discount", "before": "3.67", "amount": "-0.37", "after": "3.30" },
        { "no": 16, "check": "3001", "name": "Custom Discount", "reason": "ITEM DISC", "before": "10.00", "amount": "-1.00", "after": "9.00" },
        { "no": 17, "check": "3008", "name": "Custom Discount", "reason": "itm diosc", "before": "7.28", "amount": "-0.80", "after": "6.48" },
        { "no": 18, "check": "3012", "name": "Custom Discount", "reason": "item dsic", "before": "13.65", "amount": "-1.50", "after": "12.15" },
        { "no": 19, "check": "3024", "name": "Custom Discount", "reason": "ITEM DISC", "before": "4.47", "amount": "-0.49", "after": "3.98" }
      ],
      "employee_clock": [
        { "no": 1, "employee": "Mahir", "trans": 20, "role": "Owner", "clock_in": "10-09-2026 13:40", "clock_out": "10-09-2026 14:54", "break_hours": "00:00", "work_hours": "1:13", "total_sale": "401.43" },
        { "no": 2, "employee": "Marco JACK", "trans": 7, "role": "Owner", "clock_in": "10-09-2026 14:19", "clock_out": "10-09-2026 14:53", "break_hours": "00:00", "work_hours": "0:34", "total_sale": "228.96" }
      ],
      "menu_item_stock": []
    }
  },
  {
    "request_id": "restaurant-day-end-290",
    "day_end": {
      "batch_id": "290",
      "batch_code": "290",
      "status": "CLOSED",
      "business_date": "2026-09-21",
      "batch_start": "2026-09-21T11:05:00+05:30",
      "batch_end": "2026-09-21T15:28:00+05:30",
      "terminal_name": "REG1, REG2",
      "summary": {
        "user_name": "Mahir",
        "lines": [
          { "label": "Net Sales", "value": "410.20", "kind": "money" },
          { "label": "Total Tax", "value": "28.40", "kind": "money" },
          { "label": "Gross Sales", "value": "438.60", "kind": "money" },
          { "label": "Transactions", "value": "18", "kind": "count" },
          { "label": "Total Working Hours", "value": "4:23", "kind": "text" }
        ]
      },
      "department_sales": [
        { "no": 1, "name": "Food", "trans": 8, "qty": "14.00", "amount": "180.00", "discount": "-8.00", "discount_pct": "20.00", "subtotal": "172.00", "tax": "10.32", "total": "182.32", "sales_pct": "41.93" },
        { "no": 2, "name": "Liquor", "trans": 10, "qty": "22.00", "amount": "250.20", "discount": "-12.00", "discount_pct": "80.00", "subtotal": "238.20", "tax": "18.08", "total": "256.28", "sales_pct": "58.07" }
      ],
      "service_summary": [
        { "no": 1, "name": "DINE-IN", "count": 12, "amount": "280.20" },
        { "no": 2, "name": "TO-GO", "count": 6, "amount": "130.00" }
      ],
      "tax_summary": [
        { "no": 1, "name": "Sales Tax (6.00%)", "taxable": "410.20", "tax": "28.40" }
      ],
      "tender_summary": [
        { "no": 1, "name": "Card", "count": 8, "sale": "250.00", "return": "0.00", "void": "0.00", "net": "250.00" },
        { "no": 2, "name": "Cash", "count": 10, "sale": "188.60", "return": "0.00", "void": "0.00", "net": "188.60" }
      ],
      "tips_fees": [
        { "no": 1, "name": "Cash Tips", "count": 4, "amount": "22.00" }
      ],
      "card_summary": [
        { "no": 1, "name": "VISA", "count": 5, "sale": "160.00", "tip": "18.00", "total": "178.00" },
        { "no": 2, "name": "MASTERCARD", "count": 3, "sale": "90.00", "tip": "8.00", "total": "98.00" }
      ],
      "device_summary": [
        { "no": 1, "name": "REG1", "count": 8, "card_amount": "276.00", "surcharge": "4.50", "total": "280.50" }
      ],
      "cash_audit": [
        { "no": 1, "shift": 1, "employee": "Mahir", "open": "100.00", "sales": "188.60", "tip": "22.00", "close": "80.00", "total": "230.60", "cash_gratuity": "10.00", "non_cash_tip": "26.00", "cash_tip": "22.00", "non_cash_tip_withheld": "0.00", "gratuity_withheld": "0.00", "owed_to_rest": "20.00", "received": "210.60" }
      ],
      "rounding_adjustment": [
        { "label": "+ve Rounding Adj. Amount (1)", "amount": "0.05" }
      ],
      "external_payment": [],
      "gift_card_payment": [],
      "gift_card_purchase": [],
      "void_items": [],
      "return_void_trans": [],
      "discounts": [
        { "no": 1, "check": "4101", "name": "Custom Discount", "reason": "Happy hour", "before": "40.00", "amount": "-8.00", "after": "32.00" }
      ],
      "employee_clock": [
        { "no": 1, "employee": "Mahir", "trans": 18, "role": "Owner", "clock_in": "21-09-2026 11:05", "clock_out": "21-09-2026 15:28", "break_hours": "00:00", "work_hours": "4:23", "total_sale": "410.20" }
      ],
      "menu_item_stock": []
    }
  },
  {
    "request_id": "restaurant-day-end-291",
    "day_end": {
      "batch_id": "291",
      "batch_code": "291",
      "status": "CLOSED",
      "business_date": "2026-09-21",
      "batch_start": "2026-09-21T15:28:00+05:30",
      "batch_end": "2026-09-21T16:17:00+05:30",
      "terminal_name": "REG2, REG3",
      "summary": {
        "user_name": "Marco JACK",
        "lines": [
          { "label": "Net Sales", "value": "96.40", "kind": "money" },
          { "label": "Total Tax", "value": "6.75", "kind": "money" },
          { "label": "Gross Sales", "value": "103.15", "kind": "money" },
          { "label": "Transactions", "value": "6", "kind": "count" }
        ]
      },
      "department_sales": [
        { "no": 1, "name": "Beer", "trans": 4, "qty": "8.00", "amount": "64.00", "discount": "-4.00", "discount_pct": "100.00", "subtotal": "60.00", "tax": "4.20", "total": "64.20", "sales_pct": "62.24" },
        { "no": 2, "name": "Food", "trans": 2, "qty": "3.00", "amount": "40.40", "discount": "0.00", "discount_pct": "0.00", "subtotal": "40.40", "tax": "2.55", "total": "42.95", "sales_pct": "37.76" }
      ],
      "service_summary": [
        { "no": 1, "name": "DINE-IN", "count": 4, "amount": "70.40" },
        { "no": 2, "name": "DELIVERY", "count": 2, "amount": "26.00" }
      ],
      "tax_summary": [
        { "no": 1, "name": "Sales Tax (6.00%)", "taxable": "96.40", "tax": "6.75" }
      ],
      "tender_summary": [
        { "no": 1, "name": "Cash", "count": 6, "sale": "103.15", "return": "0.00", "void": "0.00", "net": "103.15" }
      ],
      "tips_fees": [
        { "no": 1, "name": "Cash Tips", "count": 2, "amount": "8.00" }
      ],
      "card_summary": [],
      "device_summary": [],
      "cash_audit": [
        { "no": 1, "shift": 2, "employee": "Marco JACK", "open": "80.00", "sales": "103.15", "tip": "8.00", "close": "40.00", "total": "151.15", "cash_gratuity": "0.00", "non_cash_tip": "0.00", "cash_tip": "8.00", "non_cash_tip_withheld": "0.00", "gratuity_withheld": "0.00", "owed_to_rest": "48.00", "received": "103.15" }
      ],
      "rounding_adjustment": [],
      "external_payment": [],
      "gift_card_payment": [],
      "gift_card_purchase": [],
      "void_items": [
        { "no": 1, "reason": "CUSTOMER CHANGED MIND", "count": 1, "employee": "Marco JACK", "shift": 2 }
      ],
      "return_void_trans": [
        { "no": 1, "check": "5102", "type": "VOID", "tender": "Cash", "amount": "-6.50", "by": "Marco JACK", "terminal": "REG2" }
      ],
      "discounts": [],
      "employee_clock": [
        { "no": 1, "employee": "Marco JACK", "trans": 6, "role": "Server", "clock_in": "21-09-2026 15:28", "clock_out": "21-09-2026 16:17", "break_hours": "00:00", "work_hours": "0:49", "total_sale": "96.40" }
      ],
      "menu_item_stock": []
    }
  },
  {
    "request_id": "restaurant-day-end-292",
    "day_end": {
      "batch_id": "292",
      "batch_code": "292",
      "status": "CLOSED",
      "business_date": "2026-09-21",
      "batch_start": "2026-09-21T16:17:00+05:30",
      "batch_end": "2026-09-21T16:59:00+05:30",
      "terminal_name": "REG1, REG4",
      "summary": {
        "user_name": "Ada",
        "lines": [
          { "label": "Net Sales", "value": "154.00", "kind": "money" },
          { "label": "Total Tax", "value": "11.10", "kind": "money" },
          { "label": "Gross Sales", "value": "165.10", "kind": "money" },
          { "label": "Transactions", "value": "9", "kind": "count" }
        ]
      },
      "department_sales": [
        { "no": 1, "name": "Beverages", "trans": 5, "qty": "11.00", "amount": "44.00", "discount": "0.00", "discount_pct": "0.00", "subtotal": "44.00", "tax": "2.64", "total": "46.64", "sales_pct": "28.57" },
        { "no": 2, "name": "Liquor", "trans": 4, "qty": "9.00", "amount": "110.00", "discount": "0.00", "discount_pct": "0.00", "subtotal": "110.00", "tax": "8.46", "total": "118.46", "sales_pct": "71.43" }
      ],
      "service_summary": [
        { "no": 1, "name": "TO-GO", "count": 9, "amount": "154.00" }
      ],
      "tax_summary": [
        { "no": 1, "name": "Liquor Tax (9.00%)", "taxable": "110.00", "tax": "8.46" },
        { "no": 2, "name": "Sales Tax (6.00%)", "taxable": "44.00", "tax": "2.64" }
      ],
      "tender_summary": [
        { "no": 1, "name": "Card", "count": 7, "sale": "140.10", "return": "0.00", "void": "0.00", "net": "140.10" },
        { "no": 2, "name": "Gift Card", "count": 2, "sale": "25.00", "return": "0.00", "void": "0.00", "net": "25.00" }
      ],
      "tips_fees": [
        { "no": 1, "name": "Non Cash Tips", "count": 5, "amount": "16.00" }
      ],
      "card_summary": [
        { "no": 1, "name": "VISA", "count": 7, "sale": "140.10", "tip": "16.00", "total": "156.10" }
      ],
      "device_summary": [
        { "no": 1, "name": "REG4", "count": 7, "card_amount": "156.10", "surcharge": "2.00", "total": "158.10" }
      ],
      "cash_audit": [],
      "rounding_adjustment": [],
      "external_payment": [],
      "gift_card_payment": [
        { "no": 1, "name": "****A22", "count": 2, "amount": "25.00" }
      ],
      "gift_card_purchase": [
        { "no": 1, "name": "****A22", "count": 1, "amount": "50.00" }
      ],
      "void_items": [],
      "return_void_trans": [],
      "discounts": [],
      "employee_clock": [
        { "no": 1, "employee": "Ada", "trans": 9, "role": "Cashier", "clock_in": "21-09-2026 16:17", "clock_out": "21-09-2026 16:59", "break_hours": "00:00", "work_hours": "0:42", "total_sale": "154.00" }
      ],
      "menu_item_stock": [
        { "no": 1, "name": "House Lager", "sku": "BEER-01", "on_hand": "18", "status": "In stock" },
        { "no": 2, "name": "Margherita Pizza", "sku": "FOOD-04", "on_hand": "0", "status": "Out of stock" }
      ]
    }
  },
  {
    "request_id": "restaurant-day-end-293",
    "day_end": {
      "batch_id": "293",
      "batch_code": "293",
      "status": "CLOSED",
      "business_date": "2026-09-21",
      "batch_start": "2026-09-21T16:59:00+05:30",
      "batch_end": "2026-09-21T18:01:00+05:30",
      "terminal_name": "REG1, REG2, REG3, REG4",
      "summary": {
        "user_name": "Acute POS",
        "lines": [
          { "label": "Net Sales", "value": "220.75", "kind": "money" },
          { "label": "Total Tax", "value": "15.20", "kind": "money" },
          { "label": "Total Discounts", "value": "-12.50", "kind": "money" },
          { "label": "Gross Sales", "value": "235.95", "kind": "money" },
          { "label": "Transactions", "value": "11", "kind": "count" },
          { "label": "Total Working Hours", "value": "1:02", "kind": "text" }
        ]
      },
      "department_sales": [
        { "no": 1, "name": "Food", "trans": 6, "qty": "10.00", "amount": "140.00", "discount": "-12.50", "discount_pct": "100.00", "subtotal": "127.50", "tax": "7.65", "total": "135.15", "sales_pct": "57.76" },
        { "no": 2, "name": "Beer", "trans": 5, "qty": "12.00", "amount": "93.25", "discount": "0.00", "discount_pct": "0.00", "subtotal": "93.25", "tax": "7.55", "total": "100.80", "sales_pct": "42.24" }
      ],
      "service_summary": [
        { "no": 1, "name": "DINE-IN", "count": 7, "amount": "160.75" },
        { "no": 2, "name": "DELIVERY", "count": 4, "amount": "60.00" }
      ],
      "tax_summary": [
        { "no": 1, "name": "Sales Tax (6.00%)", "taxable": "220.75", "tax": "15.20" }
      ],
      "tender_summary": [
        { "no": 1, "name": "Card", "count": 6, "sale": "150.95", "return": "0.00", "void": "0.00", "net": "150.95" },
        { "no": 2, "name": "Cash", "count": 4, "sale": "70.00", "return": "0.00", "void": "0.00", "net": "70.00" },
        { "no": 3, "name": "External Pay", "count": 1, "sale": "15.00", "return": "0.00", "void": "0.00", "net": "15.00" }
      ],
      "tips_fees": [
        { "no": 1, "name": "Total Gratuity", "count": 3, "amount": "18.00" }
      ],
      "card_summary": [
        { "no": 1, "name": "VISA", "count": 4, "sale": "110.95", "tip": "12.00", "total": "122.95" },
        { "no": 2, "name": "AMEX", "count": 2, "sale": "40.00", "tip": "6.00", "total": "46.00" }
      ],
      "device_summary": [
        { "no": 1, "name": "Pay@table", "count": 6, "card_amount": "168.95", "surcharge": "3.20", "total": "172.15" }
      ],
      "cash_audit": [
        { "no": 1, "shift": 3, "employee": "Ada", "open": "40.00", "sales": "70.00", "tip": "6.00", "close": "20.00", "total": "96.00", "cash_gratuity": "6.00", "non_cash_tip": "18.00", "cash_tip": "6.00", "non_cash_tip_withheld": "0.00", "gratuity_withheld": "0.00", "owed_to_rest": "14.00", "received": "82.00" }
      ],
      "rounding_adjustment": [
        { "label": "-ve Rounding Adj. Amount (1)", "amount": "-0.05" }
      ],
      "external_payment": [
        { "no": 1, "type": "External Pay", "count": 1, "amount": "15.00" }
      ],
      "gift_card_payment": [],
      "gift_card_purchase": [],
      "void_items": [],
      "return_void_trans": [],
      "discounts": [
        { "no": 1, "check": "6208", "name": "Custom Discount", "reason": "Manager", "before": "50.00", "amount": "-12.50", "after": "37.50" }
      ],
      "employee_clock": [
        { "no": 1, "employee": "Ada", "trans": 11, "role": "Cashier", "clock_in": "21-09-2026 16:59", "clock_out": "21-09-2026 18:01", "break_hours": "00:00", "work_hours": "1:02", "total_sale": "220.75" }
      ],
      "menu_item_stock": [
        { "no": 1, "name": "Margherita Pizza", "sku": "FOOD-04", "on_hand": "4", "status": "Low" }
      ]
    }
  }
]$json$::jsonb;
  row_data jsonb;
BEGIN
  FOR restaurant_schema IN
    SELECT r.schema_name
    FROM public.store_reporting_schemas r
    JOIN public.stores s ON s.store_code = r.store_code
    WHERE s.store_type = 'RESTAURANT'
  LOOP
    FOR row_data IN SELECT value FROM jsonb_array_elements(sample)
    LOOP
      EXECUTE format($q$
        INSERT INTO %1$I.tbl_rpt_day_end (
          batch_id, batch_code, status, business_date, batch_start, batch_end, terminal_name,
          summary, department_sales, service_summary, tax_summary, tender_summary, tips_fees,
          card_summary, device_summary, cash_audit, rounding_adjustment, external_payment,
          gift_card_payment, gift_card_purchase, void_items, return_void_trans, discounts,
          employee_clock, menu_item_stock
        )
        SELECT
          ($1->>'batch_id')::bigint,
          $1->>'batch_code',
          $1->>'status',
          ($1->>'business_date')::date,
          NULLIF($1->>'batch_start', '')::timestamptz,
          NULLIF($1->>'batch_end', '')::timestamptz,
          $1->>'terminal_name',
          COALESCE($1->'summary', '{}'::jsonb),
          COALESCE($1->'department_sales', '[]'::jsonb),
          COALESCE($1->'service_summary', '[]'::jsonb),
          COALESCE($1->'tax_summary', '[]'::jsonb),
          COALESCE($1->'tender_summary', '[]'::jsonb),
          COALESCE($1->'tips_fees', '[]'::jsonb),
          COALESCE($1->'card_summary', '[]'::jsonb),
          COALESCE($1->'device_summary', '[]'::jsonb),
          COALESCE($1->'cash_audit', '[]'::jsonb),
          COALESCE($1->'rounding_adjustment', '[]'::jsonb),
          COALESCE($1->'external_payment', '[]'::jsonb),
          COALESCE($1->'gift_card_payment', '[]'::jsonb),
          COALESCE($1->'gift_card_purchase', '[]'::jsonb),
          COALESCE($1->'void_items', '[]'::jsonb),
          COALESCE($1->'return_void_trans', '[]'::jsonb),
          COALESCE($1->'discounts', '[]'::jsonb),
          COALESCE($1->'employee_clock', '[]'::jsonb),
          COALESCE($1->'menu_item_stock', '[]'::jsonb)
        WHERE NOT EXISTS (
          SELECT 1 FROM %1$I.tbl_rpt_day_end WHERE batch_code = $1->>'batch_code'
        )
      $q$, restaurant_schema)
      USING row_data->'day_end';
    END LOOP;
  END LOOP;
END $$;
