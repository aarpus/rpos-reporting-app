import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailShift } from "@/lib/reporting/retail-snapshot";
import { syncRetailShift } from "@/lib/reporting/retail-sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/shift Submit retail shift
 * @apiName PostRetailShift
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one shift to `tbl_shift_end_report` for a `RETAIL` store. The body is `{ request_id, shift }`. `request_id` is returned and is not stored. The same `shiftid` and content returns 200 `duplicate`. Changed content overwrites that id and returns 201 `accepted`. `shiftid`, `batch_number`, `shift`, and `employeeid` are positive integers sent as strings or numbers. `Close` requires `end_time`. `Open` may leave `end_time` null. Each card is an ordered array of `{ "label", "value" }` with at most 200 lines. Omitted cards are stored as `[]`. A restaurant store returns 403.
 *
 * @apiBody {String} request_id Response id, maximum 160 characters.
 * @apiBody {Object} shift Shift object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-shift-1",
 *   "shift": {
 *     "shiftid": "201",
 *     "stationname": "REG1",
 *     "batch_number": "5",
 *     "shift": "2",
 *     "start_time": "2026-10-27T04:05:00Z",
 *     "end_time": "2026-10-27T10:12:28Z",
 *     "status": "Close",
 *     "employeename": "Ada",
 *     "employeeid": "4",
 *     "totaltime": "06:07:28",
 *     "sale": [{ "label": "Beer", "value": "520.00" }],
 *     "taxes": [{ "label": "Total", "value": "46.80" }],
 *     "sale_breakdown": [{ "label": "Cash", "value": "351.85" }],
 *     "terminalcashstatus": [{ "label": "Opening Balance", "value": "23.23" }],
 *     "miscellaneous": [{ "label": "No Sale Hit Count", "value": "0" }],
 *     "terminalcashtransfer": []
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-shift-1",
 *   "shiftid": "201"
 * }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * {
 *   "status": "duplicate",
 *   "request_id": "example-retail-shift-1",
 *   "shiftid": "201"
 * }
 *
 * @apiErrorExample {json} 403
 * HTTP/1.1 403 Forbidden
 * {
 *   "error": "Retail reporting is not available for this store."
 * }
 *
 * @apiErrorExample {json} 401
 * HTTP/1.1 401 Unauthorized
 * {
 *   "error": "Invalid POS signature."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailShift(body);
    const result = await withDb((db) => syncRetailShift(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting shift sync failed");
  }
}
