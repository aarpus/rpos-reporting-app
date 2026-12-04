import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseSnapshot } from "@/lib/reporting/snapshot";
import { syncOrderSnapshot } from "@/lib/reporting/sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/restaurant/orders Submit restaurant order
 * @apiName PostRestaurantOrder
 * @apiGroup POS restaurant
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Upserts one complete order snapshot for a `RESTAURANT` store. Registered reporting version must be 1. The body limit is 1,000,000 UTF-8 bytes. `request_id` is at most 160 characters and `source_revision` is a positive bigint. Each child array has at most 2,000 rows. Omitted children are deleted. `batch_code` and `shift_code` are text references; create the batch and shift through their own routes. Card attempt rows are stored and are not payment revenue. A new snapshot returns 201. The same request id and content returns 200 `duplicate`. Changed content for an old revision returns 200 `stale`. A retail store returns 403.
 *
 * @apiBody {String} request_id Idempotency id.
 * @apiBody {String} source_revision Positive revision.
 * @apiBody {Object} order Order row. `store_code`, `order_code`, `business_date`, and `created_at` are required.
 * @apiBody {Object[]} items Item rows. An empty array clears items.
 * @apiBody {Object[]} payments Payment rows. An empty array clears payments.
 * @apiBody {Object[]} card_payments Card attempt rows. An empty array clears attempts.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-order-1-revision-1",
 *   "source_revision": "1",
 *   "order": {
 *     "store_code": "EXAMPLE",
 *     "order_id": 10001,
 *     "order_code": "ORDER-1",
 *     "order_number": "900001",
 *     "station_code": "POS-01",
 *     "shift_code": "SHIFT-AM",
 *     "batch_code": "BATCH-20261014",
 *     "order_status": "COMPLETED",
 *     "payment_status": "PAID",
 *     "employee_name": "Ada",
 *     "subtotal": "21.00",
 *     "tax": "1.05",
 *     "discount": "0.00",
 *     "total": "22.05",
 *     "paid_amount": "22.05",
 *     "balance_amount": "0.00",
 *     "is_void": false,
 *     "is_return": false,
 *     "business_date": "2026-10-14",
 *     "created_at": "2026-10-14T10:30:00Z"
 *   },
 *   "items": [
 *     {
 *       "store_code": "EXAMPLE",
 *       "order_code": "ORDER-1",
 *       "order_item_code": "ORDER-1-ITEM-1",
 *       "business_date": "2026-10-14",
 *       "item_name": "Coffee",
 *       "quantity": "1.00",
 *       "price": "21.00",
 *       "subtotal": "21.00",
 *       "tax_amt": "1.05",
 *       "created_at": "2026-10-14T10:30:00Z"
 *     }
 *   ],
 *   "payments": [
 *     {
 *       "store_code": "EXAMPLE",
 *       "payment_code": "ORDER-1-PAY-1",
 *       "order_code": "ORDER-1",
 *       "business_date": "2026-10-14",
 *       "station_name": "Front counter",
 *       "tender_code": "CASH",
 *       "tender_name": "Cash",
 *       "payment_amount": "22.05",
 *       "total_amount": "22.05",
 *       "payment_status": "CAPTURED",
 *       "created_on": "2026-10-14T10:30:00Z"
 *     }
 *   ],
 *   "card_payments": [
 *     {
 *       "store_code": "EXAMPLE",
 *       "card_payment_code": "ORDER-1-CARD-ATTEMPT",
 *       "payment_code": "ORDER-1-PAY-1",
 *       "order_code": "ORDER-1",
 *       "business_date": "2026-10-14",
 *       "tran_type": "SALE",
 *       "sale_amount": "22.05",
 *       "total_amount": "22.05",
 *       "response_code": "05",
 *       "response_text": "Declined attempt",
 *       "is_capture": false,
 *       "created_on": "2026-10-14T10:30:00Z"
 *     }
 *   ]
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * {
 *   "status": "accepted",
 *   "request_id": "example-order-1-revision-1",
 *   "source_revision": "1"
 * }
 *
 * @apiSuccessExample {json} 200 Duplicate
 * HTTP/1.1 200 OK
 * {
 *   "status": "duplicate",
 *   "request_id": "example-order-1-revision-1",
 *   "source_revision": "1"
 * }
 *
 * @apiErrorExample {json} 401
 * HTTP/1.1 401 Unauthorized
 * {
 *   "error": "Invalid POS signature."
 * }
 *
 * @apiErrorExample {json} 403
 * HTTP/1.1 403 Forbidden
 * {
 *   "error": "Restaurant reporting is not available for this store."
 * }
 *
 * @apiErrorExample {json} 409
 * HTTP/1.1 409 Conflict
 * {
 *   "error": "Snapshot conflicts with reporting record ownership or relationships."
 * }
 *
 * @apiErrorExample {json} 413
 * HTTP/1.1 413 Payload Too Large
 * {
 *   "error": "Snapshot exceeds 1 MB."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request);
    const snapshot = parseSnapshot(body, scope.storeCode);
    const result = await withDb((db) => syncOrderSnapshot(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Reporting snapshot failed");
  }
}
