import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailMonthlySalesTax, syncRetailMonthlySalesTax } from "@/lib/reporting/retail-monthly-sales-tax";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/monthly-sales-tax Submit retail monthly sales tax
 * @apiName PostRetailMonthlySalesTax
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one month to `tbl_monthly_sales_tax`. Upsert is by `report_month` (`YYYY-MM`). `columns` is the ordered header list and the first header is `Date`. Each `cells` list matches the header count. Money cells are two-decimal strings. A row whose first cell is `Total` is rejected. The screen adds the total row.
 *
 * @apiBody {String} request_id Response id.
 * @apiBody {Object} monthly_sales_tax Month object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-month-tax-2025-07",
 *   "monthly_sales_tax": {
 *     "report_month": "2025-07",
 *     "employee_name": "Acute User",
 *     "columns": ["Date", "Total Sales", "Net Sales", "Cash", "Sales Tax TaxableAmt", "Sales Tax TaxAmt"],
 *     "rows": [
 *       { "cells": ["07/01/2025", "148.25", "139.86", "0.00", "139.86", "8.39"], "emphasize": false },
 *       { "cells": ["GiftCard", "42.38", "42.38", "0.00", "0.00", "0.00"], "emphasize": true }
 *     ]
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-month-tax-2025-07",
 *   "report_month": "2025-07"
 * }
 *
 * @apiErrorExample {json} 400
 * HTTP/1.1 400 Bad Request
 * {
 *   "error": "Invalid monthly_sales_tax."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailMonthlySalesTax(body);
    const result = await withDb((db) => syncRetailMonthlySalesTax(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting monthly-sales-tax sync failed");
  }
}
