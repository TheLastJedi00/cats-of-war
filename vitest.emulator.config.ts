import { defineConfig } from "vitest/config";

// Testes que rodam contra os emuladores do Firebase (npm run test:rules).
// Rodam em série: os arquivos compartilham o mesmo estado dos emuladores.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/assets/**"],
    globalSetup: ["tests/helpers/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
