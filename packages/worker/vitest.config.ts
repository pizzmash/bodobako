import { defineWorkersConfig, readD1Migrations } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig(async () => ({
  test: {
    setupFiles: ["./src/__tests__/setupD1.ts"],
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: { TEST_MIGRATIONS: await readD1Migrations("./migrations") },
        },
        // WebSocket Hibernation API fires handlers outside the request context,
        // which is incompatible with isolated storage. Disable it here.
        isolatedStorage: false,
      },
    },
  },
}));
