import { defineConfig } from "vitest/config";

// só a lógica pura (model e layout); o que toca o Obsidian é conferido no app
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
