import type { Metadata } from "next";
import {
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Titan_One,
} from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { CustomerAuthProvider } from "@/components/CustomerAuthProvider";
import { CustomerCartProvider } from "@/components/CustomerCartProvider";
import { DevRoleSwitcher } from "@/components/DevRoleSwitcher";
import { PwaRegistrar } from "@/components/PwaRegistrar";

const titanOne = Titan_One({
  subsets: ["latin"],
  variable: "--font-display",
  weight: "400",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Pager's Coffee House | Midnight Pager Café & Study Lounge · Lagro QC",
  description:
    "Late-night specialty coffee, handcrafted drinks, and study lounge open Mon–Sat 9:00 AM to 3:00 AM on the 2nd Floor of GV Square, Lagro, Quezon City.",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${titanOne.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans min-h-screen bg-[#F6F7FB] dark:bg-[#0B1020] text-[#0F172A] dark:text-[#F4F6FA] antialiased selection:bg-[#F5B800] selection:text-[#0B1020]">
        <ThemeProvider>
          <CustomerAuthProvider>
            <CustomerCartProvider>
              {children}
              <PwaRegistrar />
              <DevRoleSwitcher />
            </CustomerCartProvider>
          </CustomerAuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
