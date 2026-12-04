import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailTransactionJournal, syncRetailTransactionJournal } from "@/lib/reporting/retail-transaction-journal";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/transaction-journal Submit retail transaction journal
 * @apiName PostRetailTransactionJournal
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one journal row to `tbl_transaction_journal_report`. Upsert is by `transactionid`. `transaction_number` is the displayed code and is not the upsert key. Amounts are exact strings. Send one object per request.
 *
 * @apiBody {String} request_id Response id.
 * @apiBody {Object} transaction_journal Journal object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-journal-301",
 *   "transaction_journal": {
 *     "transactionid": "301",
 *     "transaction_date_time": "2026-10-27T10:20:00Z",
 *     "stationname": "W22",
 *     "transaction_number": "ACFG866202",
 *     "qty": "1.00",
 *     "discount": "0.00",
 *     "sub_total": "19.99",
 *     "tax": "1.20",
 *     "deposit": "0.00",
 *     "total": "21.19",
 *     "paid_by": "Card",
 *     "cashier": "111",
 *     "lines": {
 *       "rows": [
 *         {
 *           "quantity": "1",
 *           "itemNo": "7726",
 *           "productName": "Example item",
 *           "retail": "19.99",
 *           "discount": "0.00",
 *           "amount": "19.99",
 *           "tax": "1.20",
 *           "deposit": "0.00",
 *           "total": "21.19"
 *         }
 *       ],
 *       "total": { "retail": "19.99", "discount": "0.00", "amount": "19.99", "tax": "1.20", "deposit": "0.00", "total": "21.19" }
 *     },
 *     "credit_card": [{ "label": "Auth Code", "value": "123456" }],
 *     "paid_by_amounts": [
 *       { "label": "Cash", "value": "0.00" },
 *       { "label": "Card", "value": "21.19" }
 *     ]
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-journal-301",
 *   "transactionid": "301"
 * }
 *
 * @apiErrorExample {json} 400
 * HTTP/1.1 400 Bad Request
 * {
 *   "error": "Invalid JSON body."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailTransactionJournal(body);
    const result = await withDb((db) => syncRetailTransactionJournal(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting transaction-journal sync failed");
  }
}
