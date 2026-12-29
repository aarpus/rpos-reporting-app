import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRestaurantEmployeeClock } from "@/lib/reporting/restaurant-employee-clock-snapshot";
import { syncRestaurantEmployeeClock } from "@/lib/reporting/restaurant-employee-clock-sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/restaurant/employee-clock Submit restaurant employee clock
 * @apiName PostRestaurantEmployeeClock
 * @apiGroup POS restaurant
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one clock session to `tbl_rpt_employee_clock` for a `RESTAURANT` store. The body is `{ request_id, employee_clock }`. `request_id` is returned and is not stored. The signed store selects the schema; the row has no `store_id`. The same `clock_id` and content returns 200 `duplicate`. Changed content overwrites that id and returns 201 `accepted`. `CLOCK_IN` omits `clock_out`. `CLOCKED_OUT` requires `clock_out`. Times are `HH:MM`. `total_tip` is an exact `numeric(18,2)` string. A retail store returns 403.
 *
 * @apiBody {String} request_id Response id, maximum 160 characters.
 * @apiBody {Object} employee_clock One clock session.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "restaurant-employee-clock-1",
 *   "employee_clock": {
 *     "clock_id": "1",
 *     "business_date": "2026-09-22",
 *     "employee_name": "Acute POS",
 *     "status": "CLOCKED_OUT",
 *     "clock_in": "16:54",
 *     "clock_out": "17:06",
 *     "total_break": "00:00",
 *     "total_work": "00:11",
 *     "total_tip": "0.00",
 *     "breaks": []
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * {
 *   "status": "accepted",
 *   "request_id": "restaurant-employee-clock-1",
 *   "clock_id": "1"
 * }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * {
 *   "status": "duplicate",
 *   "request_id": "restaurant-employee-clock-1",
 *   "clock_id": "1"
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request);
    const snapshot = parseRestaurantEmployeeClock(body);
    const result = await withDb((db) => syncRestaurantEmployeeClock(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Reporting employee clock sync failed");
  }
}
