import type { MetadataRoute } from "next";

const name = process.env.NEXT_PUBLIC_APP_NAME || "Aurex Capital";

// Installable investor portal (spec 2.1). Opens straight into the dashboard;
// signed-out users are sent to /login by the proxy.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name,
    short_name: name.split(" ")[0] || name,
    description: "Your managed crypto profit-sharing account: balances, payouts and referrals.",
    start_url: "/dashboard?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#090D16",
    theme_color: "#090D16",
    categories: ["finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Wallet",
        url: "/dashboard/withdrawals",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Support",
        url: "/dashboard/support",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
