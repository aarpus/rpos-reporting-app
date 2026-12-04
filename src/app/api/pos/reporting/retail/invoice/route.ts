import { withDb } from "@/lib/db";
import { reportingFailure } from "@/lib/reporting/http";
import { authenticateReportingPos } from "@/lib/reporting/pos-auth";
import { parseRetailInvoice, syncRetailInvoice } from "@/lib/reporting/retail-invoice";

export const runtime = "nodejs";

/**
 * @api {post} /api/pos/reporting/retail/invoice Submit retail invoice
 * @apiName PostRetailInvoice
 * @apiGroup POS retail
 * @apiVersion 1.0.0
 * @apiPermission pos
 * @apiUse PosAuth
 * @apiDescription Writes one invoice to `tbl_invoice_report`. Upsert is by `invoiceid` and `invoice_type` (`RC` or `OP`). Header amounts are two-decimal numbers and may be negative. `po_id` and `vendorno` are required strings of at most 100 characters. `due_date` is an ISO timestamp with an offset and is stored as UTC `timestamp`. `ispaid` is a boolean. `amount` and `qty` are `numeric(18,2)` and may be negative. `lines`, `profit_lines`, `cost_lines`, `qty_lines`, and `log` have at most 200 rows. Line money stays an exact string. `profit_totals` is stored as sent.
 *
 * @apiBody {String} request_id Response id.
 * @apiBody {Object} invoice Invoice object.
 *
 * @apiParamExample {json} Request
 * {
 *   "request_id": "example-retail-invoice-2",
 *   "invoice": {
 *     "invoiceid": "2",
 *     "invoice_type": "OP",
 *     "invoice_datetime": "2025-07-02T10:15:00Z",
 *     "delivery_datetime": "2025-07-02T10:15:00Z",
 *     "invoice_no": "123",
 *     "supplier_name": "Tobbaco",
 *     "supplier_invoice_no": "TB-900221",
 *     "status": "Unpaid",
 *     "employee_name": "Acute User",
 *     "discount": "5.00",
 *     "shipping": "0.00",
 *     "tax": "8.10",
 *     "deposit": "0.00",
 *     "total": "143.00",
 *     "po_id": "PO-123",
 *     "due_date": "2025-07-16T00:00:00Z",
 *     "ispaid": false,
 *     "vendorno": "V-TOB",
 *     "amount": "143.00",
 *     "qty": "13.00",
 *     "lines": [
 *       { "product_item_no": "5947", "product_name": "Salt Nic E-Juice", "supplier_item_no": "5947", "qty": "1U", "case_cost": "10.00", "total": "10.00" }
 *     ],
 *     "profit_lines": [
 *       { "product_no": "5947", "product_name": "Salt Nic E-Juice", "supplier_item_no": "5947", "inv_qty": "1U", "cost": "10.00", "unit_cost": "10.00", "ext_cost": "10.00", "unit_retail": "19.99", "case_retail": "19.99", "ext_retail": "19.99", "profit_amount": "9.99", "profit_percent": "49.97" }
 *     ],
 *     "profit_totals": { "ext_cost": "$10.00", "ext_retail": "$19.99", "profit_amount": "$9.99", "profit_percent": "49.97%" },
 *     "cost_lines": [
 *       { "product_item_no": "5947", "product_name": "Salt Nic E-Juice", "supplier_item_no": "5947", "new_cost": "9.995", "previous_cost": "10.00", "difference_amount": "-0.01", "difference_percent": "-0.05", "average_cost": "9.9975", "retail_price": "19.99" }
 *     ],
 *     "qty_lines": [
 *       { "product_item_no": "5947", "product_name": "Salt Nic E-Juice", "supplier_item_no": "5947", "ordered_qty": "0U", "received_qty": "1U", "difference": "-1U", "stock_in_hand": "1U" }
 *     ],
 *     "log": [
 *       { "date": "2025-07-02 10:15:00", "log": "[Final Invoice] InvoiceNo: TB-900221" }
 *     ]
 *   }
 * }
 *
 * @apiSuccessExample {json} 201 Accepted
 * HTTP/1.1 201 Created
 * {
 *   "status": "accepted",
 *   "request_id": "example-retail-invoice-2",
 *   "invoiceid": "2",
 *   "invoice_type": "OP"
 * }
 *
 * @apiErrorExample {json} 400
 * HTTP/1.1 400 Bad Request
 * {
 *   "error": "invoice_type must be RC or OP."
 * }
 */
export async function POST(request: Request) {
  try {
    const { scope, body } = await authenticateReportingPos(request, "RETAIL");
    const snapshot = parseRetailInvoice(body);
    const result = await withDb((db) => syncRetailInvoice(db, scope, snapshot));
    return Response.json(result, {
      status: result.status === "accepted" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return reportingFailure(error, "Retail reporting invoice sync failed");
  }
}
