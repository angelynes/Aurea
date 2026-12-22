import type { Metadata, Viewport } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
// Generated from globals.css with automatic dark mode (scripts/dark-css.mjs).
import "./globals.generated.css";
import { AureaProvider } from "@/components/aurea-provider";
import { ReminderWatcher } from "@/components/reminder-watcher";
import { PwaRegister } from "@/components/pwa-register";
import { UpdateBanner } from "@/components/update-banner";

const serif = Newsreader({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const sans = DM_Sans({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Aurea Planner", template: "%s · Aurea" },
  description: "A calm personal planner for your day, projects, habits and calendar.",
  applicationName: "Aurea",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Aurea" },
  // Proves to Google that this site is ours (Search Console), so Google sign-in can show "Aurea". Keep it.
  verification: { google: "36ewH38lPTz7rzy-NMo1WsT7Py_yu4AUyPhkqbnFkGM" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF8F3" },
    { media: "(prefers-color-scheme: dark)", color: "#17151C" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="aurea" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        {/* Apply the collapsed sidebar before the first paint, so pages don't jump. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('aurea-sidebar-collapsed')==='1')document.documentElement.classList.add('sb-collapsed')}catch(e){}" }} />
      </head>
      <body>
        <AureaProvider>
          <PwaRegister />
          <ReminderWatcher />
          <UpdateBanner />
          {children}
        </AureaProvider>
      </body>
    </html>
  );
}
