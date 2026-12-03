"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  SeedModifier,
  SeedProduct,
  SeedVariant,
} from "@/prisma/seed-data";
import { type DeliveryAddress, getDeliveryZoneById } from "@/lib/delivery";
import { useCustomerAuth } from "./CustomerAuthProvider";

export type FulfillmentMode = "PICKUP" | "DELIVERY";
export type PickupType = "IN_STORE_PICKUP" | "CURBSIDE";
export type CheckoutChannel =
  | "DINE_IN"
  | "IN_STORE_PICKUP"
  | "CURBSIDE"
  | "DELIVERY";

export interface CustomerCartItem {
  id: string;
  product: SeedProduct;
  variant: SeedVariant;
  modifiers: SeedModifier[];
  quantity: number;
  notes: string;
}

interface CustomerCartContextValue {
  items: CustomerCartItem[];
  addItem: (item: Omit<CustomerCartItem, "id">) => void;
  updateQty: (id: string, delta: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  promoCode: string;
  setPromoCode: (code: string) => void;
  customerName: string;
  setCustomerName: (name: string) => void;
  customerPhone: string;
  setCustomerPhone: (phone: string) => void;
  checkoutChannel: CheckoutChannel;
  setCheckoutChannel: (channel: CheckoutChannel) => void;
  dineInTableCode: string;
  setDineInTableCode: (code: string) => void;
  fulfillmentMode: FulfillmentMode;
  setFulfillmentMode: (mode: FulfillmentMode) => void;
  pickupType: PickupType;
  setPickupType: (type: PickupType) => void;
  savedAddresses: DeliveryAddress[];
  selectedAddressId: string | null;
  selectedAddress: DeliveryAddress | null;
  selectAddress: (id: string) => void;
  addAddress: (
    addr: Omit<DeliveryAddress, "id">
  ) => Promise<DeliveryAddress | null>;
  updateAddress: (
    id: string,
    patch: Partial<Omit<DeliveryAddress, "id">>
  ) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  addressModalOpen: boolean;
  setAddressModalOpen: (open: boolean) => void;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  totalCount: number;
  itemsSubtotal: number;
}

const STORAGE_KEY = "pagers_customer_cart_v1";
const COORDS_STORAGE_KEY = "pagers_address_coords_v1";

function isLegacyHardcodedAddress(addr: Partial<DeliveryAddress>): boolean {
  return (
    addr?.id === "addr-default-lagro" ||
    (typeof addr?.streetAddress === "string" &&
      addr.streetAddress.includes("Torino St."))
  );
}

const CustomerCartContext = createContext<CustomerCartContextValue>({
  items: [],
  addItem: () => {},
  updateQty: () => {},
  removeItem: () => {},
  clearCart: () => {},
  promoCode: "",
  setPromoCode: () => {},
  customerName: "",
  setCustomerName: () => {},
  customerPhone: "",
  setCustomerPhone: () => {},
  checkoutChannel: "IN_STORE_PICKUP",
  setCheckoutChannel: () => {},
  dineInTableCode: "",
  setDineInTableCode: () => {},
  fulfillmentMode: "PICKUP",
  setFulfillmentMode: () => {},
  pickupType: "IN_STORE_PICKUP",
  setPickupType: () => {},
  savedAddresses: [],
  selectedAddressId: null,
  selectedAddress: null,
  selectAddress: () => {},
  addAddress: async () => null,
  updateAddress: async () => {},
  deleteAddress: async () => {},
  addressModalOpen: false,
  setAddressModalOpen: () => {},
  cartDrawerOpen: false,
  setCartDrawerOpen: () => {},
  totalCount: 0,
  itemsSubtotal: 0,
});

export function CustomerCartProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    customer,
    savedAddresses: accountAddresses,
    refreshCustomer,
  } = useCustomerAuth();

  const [items, setItems] = useState<CustomerCartItem[]>([]);
  const [promoCode, setPromoCode] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [checkoutChannel, setCheckoutChannelState] =
    useState<CheckoutChannel>("IN_STORE_PICKUP");
  const [dineInTableCode, setDineInTableCode] = useState("");
  const [guestAddresses, setGuestAddresses] = useState<DeliveryAddress[]>([]);
  const [addressCoordsMap, setAddressCoordsMap] = useState<
    Record<string, { lat: number; lng: number }>
  >({});
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null
  );
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) setItems(parsed.items);
        if (typeof parsed.promoCode === "string") setPromoCode(parsed.promoCode);
        if (typeof parsed.customerName === "string")
          setCustomerName(parsed.customerName);
        if (typeof parsed.customerPhone === "string")
          setCustomerPhone(parsed.customerPhone);
        if (
          parsed.checkoutChannel === "DINE_IN" ||
          parsed.checkoutChannel === "IN_STORE_PICKUP" ||
          parsed.checkoutChannel === "CURBSIDE" ||
          parsed.checkoutChannel === "DELIVERY"
        ) {
          setCheckoutChannelState(parsed.checkoutChannel);
        } else if (parsed.fulfillmentMode === "DELIVERY") {
          setCheckoutChannelState("DELIVERY");
        } else if (parsed.pickupType === "CURBSIDE") {
          setCheckoutChannelState("CURBSIDE");
        }
        if (typeof parsed.dineInTableCode === "string") {
          setDineInTableCode(parsed.dineInTableCode);
        }
        if (Array.isArray(parsed.savedAddresses)) {
          const cleaned = parsed.savedAddresses.filter(
            (a: DeliveryAddress) => a && !isLegacyHardcodedAddress(a)
          );
          setGuestAddresses(cleaned);
          if (
            typeof parsed.selectedAddressId === "string" &&
            cleaned.some(
              (a: DeliveryAddress) => a.id === parsed.selectedAddressId
            )
          ) {
            setSelectedAddressId(parsed.selectedAddressId);
          } else {
            setSelectedAddressId(cleaned[0]?.id ?? null);
          }
        }
      }
      const rawCoords = window.localStorage.getItem(COORDS_STORAGE_KEY);
      if (rawCoords) {
        const parsedCoords = JSON.parse(rawCoords);
        if (parsedCoords && typeof parsedCoords === "object") {
          setAddressCoordsMap(parsedCoords);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  // Pre-fill profile and address selection when authenticated customer loads
  useEffect(() => {
    if (!customer) return;
    if (!customerName.trim() && customer.name) {
      setCustomerName(customer.name);
    }
    if (!customerPhone.trim() && customer.phone) {
      setCustomerPhone(customer.phone);
    }
  }, [customer, customerName, customerPhone]);

  const persistAddressCoords = (
    id: string,
    lat: number | undefined,
    lng: number | undefined
  ) => {
    if (typeof lat !== "number" || typeof lng !== "number") return;
    setAddressCoordsMap((prev) => {
      const next = { ...prev, [id]: { lat, lng } };
      try {
        window.localStorage.setItem(COORDS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const savedAddresses = useMemo(() => {
    const base = customer ? accountAddresses : guestAddresses;
    return base.map((a) => {
      const stored = addressCoordsMap[a.id];
      const zone = getDeliveryZoneById(a.zoneId);
      return {
        ...a,
        lat: a.lat ?? stored?.lat ?? zone.lat,
        lng: a.lng ?? stored?.lng ?? zone.lng,
      };
    });
  }, [customer, accountAddresses, guestAddresses, addressCoordsMap]);

  useEffect(() => {
    if (savedAddresses.length > 0) {
      if (
        !selectedAddressId ||
        !savedAddresses.some((a) => a.id === selectedAddressId)
      ) {
        setSelectedAddressId(savedAddresses[0].id);
      }
    } else if (customer) {
      setSelectedAddressId(null);
    }
  }, [savedAddresses, selectedAddressId, customer]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          items,
          promoCode,
          customerName,
          customerPhone,
          checkoutChannel,
          dineInTableCode,
          fulfillmentMode:
            checkoutChannel === "DELIVERY" ? "DELIVERY" : "PICKUP",
          pickupType:
            checkoutChannel === "CURBSIDE" ? "CURBSIDE" : "IN_STORE_PICKUP",
          savedAddresses: guestAddresses,
          selectedAddressId,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    items,
    promoCode,
    customerName,
    customerPhone,
    checkoutChannel,
    dineInTableCode,
    guestAddresses,
    selectedAddressId,
    hydrated,
  ]);

  const setCheckoutChannel = (channel: CheckoutChannel) => {
    setCheckoutChannelState(channel);
  };

  const fulfillmentMode: FulfillmentMode =
    checkoutChannel === "DELIVERY" ? "DELIVERY" : "PICKUP";

  const setFulfillmentMode = (mode: FulfillmentMode) => {
    if (mode === "DELIVERY") {
      setCheckoutChannelState("DELIVERY");
    } else if (checkoutChannel === "DELIVERY") {
      setCheckoutChannelState("IN_STORE_PICKUP");
    }
  };

  const pickupType: PickupType =
    checkoutChannel === "CURBSIDE" ? "CURBSIDE" : "IN_STORE_PICKUP";

  const setPickupType = (type: PickupType) => {
    setCheckoutChannelState(type);
  };

  const addItem = (item: Omit<CustomerCartItem, "id">) => {
    setItems((prev) => [
      ...prev,
      {
        ...item,
        id: `wc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    ]);
  };

  const updateQty = (id: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((c) => c.id !== id));
  };

  const clearCart = () => {
    setItems([]);
  };

  const selectAddress = (id: string) => {
    setSelectedAddressId(id);
  };

  const addAddress = async (
    addr: Omit<DeliveryAddress, "id">
  ): Promise<DeliveryAddress | null> => {
    const zone = getDeliveryZoneById(addr.zoneId);
    if (customer) {
      const res = await fetch("/api/customer/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...addr,
          zoneId: zone.id,
          isDefault: accountAddresses.length === 0,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.address?.id) {
          persistAddressCoords(
            data.address.id,
            addr.lat ?? zone.lat,
            addr.lng ?? zone.lng
          );
        }
        await refreshCustomer();
        if (data.address?.id) setSelectedAddressId(data.address.id);
        return data.address
          ? {
              ...data.address,
              lat: addr.lat ?? zone.lat,
              lng: addr.lng ?? zone.lng,
            }
          : null;
      }
      return null;
    }

    const created: DeliveryAddress = {
      ...addr,
      zoneId: zone.id,
      barangayZone: addr.barangayZone || zone.name,
      lat: addr.lat ?? zone.lat,
      lng: addr.lng ?? zone.lng,
      id: `addr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    persistAddressCoords(created.id, created.lat, created.lng);
    setGuestAddresses((prev) => [created, ...prev]);
    setSelectedAddressId(created.id);
    if (created.contactPhone && !customerPhone) {
      setCustomerPhone(created.contactPhone);
    }
    return created;
  };

  const updateAddress = async (
    id: string,
    patch: Partial<Omit<DeliveryAddress, "id">>
  ) => {
    if (typeof patch.lat === "number" && typeof patch.lng === "number") {
      persistAddressCoords(id, patch.lat, patch.lng);
    } else if (patch.zoneId) {
      const z = getDeliveryZoneById(patch.zoneId);
      persistAddressCoords(id, z.lat, z.lng);
    }
    if (customer) {
      const res = await fetch("/api/customer/addresses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      if (res.ok) {
        await refreshCustomer();
      }
      return;
    }

    setGuestAddresses((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const nextZone = getDeliveryZoneById(patch.zoneId ?? a.zoneId);
        return {
          ...a,
          ...patch,
          zoneId: nextZone.id,
          barangayZone:
            patch.zoneId !== undefined ? nextZone.name : a.barangayZone,
        };
      })
    );
  };

  const deleteAddress = async (id: string) => {
    if (customer) {
      const res = await fetch(
        `/api/customer/addresses?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await refreshCustomer();
      }
      return;
    }

    setGuestAddresses((prev) => {
      const next = prev.filter((a) => a.id !== id);
      if (selectedAddressId === id) {
        setSelectedAddressId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const selectedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) ??
    savedAddresses[0] ??
    null;

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const itemsSubtotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const modSum = item.modifiers.reduce((s, m) => s + m.priceDelta, 0);
        return sum + (item.variant.price + modSum) * item.quantity;
      }, 0),
    [items]
  );

  return (
    <CustomerCartContext.Provider
      value={{
        items,
        addItem,
        updateQty,
        removeItem,
        clearCart,
        promoCode,
        setPromoCode,
        customerName,
        setCustomerName,
        customerPhone,
        setCustomerPhone,
        checkoutChannel,
        setCheckoutChannel,
        dineInTableCode,
        setDineInTableCode,
        fulfillmentMode,
        setFulfillmentMode,
        pickupType,
        setPickupType,
        savedAddresses,
        selectedAddressId,
        selectedAddress,
        selectAddress,
        addAddress,
        updateAddress,
        deleteAddress,
        addressModalOpen,
        setAddressModalOpen,
        cartDrawerOpen,
        setCartDrawerOpen,
        totalCount,
        itemsSubtotal,
      }}
    >
      {children}
    </CustomerCartContext.Provider>
  );
}

export function useCustomerCart() {
  return useContext(CustomerCartContext);
}
