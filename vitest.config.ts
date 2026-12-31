import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { include: ["{create,tests}/**/*.test.ts"], testTimeout: 5000 },
});
