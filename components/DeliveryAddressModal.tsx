"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Check,
  GraduationCap,
  Home,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  DELIVERY_ZONES,
  type DeliveryAddress,
  FREE_DELIVERY_THRESHOLD_PHP,
  getDeliveryZoneById,
  resolvePinDeliveryQuote,
} from "@/lib/delivery";
import { formatPhp } from "@/lib/ph-tax";
import { useCustomerCart } from "@/components/CustomerCartProvider";
import { LiveDeliveryMap } from "@/components/LiveDeliveryMap";

type AddressLabel = DeliveryAddress["label"];

const LABELS: {
  value: AddressLabel;
  display: string;
  icon: React.ReactNode;
}[] = [
  { value: "Home", display: "Home", icon: <Home className="w-3.5 h-3.5" /> },
  { value: "Work", display: "Work", icon: <Briefcase className="w-3.5 h-3.5" /> },
  {
    value: "School / Dorm",
    display: "School",
    icon: <GraduationCap className="w-3.5 h-3.5" />,
  },
  {
    value: "Other",
    display: "Choose from Map",
    icon: <MapPin className="w-3.5 h-3.5" />,
  },
];

export function DeliveryAddressModal() {
  const {
    addressModalOpen,
    setAddressModalOpen,
    savedAddresses,
    selectedAddressId,
    selectAddress,
    addAddress,
    updateAddress,
    deleteAddress,
    setCheckoutChannel,
    customerPhone,
  } = useCustomerCart();

  const [mode, setMode] = useState<"LIST" | "FORM">("LIST");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState<AddressLabel>("Home");
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [zoneId, setZoneId] = useState<string>(DELIVERY_ZONES[0].id);
  const [streetAddress, setStreetAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [riderInstructions, setRiderInstructions] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (addressModalOpen) {
      setEditingId(null);
      setFormError("");
      if (savedAddresses.length === 0) {
        setLabel("Home");
        setShowMapPicker(false);
        setPinCoords(null);
        setZoneId(DELIVERY_ZONES[0].id);
        setStreetAddress("");
        setLandmark("");
        setContactPhone(customerPhone || "");
        setRiderInstructions("");
        setMode("FORM");
      } else {
        setMode("LIST");
      }
    }
  }, [addressModalOpen, savedAddresses.length, customerPhone]);

  if (!addressModalOpen) return null;

  const openCreateForm = () => {
    setEditingId(null);
    setLabel("Home");
    setShowMapPicker(false);
    setPinCoords(null);
    setZoneId(DELIVERY_ZONES[0].id);
    setStreetAddress("");
    setLandmark("");
    setContactPhone(customerPhone || "");
    setRiderInstructions("");
    setFormError("");
    setMode("FORM");
  };

  const openEditForm = (addr: DeliveryAddress) => {
    setEditingId(addr.id);
    setLabel(addr.label);
    setShowMapPicker(addr.label === "Other" || Boolean(addr.lat && addr.lng));
    setPinCoords(
      addr.lat && addr.lng ? { lat: addr.lat, lng: addr.lng } : null
    );
    setZoneId(addr.zoneId);
    setStreetAddress(addr.streetAddress);
    setLandmark(addr.landmark || "");
    setContactPhone(addr.contactPhone || customerPhone || "");
    setRiderInstructions(addr.riderInstructions || "");
    setFormError("");
    setMode("FORM");
  };

  const handleSelectAddress = (id: string) => {
    selectAddress(id);
    setCheckoutChannel("DELIVERY");
    setAddressModalOpen(false);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (streetAddress.trim().length < 5) {
      setFormError(
        "Please enter your full street, house/unit #, and subdivision."
      );
      return;
    }
    if (contactPhone.trim().length < 7) {
      setFormError("Please enter a valid mobile number for the rider.");
      return;
    }

    setSaving(true);
    try {
      const zone = getDeliveryZoneById(zoneId);
      const finalLat = pinCoords?.lat ?? zone.lat;
      const finalLng = pinCoords?.lng ?? zone.lng;
      if (editingId) {
        await updateAddress(editingId, {
          label,
          zoneId: zone.id,
          barangayZone: zone.name,
          streetAddress: streetAddress.trim(),
          landmark: landmark.trim(),
          contactPhone: contactPhone.trim(),
          riderInstructions: riderInstructions.trim(),
          lat: finalLat,
          lng: finalLng,
        });
        selectAddress(editingId);
      } else {
        await addAddress({
          label,
          zoneId: zone.id,
          barangayZone: zone.name,
          streetAddress: streetAddress.trim(),
          landmark: landmark.trim(),
          contactPhone: contactPhone.trim(),
          riderInstructions: riderInstructions.trim(),
          lat: finalLat,
          lng: finalLng,
        });
      }

      setCheckoutChannel("DELIVERY");
      setAddressModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const selectedZonePreview = getDeliveryZoneById(zoneId);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Delivery Address Selector"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#F6F7FB] dark:bg-[#0B1020] border border-slate-200 dark:border-blue-400/15 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-white dark:bg-[#131B2E] border-b border-slate-200 dark:border-blue-400/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/15 text-[#2563EB] dark:text-[#F5B800] flex items-center justify-center">
              <Navigation className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-sans font-extrabold text-base text-[#0F172A] dark:text-[#F4F6FA] leading-tight">
                {mode === "LIST"
                  ? "Select Delivery Address"
                  : editingId
                  ? "Edit Delivery Address"
                  : "Enter Delivery Address"}
              </h2>
              <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                Dispatched from GV Square, Lagro · Free at{" "}
                {formatPhp(FREE_DELIVERY_THRESHOLD_PHP)}+
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAddressModalOpen(false)}
            className="w-9 h-9 rounded-full border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] flex items-center justify-center hover:border-[#2563EB] transition"
            aria-label="Close address modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === "LIST" ? (
          <div className="p-6 space-y-4 overflow-y-auto">
            <div className="space-y-2.5">
              {savedAddresses.map((addr) => {
                const isSelected = addr.id === selectedAddressId;
                const zone = getDeliveryZoneById(addr.zoneId);
                return (
                  <div
                    key={addr.id}
                    className={`rounded-2xl border p-4 bg-white dark:bg-[#131B2E] transition ${
                      isSelected
                        ? "border-[#2563EB] ring-1 ring-[#2563EB]"
                        : "border-slate-200 dark:border-blue-400/10 hover:border-[#2563EB]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectAddress(addr.id)}
                        className="flex-1 text-left space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#2563EB] text-white">
                            {LABELS.find((l) => l.value === addr.label)?.icon}
                            {addr.label}
                          </span>
                          <span className="text-xs font-bold text-[#2563EB] dark:text-[#F5B800]">
                            {zone.name}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#10B981]">
                              <Check className="w-3.5 h-3.5" /> Selected
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[#0F172A] dark:text-[#F4F6FA] leading-snug">
                          {addr.streetAddress}
                        </p>
                        {addr.landmark && (
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                            Landmark: {addr.landmark}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                          <span>{zone.distanceKm.toFixed(1)} km</span>
                          <span>· {zone.etaLabel}</span>
                          <span className="font-bold text-[#0F172A] dark:text-[#F5B800]">
                            · {formatPhp(zone.baseFeePhp)} fee
                          </span>
                          <span>· {addr.contactPhone}</span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditForm(addr)}
                          className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-[#080C18] text-[#64748B] dark:text-[#94A3B8]"
                          aria-label={`Edit ${addr.label}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAddress(addr.id)}
                          className="p-2 rounded-full hover:bg-rose-500/10 text-[#F43F5E]"
                          aria-label={`Delete ${addr.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={openCreateForm}
              className="w-full py-3 px-4 rounded-full border border-dashed border-[#2563EB] dark:border-blue-400/40 hover:border-[#F5B800] text-[#0F172A] dark:text-[#F4F6FA] font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <Plus className="w-4 h-4 text-[#2563EB] dark:text-[#F5B800]" />{" "}
              Add New Quezon City Address
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSaveForm}
            className="p-6 space-y-4 overflow-y-auto"
          >
            <div>
              <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Address Label
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-1.5">
                {LABELS.map((item) => {
                  const isMapBtn = item.value === "Other";
                  const active = isMapBtn
                    ? showMapPicker || label === "Other"
                    : label === item.value && !showMapPicker;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setLabel(item.value);
                        setShowMapPicker(isMapBtn);
                      }}
                      className={`py-2 px-2.5 rounded-full text-xs font-bold border flex items-center justify-center gap-1 transition ${
                        active
                          ? "bg-[#2563EB] text-white border-[#2563EB]"
                          : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-blue-400/15 hover:border-[#2563EB]"
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.display}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Map Picker inside Modal when "Choose from Map" is selected */}
            {showMapPicker && (
              <div className="space-y-1.5">
                <LiveDeliveryMap
                  destLat={pinCoords?.lat ?? selectedZonePreview.lat}
                  destLng={pinCoords?.lng ?? selectedZonePreview.lng}
                  destLabel={streetAddress || selectedZonePreview.name}
                  interactive
                  onPinChange={(lat, lng, pickedLabel) => {
                    setPinCoords({ lat, lng });
                    const quote = resolvePinDeliveryQuote(lat, lng, 0);
                    setZoneId(quote.nearestZone.id);
                    if (pickedLabel) {
                      setStreetAddress(pickedLabel);
                    }
                  }}
                  heightClass="h-52"
                />
              </div>
            )}

            <div>
              <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Barangay / Delivery Zone
              </label>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] text-sm focus:outline-none focus:border-[#2563EB]"
              >
                {DELIVERY_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} · {z.distanceKm.toFixed(1)} km · {z.etaLabel} ·{" "}
                    {formatPhp(z.baseFeePhp)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] font-mono text-[#2563EB] dark:text-[#F5B800] font-bold tabular-nums">
                Est. arrival: {selectedZonePreview.etaLabel} · Fee:{" "}
                {formatPhp(selectedZonePreview.baseFeePhp)} (Free at{" "}
                {formatPhp(FREE_DELIVERY_THRESHOLD_PHP)}+)
              </p>
            </div>

            <div>
              <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                House / Unit #, Street &amp; Subdivision *
              </label>
              <input
                type="text"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                placeholder="e.g., Blk 14 Lot 8, Casa Milan Subd., Brgy. Lagro"
                className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] text-sm focus:outline-none focus:border-[#2563EB]"
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Nearby Landmark
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g., Near Clubhouse Gate 2"
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Contact Mobile *
                </label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="0917 123 4567"
                  className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] font-mono text-sm tabular-nums focus:outline-none focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Note to Rider (Optional)
              </label>
              <input
                type="text"
                value={riderInstructions}
                onChange={(e) => setRiderInstructions(e.target.value)}
                placeholder="e.g., Call at guardhouse, leave at lobby"
                className="w-full mt-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-blue-400/15 bg-[#EEF2F9] dark:bg-[#080C18] text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {formError && (
              <p className="text-xs font-semibold text-[#F43F5E] bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMode("LIST")}
                  className="px-4 py-3 rounded-full border border-slate-200 dark:border-blue-400/15 text-xs font-bold hover:border-[#2563EB] transition"
                >
                  Back
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-3 px-4 rounded-full bg-[#F5B800] hover:bg-[#E0A800] text-[#0B1020] text-xs font-extrabold transition disabled:opacity-60 shadow-md"
              >
                {saving ? "Saving..." : "Save Address"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
