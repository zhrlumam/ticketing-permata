export default function manifest() {
  return {
    id: "/",
    name: "PermataOps — Operational Management System",
    short_name: "PermataOps",
    description:
      "Sistem manajemen operasional terintegrasi untuk tiket, teknisi, pelanggan, inventory, dan laporan operasional.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F7F8FC",
    theme_color: "#2563EB",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/logo-pwa.png",
        sizes: "6000x6000",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
