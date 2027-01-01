import type { D1Migration } from "cloudflare:test";
import { beforeAll } from "vitest";

declare module "cloudflare:test" {
  interface ProvidedEnv {
    USER_DB: D1Database;
    TEST_MIGRATIONS: D1Migration[];
  }
}

// cloudflare:test は Worker 本体も読み込む。各テストがゲーム定義などのモックを
// 登録し終えるまで読み込みを遅らせる。
beforeAll(async () => {
  const { applyD1Migrations, env } = await import("cloudflare:test");
  // isolatedStorage=false なので並列ファイル間で同じ DB を使う。別ファイルが
  // 同じ migration の batch を先にコミットした場合に限って成功とみなす。
  for (const migration of env.TEST_MIGRATIONS) {
    try {
      await applyD1Migrations(env.USER_DB, [migration]);
    } catch (error) {
      const applied = await env.USER_DB.prepare("SELECT 1 FROM d1_migrations WHERE name = ?")
        .bind(migration.name).first();
      if (!applied) throw error;
    }
  }
});
