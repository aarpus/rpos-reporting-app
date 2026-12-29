"use client";

import { useStore } from "@/components/store/store-provider";
import { notFound, useParams } from "next/navigation";
import RetailShiftEndDetail from "./retail-shift-end-detail";
import ShiftEndReportView from "./shift-end-report";

export function ShiftReportDetailEntry() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { selectedStore } = useStore();

  if (!/^\d+$/.test(id)) notFound();
  if (selectedStore?.storeType === "RETAIL")
    return <RetailShiftEndDetail id={id} />;
  return <ShiftEndReportView id={id} />;
}
