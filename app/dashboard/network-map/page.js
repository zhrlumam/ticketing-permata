import { Suspense } from "react";
import { NetworkMapClient } from "@/components/network-map/network-map-client";
import { PageSkeleton } from "@/components/shared/skeletons";
import { listNetworkFiles } from "@/lib/network-file-service";
import { listNetworkPoints } from "@/lib/network-point-service";
import { listNetworkRoutes } from "@/lib/network-route-service";
import { hasPermission, requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/rbac-constants";

export const metadata = {
  title: "Peta Jaringan Permata",
};

async function NetworkMapContent() {
  // Lihat: SUPER ADMIN & KEPALA TEKNISI. Kelola (upload/gambar/titik/hapus):
  // hanya pemegang NETWORK_MAP_MANAGE (default SUPER ADMIN).
  const user = await requirePermission(PERMISSIONS.NETWORK_MAP_VIEW);
  const canManage = hasPermission(user, PERMISSIONS.NETWORK_MAP_MANAGE);

  let initialRoutes = [];
  let initialFiles = [];
  let initialPoints = [];
  let routesUnavailable = false;
  try {
    [initialRoutes, initialFiles, initialPoints] = await Promise.all([
      listNetworkRoutes(),
      listNetworkFiles(),
      listNetworkPoints(),
    ]);
  } catch {
    // Migrasi tabel peta belum dijalankan: penyimpanan jalur baru &
    // upload file dinonaktifkan lewat warning.
    routesUnavailable = true;
  }

  // Upload-only: tidak ada data jalur bawaan (Lamongan) — peta pertama
  // dibuka kosong, jalur hanya muncul dari file upload / jalur tersimpan.
  return (
    <NetworkMapClient
      initialRoutes={initialRoutes}
      initialFiles={initialFiles}
      initialPoints={initialPoints}
      canManage={canManage}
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
