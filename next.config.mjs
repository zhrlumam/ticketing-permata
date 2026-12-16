/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  // Izinkan akses dev server dari komputer lain di jaringan lokal
  // via IP LAN ini; tanpa ini aset JS/HMR diblokir Next.js sehingga
  // halaman tampil tetapi tombol/input tidak responsif. Ganti IP
  // ini bila alamat LAN komputer berubah.
  allowedDevOrigins: ["192.168.1.26"],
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
