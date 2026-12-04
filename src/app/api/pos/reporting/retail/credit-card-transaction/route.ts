import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailCreditCard, syncRetailCreditCard } from "@/lib/reporting/retail-credit-card";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/credit-card-transaction Submit retail credit card transaction
 * @apiName PostRetailCreditCard
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one card row to `tbl_creditcard_detail`. Upsert is by `transactionid`. `tender` is `credit`, `debit`, or `external`. `transaction_type` is required only when `tender` is `external`. Amount is a two-decimal number and may be negative.
 *
 * @apiBody {String} request_id Response id.
 * @apiBody {Object} credit_card Card object.
 *
 * @apiParamExample {json} Debit
 * {
 *   "request_id": "example-retail-card-401",
 *   "credit_card": {
 *     "transactionid": "401",
 *     "card_datetime": "2026-10-27T14:45:34Z",
 *     "card_name": "VISA",
 *     "card_no": "***********4412",
 *     "cust_name": "",
 *     "result": "OK",
 *     "amount": "28.75",
 *     "exp_date": "12/28",
 *     "auth_code": "551902",
 *     "name_on_card": "",
 *     "station_name": "Tobbaco",
 *     "tender": "debit"
 *   }
 * }
 *
 * @apiParamExample {json} External pay
 * {
 *   "request_id": "example-retail-card-501",
 *   "credit_card": {
 *     "transactionid": "501",
 *     "card_datetime": "2026-10-28T11:15:22Z",
 *     "amount": "85.00",
 *     "station_name": "TOBBACO",
 *     "tender": "external",
 *     "transaction_type": "ExternalPay"
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-card-401",
 *   "transactionid": "401"
 * }
 *
 * @apiErrorExample {json} 400
 * HTTP/1.1 400 Bad Request
 * {
 *   "error": "transaction_type is required only for an external tender."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailCreditCard(body);
    const result = await withDb((db) => syncRetailCreditCard(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting credit-card sync failed");
  }
}
