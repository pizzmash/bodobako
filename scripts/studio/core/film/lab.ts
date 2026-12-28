import { resolve } from "node:path";
import { createRequire } from "node:module";
import type { PluginOption, ViteDevServer } from "vite";

// 収録済みの視点を実際のReactコンポーネントで撮影するための独立サーバー。
export async function createLab(plugins: PluginOption[] = []): Promise<ViteDevServer> {
  const client = resolve("packages/client");
  const fromClient = createRequire(client + "/package.json");
  const { createServer } = await import("vite");
  const tailwind = fromClient("tailwindcss");
  const config = (await import("../../../../packages/client/tailwind.config.js")).default;
  return createServer({
    plugins,
    cacheDir: client + "/node_modules/.vite-studio",
    root: client,
    mode: "studio",
    logLevel: "error",
    css: {
      postcss: {
        plugins: [
          tailwind({ ...config, content: [client + "/index.html", client + "/src/**/*.{js,ts,jsx,tsx}"] }),
          fromClient("autoprefixer")(),
        ],
      },
    },
    define: {
      "import.meta.env.BODOBAKO_OFFLINE_FONTS": "true",
      "import.meta.env.VITE_FIREBASE_API_KEY": '""',
      "import.meta.env.VITE_BMC_USERNAME": '""',
      "import.meta.env.VITE_API_URL": '""',
    },
    // Vite は port:0 を既定値 5173 に読み替える。専用の範囲から空きを選び、起動した URL だけを使う。
    server: {
      host: "127.0.0.1",
      port: 32590,
      strictPort: false,
      hmr: false,
      fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.studio/**"] },
    },
  });
}
