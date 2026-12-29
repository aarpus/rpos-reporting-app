import { withDb } from "@/lib/db";
import {
  parseRestaurantDayEndFilters,
  parseRestaurantDayEndId,
  readRestaurantDayEndDetail,
  readRestaurantDayEndList,
  resolveRestaurantReportingScope,
} from "@/lib/reporting/restaurant-day-end-read";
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
    const report = await withDb(async (db) => {
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      try {
        const scope = await resolveRestaurantReportingScope(db, user, storeCode);
        const id = params.get("id");
        if (id !== null) {
          const dayEnd = await readRestaurantDayEndDetail(db, scope, parseRestaurantDayEndId(id));
          if (!dayEnd) throw new ReportingError("Day end not found.", 404);
          await db.query("COMMIT");
          return { storeCode: scope.storeCode, timezone: scope.timezone, day_end: dayEnd };
        }
        const rows = await readRestaurantDayEndList(db, scope, parseRestaurantDayEndFilters(params));
        await db.query("COMMIT");
        return { storeCode: scope.storeCode, timezone: scope.timezone, rows };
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
