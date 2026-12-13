import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      workbox: { globPatterns: ["**/*.{js,css,html,woff2,svg,png}"] },
      manifest: {
        name: "PlateWise",
        short_name: "PlateWise",
        description: "Track campus food waste and remember portions when dining out.",
        theme_color: "#15543f",
        background_color: "#f7f8f4",
        display: "standalone",
        icons: [
          { src: "/leaf.svg", sizes: "any", type: "image/svg+xml" },
          ...[192, 512].map((n) => ({
            src: "/icon-" + n + ".png",
            sizes: n + "x" + n,
            type: "image/png",
          })),
        ],
      },
    }),
  ],
});
