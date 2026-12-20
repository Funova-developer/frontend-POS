import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import BootstrapClient from "./components/BootstrapClient";
import { AuthProvider } from "./context/AuthContext";
import { PreferencesProvider } from "./context/PreferencesContext";
import { ToastProvider } from "./context/ToastContext";
import StepUpModal from "./components/ui/StepUpModal";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DineFlow · Captain & Operations Console",
  description:
    "DineFlow restaurant operations & Identity management frontend built with Next.js, Bootstrap 5, and React Icons.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-bs-theme="light"
      className={`${dmSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full d-flex flex-column">
        <PreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              {children}
              <StepUpModal />
            </AuthProvider>
          </ToastProvider>
        </PreferencesProvider>
        <BootstrapClient />
      </body>
    </html>
  );
}
