import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { Suspense } from "react";
import { OfflineBanner, ServiceWorker } from "@/features/pwa/service-worker";
import { getT } from "@/lib/i18n/server";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
});

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "Ladlewise",
  description: "Vaříte z toho, co máte doma.",
  applicationName: "Ladlewise",
  appleWebApp: { capable: true, title: "Ladlewise", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/pwa/apple-touch-icon.png", sizes: "180x180" }],
  },
};

async function Offline() {
  const t = await getT();
  return <OfflineBanner text={t("ui.offline.banner")} />;
}

export const viewport: Viewport = {
  themeColor: "#f4b63f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="cs"
      className={`${inter.variable} ${sora.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Suspense>
          <Offline />
          <ServiceWorker />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
