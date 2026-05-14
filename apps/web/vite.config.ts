import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev we proxy /api and /ws to the server so the frontend can use
// same-origin URLs and cookies work without CORS faff.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/ws": {
        target: "ws://localhost:3001",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
