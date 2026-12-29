import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRestaurantTransactionDetail } from "@/lib/reporting/restaurant-transaction-detail-snapshot";
import { syncRestaurantTransactionDetail } from "@/lib/reporting/restaurant-transaction-detail-sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/restaurant/transaction-detail Submit restaurant transaction detail
 * @apiName PostRestaurantTransactionDetail
 * @apiGroup POS restaurant
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one ticket to `tbl_rpt_transaction_detail` for a `RESTAURANT` store. The body is `{ request_id, transaction_detail }`. `request_id` is returned and is not stored. The signed store selects the schema; the row has no `store_id`. The same `transaction_id` and content returns 200 `duplicate`. Changed content overwrites that id and returns 201 `accepted`. Items and payments are stored on the same row. Money is an exact `numeric(18,2)` string. A retail store returns 403.
 *
 * @apiBody {String} request_id Response id, maximum 160 characters.
 * @apiBody {Object} transaction_detail One transaction.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "restaurant-transaction-1",
 *   "transaction_detail": {
 *     "transaction_id": "1001",
 *     "business_date": "2026-09-22",
 *     "transacted_at": "2026-09-22T16:54:00+05:30",
 *     "check_no": "12",
 *     "subtotal": "42.00",
 *     "tax": "3.36",
 *     "discount": "0.00",
 *     "gratuity": "0.00",
 *     "fees": "0.00",
 *     "tips": "5.00",
 *     "total": "50.36",
 *     "paid_by": "Visa",
 *     "terminal_name": "REG1",
 *     "cashier_name": "Acute POS",
 *     "trans_type": "PAID",
 *     "credit_card": "411111******1111",
 *     "department_code": "FOOD",
 *     "department_name": "Food",
 *     "items": [{ "id": "1", "name": "Burger", "sku": "B01", "qty": "1", "amount": "42.00" }],
 *     "payments": [{ "id": "1", "method": "Visa", "amount": "50.36" }]
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * { "status": "accepted", "request_id": "restaurant-transaction-1", "transaction_id": "1001" }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * { "status": "duplicate", "request_id": "restaurant-transaction-1", "transaction_id": "1001" }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request);
    const snapshot = parseRestaurantTransactionDetail(body);
    const result = await withDb((db) => syncRestaurantTransactionDetail(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Reporting transaction detail sync failed");
  }
}
