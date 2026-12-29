"use client";

import { useStore } from "@/components/store/store-provider";
import { useParams } from "next/navigation";
import RestaurantDayEndDetail from "./restaurant-day-end-detail";
import RetailDayEndDetail from "./retail-day-end-detail";

export function DayEndReportDetailEntry() {
  const params = useParams<{ id: string }>();
  const { selectedStore } = useStore();

  if (selectedStore?.storeType === "RETAIL") {
    return <RetailDayEndDetail id={params.id} />;
  }

  return <RestaurantDayEndDetail id={params.id} />;
}
