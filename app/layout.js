import { Open_Sans, Poppins } from "next/font/google";
import { RegisterSW } from "@/components/pwa/register-sw";
import { ClientErrorReporter } from "@/components/shared/client-error-reporter";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata = {
  applicationName: "PermataOps",
  title: {
    default: "PermataOps",
    template: "%s | PermataOps",
  },
  description:
    "Sistem manajemen operasional terintegrasi untuk mengelola tiket pekerjaan, teknisi, pelanggan, mitra, inventaris, material, dan laporan operasional.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PermataOps",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport = {
  themeColor: "#2563EB",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="id"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${poppins.variable} ${openSans.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <ClientErrorReporter />
        <RegisterSW />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
