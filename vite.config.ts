import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? "/",
  plugins: [svelte()],
  build: {
    rollupOptions: {
      input: {
        home: resolve(__dirname, "index.html"),
        island: resolve(__dirname, "island/index.html"),
        studio: resolve(__dirname, "studio/index.html")
      }
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["tests/unit/**/*.test.ts"],
    testTimeout: 60_000 // many tests grow whole islands, and a busy machine must not fail them
  }
});
