import type { Metadata, Viewport } from "next";
import { BrandSplitBar } from "@/components/ui/brand-chrome";
import "./globals.css";

export const metadata: Metadata = {
  title: "Klasflix Leerlijn",
  description:
    "Digibord-lesprogramma voor het basisonderwijs — elke dag een kant-en-klare les, aangepast aan jouw rooster.",
  robots: { index: false, follow: false }, // lokaal gereedschap, niet indexeren
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fafafa",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="nl">
      <head>
        {/* Zelfde fonts als klasflix.nl — huisstijl moet 1-op-1 matchen. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&family=Outfit:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <BrandSplitBar className="print:hidden" />
        {children}
      </body>
    </html>
  );
}
