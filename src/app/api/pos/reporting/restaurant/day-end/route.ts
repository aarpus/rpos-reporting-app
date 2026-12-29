import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRestaurantDayEnd } from "@/lib/reporting/restaurant-day-end-snapshot";
import { syncRestaurantDayEnd } from "@/lib/reporting/restaurant-day-end-sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/restaurant/day-end Submit restaurant day end
 * @apiName PostRestaurantDayEnd
 * @apiGroup POS restaurant
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one day-end row to `tbl_rpt_day_end` for a `RESTAURANT` store. The body is `{ request_id, day_end }`. `request_id` is returned and is not stored. The signed store selects the schema; the row has no `store_id`. The same `batch_id` and content returns 200 `duplicate`. Changed content overwrites that id and returns 201 `accepted`. `CLOSED` requires `batch_end`. `OPEN` may leave `batch_end` null. Money values are exact `numeric(18,2)` strings. Omitted JSON sections are stored empty. A retail store returns 403.
 *
 * @apiBody {String} request_id Response id, maximum 160 characters.
 * @apiBody {Object} day_end Day-end object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "restaurant-day-end-4",
 *   "day_end": {
 *     "batch_id": "4",
 *     "batch_code": "4",
 *     "status": "CLOSED",
 *     "business_date": "2026-09-10",
 *     "batch_start": "2026-09-10T13:40:00+05:30",
 *     "batch_end": "2026-09-10T14:54:00+05:30",
 *     "terminal_name": "MJ, MS27",
 *     "summary": {
 *       "user_name": "Marco JACK",
 *       "lines": [{ "label": "Net Sales", "value": "630.39", "kind": "money" }]
 *     }
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * {
 *   "status": "accepted",
 *   "request_id": "restaurant-day-end-4",
 *   "batch_id": "4"
 * }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * {
 *   "status": "duplicate",
 *   "request_id": "restaurant-day-end-4",
 *   "batch_id": "4"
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
    const snapshot = parseRestaurantDayEnd(body);
    const result = await withDb((db) => syncRestaurantDayEnd(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Reporting day-end sync failed");
  }
}
