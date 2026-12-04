import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailDayEnd, syncRetailDayEnd } from "@/lib/reporting/retail-day-end";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/day-end-report Submit retail day end
 * @apiName PostRetailDayEnd
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one day-end batch to `tbl_day_end_report`. Upsert is by `batchid`. This route does not write `tbl_batch`. `Close` requires `end_date_time`. `Open` may leave it null. There is no separate week or month body.
 *
 * @apiBody {String} request_id Response id.
 * @apiBody {Object} day_end Day-end object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-day-end-5",
 *   "day_end": {
 *     "batchid": "5",
 *     "batch_number": "5",
 *     "start_date_time": "2026-10-27T04:00:00Z",
 *     "end_date_time": "2026-10-27T23:05:00Z",
 *     "status": "Close",
 *     "employeename": "Ada",
 *     "department_sales": {
 *       "rows": [
 *         {
 *           "trans": "12",
 *           "name": "Beer",
 *           "quantity": "18",
 *           "discountAmount": "4.00",
 *           "discountPercent": "0.76",
 *           "subTotal": "520.00",
 *           "tax": "46.80",
 *           "total": "566.80",
 *           "share": "61.20"
 *         }
 *       ],
 *       "total": {
 *         "trans": "",
 *         "name": "Total",
 *         "quantity": "18",
 *         "discountAmount": "4.00",
 *         "discountPercent": "0.76",
 *         "subTotal": "520.00",
 *         "tax": "46.80",
 *         "total": "566.80",
 *         "share": "100.00"
 *       }
 *     },
 *     "sales_summary": [{ "label": "Net Sales Amount", "value": "520.00" }],
 *     "cash_status": [{ "label": "Opening Balance", "value": "200.00" }],
 *     "sales_breakdown": [{ "label": "Cash", "value": "351.85" }],
 *     "paid_out": { "rows": [{ "label": "Vendor", "value": "15.00" }], "total": "15.00" },
 *     "paid_in": { "rows": [], "total": "0.00" },
 *     "tax_detail": {
 *       "rows": [
 *         { "name": "State", "quantity": "18", "rate": "9.00", "taxable": "520.00", "tax": "46.80", "share": "100.00" }
 *       ],
 *       "total": { "name": "Total", "quantity": "18", "rate": "", "taxable": "520.00", "tax": "46.80", "share": "100.00" }
 *     },
 *     "cash_acceptor": [
 *       { "name": "REG1", "openingRecycler": "80.00", "closingRecycler": "120.00", "openingCashbox": "120.00", "closingCashbox": "431.85" }
 *     ],
 *     "employee_status": [
 *       { "name": "Ada", "clockIn": "2026-10-27 04:00:00", "clockOut": "2026-10-27 23:05:00", "total": "19:05:00" }
 *     ],
 *     "miscellaneous": [
 *       { "terminal": "REG1", "noSale": "1", "voidCount": "0", "voidAmount": "0.00", "returnCount": "0", "returnDeposit": "0.00", "returnTax": "0.00", "returnAmount": "0.00" }
 *     ],
 *     "promotion_summary": [
 *       { "name": "Happy Hour", "count": "2", "quantity": "2", "beforeSale": "24.00", "discount": "4.00", "afterSale": "20.00" }
 *     ]
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-day-end-5",
 *   "batchid": "5"
 * }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * {
 *   "status": "duplicate",
 *   "request_id": "example-retail-day-end-5",
 *   "batchid": "5"
 * }
 *
 * @apiErrorExample {json} 401
 * HTTP/1.1 401 Unauthorized
 * {
 *   "error": "Invalid or expired POS authentication headers."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailDayEnd(body);
    const result = await withDb((db) => syncRetailDayEnd(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting day-end-report sync failed");
  }
}
