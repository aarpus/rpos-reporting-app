"use client";

import type { StoreSummary } from "@/lib/store-access";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";

type StoreContextValue = {
  stores: StoreSummary[];
  selectedStore: StoreSummary | null;
  selectedStoreCode: string | null;
  isSwitching: boolean;
  selectStore: (
    storeCode: string,
    options?: { redirectToDashboard?: boolean },
  ) => Promise<boolean>;
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  stores,
  initialStoreCode,
  children,
}: {
  stores: StoreSummary[];
  initialStoreCode: string | null;
  children: ReactNode;
}) {
  const [selectedStoreCode, setSelectedStoreCode] = useState(initialStoreCode);
  const [isSwitching, setIsSwitching] = useState(false);
  const [pendingStoreName, setPendingStoreName] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!initialStoreCode) return;
    void fetch("/api/store-selection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeCode: initialStoreCode }),
    });
  }, [initialStoreCode]);

  useEffect(() => {
    const handler = () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    navigator.serviceWorker?.addEventListener("message", handler);
    return () =>
      navigator.serviceWorker?.removeEventListener("message", handler);
  }, [queryClient]);

  const selectedStore =
    stores.find((store) => store.storeCode === selectedStoreCode) ?? null;

  const selectStore = useCallback(
    async (storeCode: string, options?: { redirectToDashboard?: boolean }) => {
      if (storeCode === selectedStoreCode) return true;
      if (!stores.some((store) => store.storeCode === storeCode)) return false;
      const nextStore = stores.find((store) => store.storeCode === storeCode);
      setPendingStoreName(nextStore?.name ?? storeCode);
      setIsSwitching(true);
      let navigated = false;
      try {
        const response = await fetch("/api/store-selection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storeCode }),
        });
        if (!response.ok) throw new Error("Store selection failed");
        if (options?.redirectToDashboard !== false && pathname !== "/") {
          navigated = true;
          window.location.assign("/");
          return true;
        }
        setSelectedStoreCode(storeCode);
        await queryClient.invalidateQueries();
        router.refresh();
        return true;
      } catch {
        toast.error("Unable to switch store. Please try again.");
        return false;
      } finally {
        if (!navigated) {
          setIsSwitching(false);
          setPendingStoreName(null);
        }
      }
    },
    [pathname, queryClient, router, selectedStoreCode, stores],
  );

  const value = useMemo(
    () => ({
      stores,
      selectedStore,
      selectedStoreCode,
      isSwitching,
      selectStore,
    }),
    [stores, selectedStore, selectedStoreCode, isSwitching, selectStore],
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
      {isSwitching ? <StoreSwitchOverlay storeName={pendingStoreName} /> : null}
    </StoreContext.Provider>
  );
}

function StoreSwitchOverlay({ storeName }: { storeName: string | null }) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="store-switch-title"
      aria-describedby="store-switch-message"
      aria-busy="true"
    >
      <div className="w-full max-w-sm rounded-2xl bg-card-background px-6 py-8 text-center shadow-lg">
        <LuLoaderCircle className="mx-auto size-10 animate-spin text-primary-500" />
        <h2
          id="store-switch-title"
          className="mt-4 text-lg font-semibold text-text-primary"
        >
          Switching store
        </h2>
        <p
          id="store-switch-message"
          className="mt-2 text-sm text-text-tertiary"
        >
          Please wait. Opening the dashboard
          {storeName ? ` for ${storeName}` : ""}.
        </p>
      </div>
    </div>,
    document.body,
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside StoreProvider.");
  return context;
}
