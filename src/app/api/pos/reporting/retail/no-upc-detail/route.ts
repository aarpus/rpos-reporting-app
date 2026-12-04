import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailNoUpc, syncRetailNoUpc } from "@/lib/reporting/retail-noupc";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/no-upc-detail Submit retail no-UPC detail
 * @apiName PostRetailNoUpc
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one no-UPC line to `tbl_noupc_detail`. Upsert is by `transaction_no`, `product_name`, and `transaction_datetime`. `sold_qty` is an exact number string and may be negative. Money is a two-decimal number and may be negative.
 *
 * @apiBody {String} request_id Response id.
 * @apiBody {Object} no_upc_detail Line object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-noupc-1",
 *   "no_upc_detail": {
 *     "department": "Coils-Pods",
 *     "transaction_no": "ACFG76570",
 *     "product_name": "Coils-Pods-NU @ $ 03.22",
 *     "sold_qty": "1",
 *     "retail_price": "3.22",
 *     "discount": "0.00",
 *     "subtotal": "3.22",
 *     "tax": "0.19",
 *     "total_amount": "3.41",
 *     "station_name": "W22",
 *     "transaction_datetime": "2025-07-07T05:07:04Z",
 *     "employee_user": "111"
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-noupc-1",
 *   "transaction_no": "ACFG76570"
 * }
 *
 * @apiErrorExample {json} 409
 * HTTP/1.1 409 Conflict
 * {
 *   "error": "This NoUPC line is already duplicated in this store."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailNoUpc(body);
    const result = await withDb((db) => syncRetailNoUpc(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting no-upc sync failed");
  }
}
