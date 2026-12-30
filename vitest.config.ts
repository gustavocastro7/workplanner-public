import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import path from "path"

export default defineConfig({
  plugins: [react()],
  test: {
    // Only component tests need a DOM. Building a jsdom environment for all of
    // the API and lib suites cost more than the tests themselves and made cold
    // runs flaky: files intermittently blew the 5s default timeout while
    // waiting on setup. Files that need a DOM opt in with
    // `// @vitest-environment jsdom`.
    environment: "node",
    // The default 5s is measured wall-clock, so a busy machine can blow it
    // during setup on a suite whose tests all run in milliseconds. 15s still
    // catches a genuine hang while tolerating load spikes.
    testTimeout: 15000,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})