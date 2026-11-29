import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backendTarget = process.env.SYNCRO_BACKEND_URL || "http://localhost:5000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: backendTarget,
        changeOrigin: true,
      },
      "/syncro": {
        target: backendTarget,
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
