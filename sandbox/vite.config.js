import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath, URL } from "node:url";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: {
      "nspect/specma": fileURLToPath(
        new URL("../src/specmaAdapter.js", import.meta.url)
      ),
      nspect: fileURLToPath(new URL("../src/index.js", import.meta.url)),
      "svelte-specma": fileURLToPath(
        new URL("../../svelte-specma/src/index.js", import.meta.url)
      ),
    },
  },
});
