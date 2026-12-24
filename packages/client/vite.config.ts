import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const e2e = process.env.BODOBAKO_E2E === "1";

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    {
      name: "exclude-game-lab",
      apply: "build",
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === "chunk" && (chunk.code.includes("/__dev/games") ||
            Object.keys(chunk.modules).some(id => id.includes("/src/dev/")))) {
            this.error("開発専用の Game Lab が本番ビルドに含まれています");
          }
        }
      },
    },
    // E2E と単独の Game Lab は外部フォントの応答に依存させない。
    (e2e || process.env.BODOBAKO_LAB === "1") && command === "serve" && {
      name: "offline-fonts",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/index.css")) {
          return code.replace(/^@import url\('https:\/\/fonts\.googleapis\.com\/.*$/gm, "");
        }
      },
    },
  ],
  cacheDir: e2e ? "node_modules/.vite-e2e" : undefined,
  resolve: command === "serve" ? {
    alias: {
      "@bodobako/shared/testing": fileURLToPath(new URL("../shared/src/testing/replay.ts", import.meta.url)),
      "@bodobako/shared": fileURLToPath(new URL("../shared/src/index.ts", import.meta.url)),
    },
  } : undefined,
  server: { host: true, allowedHosts: true },
}));
