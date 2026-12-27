import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import { InlineScript } from "@/components/InlineScript";
import { PrivacyProvider } from "@/components/PrivacyContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PortfolioTracker — Live Investment Dashboard",
  description:
    "Track your ISA, GIA, UK funds, stocks, crypto, and cash in one live GBP dashboard.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#0066ff",
  width: "device-width",
  initialScale: 1,
};

const themeInitScript = `try{var s=localStorage.getItem("color-scheme");document.querySelector('meta[name="color-scheme"]').content=(s==="dark"||s==="light")?s:"light";}catch(e){}`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialIsPrivate = cookieStore.get("privacy-mode")?.value === "true";

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light" />
        <InlineScript html={themeInitScript} />
      </head>
      <body className="min-h-full flex flex-col">
        <PrivacyProvider initialIsPrivate={initialIsPrivate}>
          {children}
        </PrivacyProvider>
      </body>
    </html>
  );
}
