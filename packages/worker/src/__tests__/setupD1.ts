import { applyD1Migrations, env, type D1Migration } from "cloudflare:test";

declare module "cloudflare:test" {
  interface ProvidedEnv {
    USER_DB: D1Database;
    TEST_MIGRATIONS: D1Migration[];
  }
}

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
