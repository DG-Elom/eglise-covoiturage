import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    // vmForks réutilise les workers : jsdom et les modules ne sont plus rechargés pour chaque fichier.
    pool: "vmForks",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "supabase/functions/**/*.test.ts"],
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
  },
});
