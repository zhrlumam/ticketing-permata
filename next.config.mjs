/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  // Izinkan akses dev server dari komputer lain di jaringan lokal.
  // Tanpa ini aset JS/HMR diblokir Next.js saat diakses lewat IP LAN
  // sehingga halaman tampil tetapi tombol/input tidak responsif (kaku).
  // Wildcard ". *" mencakup perubahan IP DHCP di subnet yang sama.
  allowedDevOrigins: [
    "192.168.1.*",
    "192.168.1.175",
    "192.168.1.26",
  ],
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/dashboard/tickets/new",
        destination: "/dashboard/tickets",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
