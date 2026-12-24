# 開発と運用

## 初回セットアップ

Node は [.node-version](../.node-version)、npm は [package.json](../package.json) の packageManager を参照。リポジトリ直下で実行する。

```bash
# nodenv の場合。シェルが別バージョンを指定しているときにも有効
export NODENV_VERSION=$(cat .node-version)
npm run setup
npm run doctor
npm run dev
```

setup は npm ci、shared ビルド、Chromium の準備を行う。Linux でブラウザの OS ライブラリが不足する場合は CI と同様に `npx playwright install --with-deps chromium`。doctor は起動**前**に依存関係とポートの空きを確認する。

## 同時起動と Worktree

`npm run dev` は ローカル Worker と Vite をまとめて起動する。開発中は両方が shared のソースを直接監視するので、テスト時の dist 再生成は影響しない。Ctrl+C で停止。ログの Client URL を開く。通常 checkout は 127.0.0.1 の 5173 / 8787、リンクした Worktree は絶対パスから決めたポートを使用。API 接続先はローカル Worker に合わせる。手動対戦のデータは各 checkout の `packages/worker/.wrangler` 配下に保存される。

Playwright は同じ checkout でも別ポート、実行ごとの一時ストレージを使い、既存サーバーは再利用しない。同じ checkout で複数の E2E を同時起動せず、並行作業は Worktree に分ける。衝突時は起動前に次の環境変数で上書きできる。

- 手動用は `BODOBAKO_CLIENT_PORT`, `BODOBAKO_WORKER_PORT`, `BODOBAKO_INSPECTOR_PORT`
- E2E 用は `BODOBAKO_E2E_CLIENT_PORT`, `BODOBAKO_E2E_WORKER_PORT`, `BODOBAKO_E2E_INSPECTOR_PORT`

Codex の [ローカル環境設定](../.codex/environments/environment.toml) からも同じセットアップと検証を呼び出せる。Node の指定バージョンは事前にインストールしておく。

## 環境変数

**クライアント（`.env.development` / Cloudflare Pages の環境変数）:**

| 変数                        | デフォルト（dev）              | 説明                                                               |
| --------------------------- | ------------------------------ | ------------------------------------------------------------------ |
| `VITE_API_URL`              | `開発サーバーが自動指定`        | Worker の URL（HTTP/WS共用）                                       |
| `VITE_FIREBASE_API_KEY`     | —                              | Firebase API キー                                                  |
| `VITE_FIREBASE_AUTH_DOMAIN` | `<project-id>.firebaseapp.com` | Firebase Auth ドメイン                                             |
| `VITE_FIREBASE_PROJECT_ID`  | —                              | Firebase プロジェクト ID                                           |
| `VITE_BMC_USERNAME`         | —                              | Buy Me a Coffee のユーザー名（省略時はウィジェット・バナー非表示） |

Google ログインの確認時のみ `.env.development.example` をコピーして `.env.development` を作成し、Firebase コンソールから各値を設定する。`VITE_BMC_USERNAME` は [Buy Me a Coffee](https://www.buymeacoffee.com/) のユーザー名を設定する（省略時はウィジェット・バナー非表示）。

**Worker（`wrangler.toml` の `[vars]`）:**

| 変数                  | 説明                                       |
| --------------------- | ------------------------------------------ |
| `FIREBASE_PROJECT_ID` | Firebase プロジェクト ID（JWT 検証に使用） |

## デプロイ（Cloudflare）

```bash
# 1. Workerをデプロイ（初回はDurable Objectのマイグレーションも自動適用）
npx wrangler deploy --config packages/worker/wrangler.toml

# 2. フロントエンドをCloudflare Pagesにデプロイ
#    ビルドコマンド: npm run build
#    出力ディレクトリ: packages/client/dist
#    環境変数（Cloudflare Pages の設定画面で入力）:
#      VITE_API_URL=https://bodobako-worker.YOUR_SUBDOMAIN.workers.dev
#      VITE_FIREBASE_API_KEY=...
#      VITE_FIREBASE_AUTH_DOMAIN=...
#      VITE_FIREBASE_PROJECT_ID=...
#      VITE_BMC_USERNAME=your-buymeacoffee-username
```

**Firebase コンソールの事前設定（初回のみ）:**

1. [Firebase コンソール](https://console.firebase.google.com/) でプロジェクトを作成
2. Authentication > Sign-in method > Google を有効化
3. 「Authorized domains」に本番ドメイン（Cloudflare Pages の URL）を追加
4. プロジェクト設定 > マイアプリ > SDK の設定と構成 から config を取得

> **SPA ルーティング注意**: `packages/client/public/_redirects` に `/* /index.html 200` を記述済み。Cloudflare Pages での `/room/:code` 直アクセス・リロード時の 404 を防ぐ。
