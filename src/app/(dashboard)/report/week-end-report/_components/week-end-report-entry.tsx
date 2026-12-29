"use client";

import { useStore } from "@/components/store/store-provider";
import RestaurantWeekEndReport from "./restaurant-week-end-report";
import RetailWeekEndReport from "./retail-week-end-report";

export function WeekEndReportEntry() {
  const { selectedStore } = useStore();
  if (selectedStore?.storeType === "RETAIL") return <RetailWeekEndReport />;
  return <RestaurantWeekEndReport />;
}
