import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRestaurantShift } from "@/lib/reporting/restaurant-shift-snapshot";
import { syncRestaurantShift } from "@/lib/reporting/restaurant-shift-sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/restaurant/shift Submit restaurant shift
 * @apiName PostRestaurantShift
 * @apiGroup POS restaurant
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one shift-end row to `tbl_rpt_shift` for a `RESTAURANT` store. The body is `{ request_id, shift }`. `request_id` is returned and is not stored. The signed store selects the schema; the row has no `store_id`. The same `shift_id` and content returns 200 `duplicate`. Changed content overwrites that id and returns 201 `accepted`. `Close` requires `shift_end`. `Open` may leave `shift_end` null. Money values are exact `numeric(18,2)` strings. Omitted JSON sections are stored empty. A retail store returns 403.
 *
 * @apiBody {String} request_id Response id, maximum 160 characters.
 * @apiBody {Object} shift Shift-end object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-restaurant-shift-7",
 *   "shift": {
 *     "shift_id": "7",
 *     "shift_code": "Shift# 7",
 *     "station_code": "MS27",
 *     "station_name": "MS27",
 *     "business_date": "2026-09-10",
 *     "batchid": "9001",
 *     "batch_code": "BATCH-20260910",
 *     "shift_start": "2026-09-10T14:19:00+05:30",
 *     "shift_end": "2026-09-10T14:53:00+05:30",
 *     "status": "Close",
 *     "summary": {
 *       "user_name": "Acute POS",
 *       "lines": [{ "label": "Net Sales", "value": "228.96", "kind": "money" }]
 *     },
 *     "department_sales": [],
 *     "cash_audit": [],
 *     "card_payments": [],
 *     "return_void_trans": [],
 *     "discounts": [],
 *     "void_items": []
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * {
 *   "status": "accepted",
 *   "request_id": "example-restaurant-shift-7",
 *   "shift_id": "7"
 * }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * {
 *   "status": "duplicate",
 *   "request_id": "example-restaurant-shift-7",
 *   "shift_id": "7"
 * }
 *
 * @apiErrorExample {json} 403
 * HTTP/1.1 403 Forbidden
 * {
 *   "error": "Restaurant reporting is not available for this store."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request);
    const snapshot = parseRestaurantShift(body);
    const result = await withDb((db) => syncRestaurantShift(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Reporting shift sync failed");
  }
}
