"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { DeliveryAddress } from "@/lib/delivery";
import type {
  CustomerProfileDto,
  RecentUsualItemDto,
} from "@/lib/customer-repo";
import type { OrderRecord } from "@/lib/store";

interface CustomerAuthContextValue {
  customer: CustomerProfileDto | null;
  savedAddresses: DeliveryAddress[];
  orders: OrderRecord[];
  recentUsualItems: RecentUsualItemDto[];
  isLoading: boolean;
  refreshCustomer: () => Promise<void>;
  logoutCustomer: () => Promise<void>;
}

const CustomerAuthContext = createContext<CustomerAuthContextValue>({
  customer: null,
  savedAddresses: [],
  orders: [],
  recentUsualItems: [],
  isLoading: true,
  refreshCustomer: async () => {},
  logoutCustomer: async () => {},
});

export function CustomerAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [customer, setCustomer] = useState<CustomerProfileDto | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [recentUsualItems, setRecentUsualItems] = useState<
    RecentUsualItemDto[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);

  const refreshCustomer = useCallback(async () => {
    try {
      const res = await fetch("/api/customer/auth", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setCustomer(data.customer ?? null);
      setSavedAddresses(data.savedAddresses ?? []);
      setOrders(data.orders ?? []);
      setRecentUsualItems(data.recentUsualItems ?? []);
    } catch {
      // Ignore transient network errors
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomer();
  }, [refreshCustomer]);

  const logoutCustomer = async () => {
    await fetch("/api/customer/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "LOGOUT" }),
    });
    setCustomer(null);
    setSavedAddresses([]);
    setOrders([]);
    setRecentUsualItems([]);
  };

  return (
    <CustomerAuthContext.Provider
      value={{
        customer,
        savedAddresses,
        orders,
        recentUsualItems,
        isLoading,
        refreshCustomer,
        logoutCustomer,
      }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

export function useCustomerAuth() {
  return useContext(CustomerAuthContext);
}
