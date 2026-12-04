import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailDashboardDay, syncRetailDashboardDay } from "@/lib/reporting/retail-dashboard-day";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/dashboard-day Submit retail dashboard day
 * @apiName PostRetailDashboardDay
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one dashboard batch to `tbl_dashboard_day`. The only match is `batch_id`. A new `batch_id` inserts the row and returns 201 `accepted`. An existing `batch_id` updates that row and returns 200 `updated`, including when a later transaction changes the counts or amounts. This route does not return `duplicate`. `business_date` is `YYYY-MM-DD`. Counts are exact integers and may be negative. `totalinventorycase` and `totalinventoryunit` are exact integers (`numeric(18,0)`). Money is `numeric(18,2)` and may be negative.
 *
 * @apiBody {String} request_id Response id, maximum 160 characters.
 * @apiBody {Object} dashboard_day Dashboard batch object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-dashboard-day-2026-10-31",
 *   "dashboard_day": {
 *     "batch_id": "303",
 *     "business_date": "2026-10-31",
 *     "totaltransactions": "94",
 *     "grosssale": "2410.00",
 *     "netsale": "2264.40",
 *     "voiditems": "1",
 *     "discardtransactions": "0",
 *     "holdtransactions": "2",
 *     "holdsale": "36.50",
 *     "pendingpo": "3",
 *     "openinvoices": "1",
 *     "totalinventorycase": "118",
 *     "totalinventoryunit": "20790",
 *     "inventoryvalue": "18510.20"
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-dashboard-day-2026-10-31",
 *   "batch_id": "303"
 * }
 *
 * @apiSuccessExample {json} 200 Updated
 * HTTP/1.1 200 OK
 * {
 *   "status": "updated",
 *   "request_id": "example-retail-dashboard-day-2026-10-31",
 *   "batch_id": "303"
 * }
 *
 * @apiErrorExample {json} 400
 * HTTP/1.1 400 Bad Request
 * {
 *   "error": "Invalid business_date; use YYYY-MM-DD."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailDashboardDay(body);
    const result = await withDb((db) => syncRetailDashboardDay(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting dashboard day sync failed");
  }
}
