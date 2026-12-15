import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The API runs on Django; proxying keeps the browser on one origin.
    proxy: { "/api": "http://127.0.0.1:8000" },
    // The vault wasm is imported from ../contracts/wasm.
    fs: { allow: [".."] },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
