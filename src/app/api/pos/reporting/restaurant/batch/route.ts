import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseBatchSnapshot } from "@/lib/reporting/snapshot";
import { syncBatchSnapshot } from "@/lib/reporting/sync";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/restaurant/batch Submit restaurant batch
 * @apiName PostRestaurantBatch
 * @apiGroup POS restaurant
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Upserts one batch for a `RESTAURANT` store. The upsert key is `batch_code`. Create the batch before any shift that references it. Receipts are stored separately from order receipts. Status codes match the order route.
 *
 * @apiBody {String} request_id Idempotency id.
 * @apiBody {String} source_revision Positive revision.
 * @apiBody {Object} batch Batch row.
 * @apiBody {String} batch.store_code Store code.
 * @apiBody {String} batch.batch_code Batch code.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-batch-1-revision-1",
 *   "source_revision": "1",
 *   "batch": {
 *     "store_code": "EXAMPLE",
 *     "batch_id": "9001",
 *     "batch_code": "BATCH-20261014",
 *     "batchstart": "2026-10-14T08:00:00Z",
 *     "batchend": null,
 *     "isactive": 1,
 *     "isbatchclose": 0,
 *     "is_delete": false
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * Cache-Control: no-store
 * {
 *   "status": "accepted",
 *   "request_id": "example-batch-1-revision-1",
 *   "source_revision": "1"
 * }
 *
 * @apiErrorExample {json} 401
 * HTTP/1.1 401 Unauthorized
 * {
 *   "error": "Invalid POS credential or unprovisioned store."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request);
    const snapshot = parseBatchSnapshot(body, scope.storeCode);
    const result = await withDb((db) => syncBatchSnapshot(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Reporting batch sync failed");
  }
}
