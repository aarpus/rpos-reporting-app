"use client";

import { useStore } from "@/components/store/store-provider";
import { Suspense } from "react";
import { ReportSkeleton } from "../../_components/report-skeleton";
import RetailInvoiceCostVariance from "./retail-invoice-cost-variance";

export function InvoiceCostVarianceEntry() {
  const { selectedStore } = useStore();
  if (selectedStore?.storeType !== "RETAIL") {
    return (
      <div className="px-4 py-6 text-sm text-text-secondary sm:px-6">
        Invoice Report is available for retail stores.
      </div>
    );
  }
  return (
    <Suspense
      fallback={<ReportSkeleton />}
    >
      <RetailInvoiceCostVariance />
    </Suspense>
  );
}
