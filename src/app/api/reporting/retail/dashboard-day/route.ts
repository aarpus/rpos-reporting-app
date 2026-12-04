import { withDb } from "@/lib/db";
import { parseDashboardDate, readRetailDashboardDay, resolveRetailDashboardScope } from "@/lib/reporting/retail-dashboard-day";
import { readDashboardSales, readDashboardTrend } from "@/lib/reporting/retail-day-end";
import { readDashboardInvoices, readDashboardReminders } from "@/lib/reporting/retail-invoice";
import { ReportingError } from "@/lib/reporting/snapshot";
import { getRequestUser, normalizeStoreCode } from "@/lib/store-access";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const user = await getRequestUser();
    if (!user)
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    const params = new URL(request.url).searchParams;
    const storeCode = normalizeStoreCode(params.get("store_code"));
    if (!storeCode) throw new ReportingError("store_code is required.");
    const date = parseDashboardDate(params);
    const report = await withDb(async (db) => {
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      try {
        const scope = await resolveRetailDashboardScope(db, user, storeCode);
        const totals = await readRetailDashboardDay(db, scope, date);
        const sales = await readDashboardSales(db, scope, date);
        const trend = await readDashboardTrend(db, scope, date);
        const invoices = await readDashboardInvoices(db, scope, date);
        const reminders = await readDashboardReminders(db, scope);
        await db.query("COMMIT");
        return { storeCode: scope.storeCode, timezone: scope.timezone, date, totals, sales, trend, invoices, reminders };
      } catch (error) {
        await db.query("ROLLBACK");
        throw error;
      }
    });
    return Response.json(report, { headers });
  } catch (error) {
    if (error instanceof ReportingError)
      return Response.json({ error: error.message }, { status: error.status, headers });
    console.error("Reporting query failed", { code: (error as { code?: string }).code ?? "unknown" });
    return Response.json({ error: "Reporting is temporarily unavailable." }, { status: 503, headers });
  }
}
