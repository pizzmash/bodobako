# 検証手順

リポジトリ直下から実行する。初回は [環境構築](development.md) を参照。

| 変更 | 実行例 |
| --- | --- |
| ゲームルール | `npm run test:game -- bluffit`、`npm run test:e2e -- game-bluffit` |
| 接続やルーム | `npm test`、`npm run test:e2e -- room-flow connection reconnect` |
| UI | 対象の E2E、PC・スマホでの実画面確認 |
| 型・静的解析・生成物・単体と統合 | `npm run check` |
| ビルド、Worker dry-run、全 E2E まで | `npm run verify` |

- `npm test` は shared のビルド後に3パッケージの Vitest を実行。shared は src 配下のテストのみ収集。client は happy-dom と Testing Library。Worker は cloudflare:test の SELF から Durable Object と通信する。
- `npm run test:e2e -- --list` で一覧を表示。Playwright が Chromium と独立したローカルサーバーを使用。失敗したケースは test-results の画像と `npx playwright show-trace <trace.zip>` から原因を確認する。trace はローカルのテスト専用で、実データで記録しない。
- 対戦は席ごとに別 BrowserContext を使う。再読み込みと WebSocket の再接続は別経路。手番、秘匿情報、退出、終了、再戦を複数の視点で照合する。
- CI は check、ビルド、ゲスト E2E を実行。表示文言だけの変更でも accessible name を使うテストを確認する。

## 通信断の再現

`npm run test:e2e -- connection.spec` は Vite を維持し、対戦の WebSocket だけを切断する。相手の操作が完了してから再接続を許可する。[操作ヘルパー](../e2e/fixtures/room.ts) と [通信制御](../e2e/fixtures/network.ts) を使うと、待ち時間を決め打ちせずに再現できる。

開発サーバーのブラウザで `localStorage.setItem("bodobako:debug", "1")` を実行すると、コンソールの debug に `[room]` が出る。open / close、send / receive、restore / apply、stale の順序と対戦 ID・更新番号を比べる。通信本文やトークンは出力しない。終了後は `localStorage.removeItem("bodobako:debug")`。通信断のテストは自動で有効にする。
