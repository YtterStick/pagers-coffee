import React from "react";
import { getCachedPublicMenu } from "@/lib/store";
import { getStoreOperatingStatus } from "@/lib/business-date";
import { CustomerShell } from "@/components/CustomerShell";
import { CustomerMenuPortal } from "@/components/CustomerMenuPortal";

export default async function PublicMenuPage() {
  const catalog = await getCachedPublicMenu();
  const liveOperatingStatus = getStoreOperatingStatus(
    new Date(),
    catalog.settings.businessDayCutoffHour ?? 5
  );

  return (
    <CustomerShell>
      <CustomerMenuPortal
        initialCatalog={{
          ...catalog,
          operatingStatus: liveOperatingStatus,
        }}
      />
    </CustomerShell>
  );
}
