import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { ToastProvider } from "@/components/client";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = { title: "StudioOS Pro — YouTube Multi-Channel Command Center", icons: { icon: "/favicon.svg" } };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const theme = jar.get("sos_theme")?.value === "light" ? "" : "dark";
  const lang = jar.get("sos_lang")?.value === "en" ? "en" : "vi";
  return (
    <html lang={lang} className={`${theme} ${inter.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
