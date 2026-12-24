# 検証手順

リポジトリ直下から実行する。初回は [環境構築](development.md) を参照。

| 変更 | 実行例 |
| --- | --- |
| ゲームルール | `npm run test:game -- bluffit`、`npm run test:e2e -- game-bluffit` |
| 接続やルーム | `npm test`、`npm run test:e2e -- room-flow reconnect` |
| UI | 対象の E2E、PC・スマホでの実画面確認 |
| 型・静的解析・生成物・単体と統合 | `npm run check` |
| ビルド、Worker dry-run、全 E2E まで | `npm run verify` |

- `npm test` は shared のビルド後に3パッケージの Vitest を実行。shared は src 配下のテストのみ収集。client は happy-dom と Testing Library。Worker は cloudflare:test の SELF から Durable Object と通信する。
- `npm run test:e2e -- --list` で一覧を表示。Playwright が Chromium と独立したローカルサーバーを使用。失敗したケースは test-results の画像と `npx playwright show-trace <trace.zip>` から原因を確認する。trace はローカルのテスト専用で、実データで記録しない。
- 対戦は席ごとに別 BrowserContext を使う。再読み込みと WebSocket の再接続は別経路。手番、秘匿情報、退出、終了、再戦を複数の視点で照合する。
- CI は check、ビルド、ゲスト E2E を実行。表示文言だけの変更でも accessible name を使うテストを確認する。
