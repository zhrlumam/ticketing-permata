import { Suspense } from "react";
import { NetworkMapClient } from "@/components/network-map/network-map-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import permataData from "@/lib/network-map/permata-data.json";
import { listNetworkFiles } from "@/lib/network-file-service";
import { listNetworkRoutes } from "@/lib/network-route-service";
import { requireSuperAdminRole } from "@/lib/permissions";

export const metadata = {
  title: "Peta Jaringan Permata",
};

async function NetworkMapContent() {
  // Sementara hanya SUPER ADMIN (menu juga hanya tampil untuk SUPER ADMIN).
  await requireSuperAdminRole();

  let initialRoutes = [];
  let initialFiles = [];
  let routesUnavailable = false;
  try {
    [initialRoutes, initialFiles] = await Promise.all([
      listNetworkRoutes(),
      listNetworkFiles(),
    ]);
  } catch {
    // Migrasi tabel peta belum dijalankan: peta jalur lama tetap tampil,
    // penyimpanan jalur baru & upload file dinonaktifkan lewat warning.
    routesUnavailable = true;
  }

  return (
    <NetworkMapClient
      networkData={permataData}
      initialRoutes={initialRoutes}
      initialFiles={initialFiles}
      routesUnavailable={routesUnavailable}
    />
  );
}

export default function NetworkMapPage() {
  return (
    <Suspense fallback={<PageSkeleton rows={8} />}>
      <NetworkMapContent />
    </Suspense>
  );
}
