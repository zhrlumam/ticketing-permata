import { Open_Sans, Poppins } from "next/font/google";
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
  title: {
    default: "PermataOps",
    template: "%s | PermataOps",
  },
  description:
    "Sistem manajemen operasional terintegrasi untuk mengelola tiket pekerjaan, teknisi, pelanggan, mitra, inventaris, material, dan laporan operasional.",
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
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
