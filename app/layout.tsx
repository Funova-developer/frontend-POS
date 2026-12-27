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
  title: "Funova · Restaurant Console",
  description:
    "Funova restaurant operations and staff management console.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="green"
      data-mode="light"
      data-bs-theme="light"
      className={`${dmSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var r=localStorage.getItem("dineflow_preferences_v1");if(!r)return;var p=JSON.parse(r);var d=document.documentElement;if(p.themeId)d.setAttribute("data-theme",p.themeId);if(p.mode){d.setAttribute("data-mode",p.mode);d.setAttribute("data-bs-theme",p.mode);}}catch(e){}})();`,
          }}
        />
      </head>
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
