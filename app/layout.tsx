import type { Metadata } from "next";
import {
  DM_Sans,
  Inter,
  Manrope,
  Outfit,
  Plus_Jakarta_Sans,
  Sora,
} from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import BootstrapClient from "./components/BootstrapClient";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FoodPilot POS · Modern Restaurant & Cafe SaaS",
  description:
    "Modern, themeable restaurant POS & back-office SaaS frontend built with Next.js, Bootstrap 5, and React Icons.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const fontVars = [
    inter.variable,
    dmSans.variable,
    manrope.variable,
    sora.variable,
    plusJakarta.variable,
    outfit.variable,
  ].join(" ");

  return (
    <html lang="en" className={`${fontVars} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full d-flex flex-column">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
        <BootstrapClient />
      </body>
    </html>
  );
}
