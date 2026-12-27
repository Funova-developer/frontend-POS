import type { Metadata } from "next";
import { DM_Sans, Inter, Manrope, Noto_Sans_Devanagari, Nunito_Sans, Plus_Jakarta_Sans, Poppins } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import "./menu.css";
import "./counter.css";
import BootstrapClient from "./components/BootstrapClient";
import { AuthProvider } from "./context/AuthContext";
import { PreferencesProvider } from "./context/PreferencesContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { THEME_BOOT_SCRIPT } from "./lib/theme/storage";
import StepUpModal from "./components/ui/StepUpModal";

// Only the font the platform chose is downloaded: the browser fetches a font file when something uses it.
// Inter is preloaded because it is the default; the others load on demand. Hindi has a fallback in every case.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap", preload: false });
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap", preload: false });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", preload: false });
const nunito = Nunito_Sans({ variable: "--font-nunito", subsets: ["latin"], display: "swap", preload: false });
const dmsans = DM_Sans({ variable: "--font-dmsans", subsets: ["latin"], display: "swap", preload: false });
const deva = Noto_Sans_Devanagari({ variable: "--font-deva", subsets: ["devanagari"], display: "swap", preload: false });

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
      className={`${inter.variable} ${jakarta.variable} ${manrope.variable} ${poppins.variable} ${nunito.variable} ${dmsans.variable} ${deva.variable} h-full antialiased`}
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
              <ThemeProvider>
                {children}
                <StepUpModal />
              </ThemeProvider>
            </AuthProvider>
          </ToastProvider>
        </PreferencesProvider>
        <BootstrapClient />
      </body>
    </html>
  );
}
