import type { Metadata, Viewport } from "next";
import { DM_Sans, Geist, Geist_Mono, Syne } from "next/font/google";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { THEME_BOOT_SCRIPT } from "@/components/theme/theme-script";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Aurora display and text faces (src/styles/aurora.css).
const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME || "Aurex Capitol";

export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description:
    "Managed crypto profit-sharing with transparent daily accrual, cycle-based payouts and a full investor ledger. Returns are variable and not guaranteed.",
  applicationName: appName,
  appleWebApp: { capable: true, title: appName.split(" ")[0], statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F7F5" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0913" },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${syne.variable} ${dmSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies a saved light/dark choice before first paint. A fixed inline
            script, allowed by its hash in the Content Security Policy
            (src/proxy.ts), so it needs no per-request nonce. The root layout
            never re-mounts, so React only ever hydrates it. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
