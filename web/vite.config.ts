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
      workbox: { globPatterns: ["**/*.{js,css,html,woff2,svg,png,jpg}"] },
      manifest: {
        name: "PlateWise",
        short_name: "PlateWise",
        description:
          "Log two kinds of lunch waste, plan the next lunch and pass on untouched food.",
        id: "/",
        start_url: "/",
        theme_color: "#ecf1ee",
        background_color: "#ecf1ee",
        display: "standalone",
        icons: [
          { src: "/plate.svg", sizes: "any", type: "image/svg+xml" },
          ...[192, 512].map((n) => ({
            src: "/icon-" + n + ".png",
            sizes: n + "x" + n,
            type: "image/png",
          })),
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          { name: "Log leftovers", short_name: "Leftovers", url: "/#station" },
          { name: "Plan a lunch", short_name: "Plan", url: "/#forecast" },
          { name: "Pass on surplus", short_name: "Rescue", url: "/#rescue" },
          {
            name: "Household and dining out",
            short_name: "Home",
            url: "/#home",
          },
        ],
      },
    }),
  ],
});
