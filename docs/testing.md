# 検証手順

リポジトリ直下から実行する。初回は [環境構築](development.md) を参照。

| 変更 | 実行例 |
| --- | --- |
| ゲームルール | `npm run test:game -- bluffit`、`npm run test:e2e -- game-bluffit` |
| 接続やルーム | `npm test`、`npm run test:e2e -- room-flow connection reconnect` |
| UI | [Game Lab](development.md#game-lab)、`npm run test:visual`、対象の E2E |
| 型・静的解析・生成物・単体と統合 | `npm run check` |
| ビルド、Worker dry-run、全 E2E まで | `npm run verify` |

- `npm run test:game -- <id>` は対象のルールと全ゲームの登録・保存・表示の共通契約を検査する。client と Worker のテストは `npm test` に含まれる。
- `npm run docs:check` は定義の登録、README の一覧、各ゲームの仕様書の名前・人数・見出しとローカルのリンク先を確認する。ルールの意味や外部サイト、見出しアンカーは手動で確認する。
- `npm test` は shared のビルド後に3パッケージの Vitest を実行。shared は src 配下のテストのみ収集。client は happy-dom と Testing Library。Worker は cloudflare:test の SELF から Durable Object と通信する。
- `npm run test:e2e -- --list` で一覧を表示。Playwright が Chromium と独立したローカルサーバーを使用。失敗したケースは test-results の画像と `npx playwright show-trace <trace.zip>` から原因を確認する。trace はローカルのテスト専用で、実データで記録しない。
- 対戦は席ごとに別 BrowserContext を使う。再読み込みと WebSocket の再接続は別経路。手番、秘匿情報、退出、終了、再戦を複数の視点で照合する。
- 2人対戦が繰り返し必要なら [ナナの例](../e2e/tests/game-nana.spec.ts) のように `pairTest("ゲーム名")` を使う。ランダムな結果は [音速飯点](../e2e/tests/game-sonicrestaurant.spec.ts) のように配られた札を見て操作し、必ず期待した結果を検査する。特定の出目や手札が必要な検査には [ニャーメンズの例](../e2e/tests/game-nyamens.spec.ts) のように Game Lab の固定局面を併用する。
- CI は check、ビルド、ゲスト E2E を実行。表示文言だけの変更でも accessible name を使うテストを確認する。

## 通信断の再現

`npm run test:e2e -- connection.spec` は Vite を維持し、対戦の WebSocket だけを切断する。相手の操作が完了してから再接続を許可する。[操作ヘルパー](../e2e/fixtures/room.ts) と [通信制御](../e2e/fixtures/network.ts) を使うと、待ち時間を決め打ちせずに再現できる。

開発サーバーのブラウザで `localStorage.setItem("bodobako:debug", "1")` を実行すると、コンソールの debug に `[room]` が出る。open / close、send / receive、restore / apply、stale の順序と対戦 ID・更新番号を比べる。通信本文やトークンは出力しない。終了後は `localStorage.removeItem("bodobako:debug")`。通信断のテストは自動で有効にする。

[networkTest](../e2e/fixtures/network.ts) は失敗時に `test-results/<テスト名>/room-events.jsonl` を出力する。各行は時刻、テスト用の席名、イベント、メッセージ種別、対戦 ID、更新番号。例えば、相手の apply と復帰した席の restore が同じ game と revision なら、両席は同じ手まで受け取っている。続いて各画面と trace で表示の違いを確認する。実際の手札は席ごとに異なる。

## 表示の回帰テスト

`npm run test:visual` は [視点変更・やり直し](../e2e/tests/game-lab.spec.ts) と [表示と操作](../e2e/tests/visual.spec.ts) を実行する。総合検証と CI の全 E2E にも含まれる。

- ブラフィットの一騎打ち、コヨーテの10人卓、ハイパーロボットの解答中を固定する。320×568、390×844、639×844、640×844、844×390、768×1024、1440×900 でレイアウトと操作を検査。390 と 1440 では Chromium、等倍、ローカルの Noto Sans JP、アニメーションなしで [基準画像](../e2e/screenshots/chromium) と照合する。差分率の上限は 0.2%。
- 失敗時は test-results の expected / actual / diff と trace を確認。意図した変更だけ、検証環境の Linux と同じ Playwright バージョンで `npm run test:visual -- --grep bluffit --update-snapshots=changed` のように更新し、差分を目視確認した上で再実行する。通常実行では画像を作成・上書きしない。
- 固定フォントによる比較と別に、製品のフォントを確認する場合は `npm run dev` を使う。外部フォントを取得できない環境ではフォールバックになる。
