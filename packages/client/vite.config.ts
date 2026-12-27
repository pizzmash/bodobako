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
  ],
  define: {
    // E2E と単独の Game Lab は外部フォントを使わない。
    "import.meta.env.BODOBAKO_OFFLINE_FONTS": command === "serve" && (e2e || process.env.BODOBAKO_LAB === "1"),
  },
  cacheDir: e2e ? "node_modules/.vite-e2e" : undefined,
  resolve: command === "serve" ? {
    alias: {
      "@bodobako/shared/testing": fileURLToPath(new URL("../shared/src/testing/replay.ts", import.meta.url)),
      "@bodobako/shared": fileURLToPath(new URL("../shared/src/index.ts", import.meta.url)),
    },
  } : undefined,
  server: {
    host: true,
    allowedHosts: true,
    // Vite の既定の除外に、非公開の収録と制作素材を追加する。
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.studio/**"] },
    watch: { ignored: ["**/.studio/**"] },
  },
}));
