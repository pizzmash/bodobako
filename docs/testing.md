# 検証手順

リポジトリ直下から実行する。初回は [環境構築](development.md) を参照。

| 変更 | 実行例 |
| --- | --- |
| ゲームルール | `npm run test:game -- bluffit`、`npm run test:e2e -- game-bluffit` |
| 接続やルーム | `npm test`、`npm run test:e2e -- room-flow connection reconnect` |
| [CPU 基盤](cpu-opponents.md) | `npm run build:shared && npm test -w packages/worker -- cpu.test.ts`、`npm run test:e2e -- cpu-room.spec` |
| UI | [Game Lab](development.md#game-lab)、`npm run test:visual`、対象の E2E |
| 型・静的解析・生成物・単体と統合 | `npm run check` |
| ビルド、Worker dry-run、全 E2E まで | `npm run verify` |

- `npm run test:game -- <id>` は対象のルールと全ゲームの登録・保存・表示の共通契約を検査する。client と Worker のテストは `npm test` に含まれる。
- `npm run docs:check` は定義の登録、README の一覧、各ゲームの仕様書の名前・人数・見出しとローカルのリンク先を確認する。ルールの意味や外部サイト、見出しアンカーは手動で確認する。
- `npm test` は shared のビルド後に3パッケージの Vitest とユーザーデータ移行の Node テストを実行。shared は src 配下のテストのみ収集。client は happy-dom と Testing Library。Worker は cloudflare:test の SELF から Durable Object と通信する。
- `npm run test:e2e -- --list` で一覧を表示。Playwright が Chromium と独立したローカルサーバーを使用。失敗したケースは test-results の画像と `npx playwright show-trace <trace.zip>` から原因を確認する。trace はローカルのテスト専用で、実データで記録しない。
- 対戦は席ごとに別 BrowserContext を使う。再読み込みと WebSocket の再接続は別経路。手番、秘匿情報、退出、終了、再戦を複数の視点で照合する。
- 2人対戦が繰り返し必要なら [ナナの例](../e2e/tests/game-nana.spec.ts) のように `pairTest("ゲーム名")` を使う。ランダムな結果は [音速飯点](../e2e/tests/game-sonicrestaurant.spec.ts) のように配られた札を見て操作し、必ず期待した結果を検査する。特定の出目や手札が必要な検査には [ニャーメンズの例](../e2e/tests/game-nyamens.spec.ts) のように Game Lab の固定局面を併用する。
- CI は check、ビルド、ゲスト E2E を実行。表示文言だけの変更でも accessible name を使うテストを確認する。

## ユーザーデータ

`npm run build:shared && npm test -w packages/worker -- userApi avatar inviteRules userQueries userMaintenance roomProfile cpu.test.ts` で、SQL マイグレーションを適用したローカル D1 とルーム別 DO を使う。テスト用の Firebase 検証結果を使い、同時登録・更新、旧フレンドコードでの検索と再発行防止、画像の差し替えと復帰、フォローと承認、招待制限・既読、メンテナンスと D1 障害中の対戦を検査する。Worker のテスト間でストレージを共有するため各テストで新しい UID を用意する。

[D1 のテスト準備](../packages/worker/src/__tests__/setupD1.ts)では、各ファイルが CPU などのテスト用ゲーム定義を登録した後、`beforeAll` で `cloudflare:test` を読み込む。セットアップファイルの先頭で読み込むと Worker が先に初期化され、テスト用定義が反映されない。

`npm run test:user-migration` は [移行 CLI](user-migration.md) の R2 レスポンスを架空のオブジェクトで再現し、Wrangler で作ったローカル D1 で初回投入・再開・再実行・照合を検査する。一覧の最終ページと圧縮時の ETag、ファイルの権限と出力内容、中断後の変更・削除・追加、64 KiB 前後の画像と分割処理を含む。実データ・アカウント設定・外部 API は不要。`npm run check` と CI にも含まれる。

## ロビーと共通画面

画面の仕様は[ロビー・マイページ・待機室](main-ui.md)を参照。`npm run test:e2e -- lobby.spec room-flow.spec` で、初回の名前入力、一覧から先にゲームを選ぶ手順、検索とページ移動、名前の再編集、招待URLからの参加、退出確認を検証する。

- [ブロックスとトライゴンの中盤](../e2e/tests/blokus-board.spec.ts)では、32個の駒と直前の駒の外周、キーボードでの配置、次の手への強調の移動、動きを減らす設定を確認する。[輪郭のテスト](../packages/client/src/games/blokus/__tests__/pieceGeometry.test.ts)で両ゲームの全ピースと全ての向きを照合する。
- [表示テーマ](../e2e/tests/theme.spec.ts)は `npm run test:e2e -- theme.spec` で確認する。端末の配色変更、手動選択の保存とタブ間の反映、ダーク時の白いロゴ、プレイヤー欄と盤面の配色、結果と再戦を検査する。
- `npm test -w packages/client -- src/components/__tests__` ではテスト用プロフィールを使う。表示名とプレイヤーカードの保存、ユーザー切り替え、背景選択を閉じたときのメニュー、フレンド招待とお気に入りを確認する。目視ではライトとダークでドットや多色の柄を選び、プレビューと対戦で識別色が残り、補足情報が読めることを確認する。
- 手動確認では、スマホの縦横で長い名前の参加者を最大人数まで入れ、一覧の最後まで読めること、コードのコピー、開始、退出ができることを確かめる。画像を取得できない状態、キーボードだけでの操作、文字を200%にした場合も確認する。
- サインインしたホストの待機室で招待画面を開く。横持ち（520×320・844×390）では左の検索、選択人数、送信ボタンを表示したまま右の候補一覧をスクロールできること、Escape で招待画面だけが閉じることを確認する。送信失敗と再試行はテスト用の応答で検証する。

## 通信断の再現

`npm run test:e2e -- connection.spec` は Vite を維持し、対戦の WebSocket だけを切断する。相手の操作が完了してから再接続を許可する。[操作ヘルパー](../e2e/fixtures/room.ts) と [通信制御](../e2e/fixtures/network.ts) を使うと、待ち時間を決め打ちせずに再現できる。

開発サーバーのブラウザで `localStorage.setItem("bodobako:debug", "1")` を実行すると、コンソールの debug に `[room]` が出る。open / close、send / receive、restore / apply、stale の順序と対戦 ID・更新番号を比べる。通信本文やトークンは出力しない。終了後は `localStorage.removeItem("bodobako:debug")`。通信断のテストは自動で有効にする。

[networkTest](../e2e/fixtures/network.ts) は失敗時に `test-results/<テスト名>/room-events.jsonl` を出力する。各行は時刻、テスト用の席名、イベント、メッセージ種別、対戦 ID、更新番号。例えば、相手の apply と復帰した席の restore が同じ game と revision なら、両席は同じ手まで受け取っている。続いて各画面と trace で表示の違いを確認する。実際の手札は席ごとに異なる。

## 表示の回帰テスト

`npm run test:visual` は [視点変更・やり直し](../e2e/tests/game-lab.spec.ts) と [表示と操作](../e2e/tests/visual.spec.ts) を実行する。総合検証と CI の全 E2E にも含まれる。

- ロビーでは初回の名前入力を1440×900、名前設定後のルーム参加を390×844で撮影する。ライトとダークの両方で見出し、背景透過の画像、入力欄、ゲーム一覧の先頭を比較する。
- ブラフィットの一騎打ち、コヨーテの10人卓、ハイパーロボットの解答中を固定する。320×568、390×844、639×844、640×844、844×390、768×1024、1440×900 でレイアウトと操作を検査。390 と 1440 では Chromium、等倍、ローカルの Noto Sans JP、アニメーションなしで [基準画像](../e2e/screenshots/chromium) と照合する。差分率の上限は 0.2%。
- 1440×900と390×844で、あいうえバトルの2人に命中した回答、シティチェイスの警察が選べる交差点とビル、ニャーメンズの公開札と置き先を基準画像と照合する。
- ブロックスは1440×900のライト、トライゴンは390×844のダークで、4色の駒が混在する中盤の盤面と手持ちを比較する。画面全体に加え、盤面だけを色差のしきい値0.05で比較し、駒の表面が均一で外周だけに陰影が付くことを確認する。動きを減らした静止画でも直前の緑の駒だけに白い輪郭が付く。
- チャオチャオは1280×720で4人の吊り橋と宣言欄を撮影する。1024×600・1440×900・1920×1080でも橋と操作欄が重ならず、宣言後に看板と移動先が切り替わることを確認する。
- 390×844ではライト・ダークの共通プレイヤー欄の色分けと手番の強調、ナナの手札とMIN/MAX、チャオチャオの橋と宣言欄、音速飯点の「注文開始」の看板、皿と横一列の手札も照合する。
- 失敗時は test-results の expected / actual / diff と trace を確認。意図した変更だけ、検証環境の Linux と同じ Playwright バージョンで `npm run test:visual -- --grep bluffit --update-snapshots=changed` のように更新し、差分を目視確認した上で再実行する。通常実行では画像を作成・上書きしない。
- 固定フォントによる比較と別に、製品のフォントを確認する場合は `npm run dev` を使う。外部フォントは読み込み完了後に適用し、取得できない環境ではフォールバックになる。WebKit で外部フォントの通信を遅らせたときも、ブロックスのピースを選んだ前後で盤面の位置と大きさが変わらないことを確認する。

## スマホでの対戦

`npm run test:e2e -- mobile-` でタッチ操作を検証する。ゲームタブを開いたまま、次の行動を判断できるか、選び直しや次の手番への移行ができるかを確認する。

| 対象 | 主な確認点 |
| --- | --- |
| [全ゲーム共通](../e2e/tests/mobile-layout.spec.ts) | 長い名前を使う多人数卓で、幅320・639・640pxと横持ちの間を切り替え、横にはみ出さずプレイヤー欄から盤面へ戻れること。縦横どちらでもカードのアバターをタップして参加者情報を読めること |
| [あいうえバトル、ナナ、チャオチャオ、コヨーテ、ブラフィット](../e2e/tests/mobile-table.spec.ts) | 相手の公開情報、文字や手札の選択、回転後の入力、宣言、判定、再戦 |
| [ブロックス、ブロックストライゴン](../e2e/tests/mobile-blokus.spec.ts) | 4人の担当色と残りマス、拡大、仮置き、向き変更、確定 |
| [シティチェイス](../e2e/tests/mobile-maps.spec.ts) | 画面回転後のヘッダーと地図、ヘリの仮置きと取り消し |
| [クアックサルバー](../e2e/tests/game-quacks.spec.ts) | 調合中のルール検索、鍋の座標と拡大、4席の表示テーマ、候補の秘匿、画面回転と注文の維持、9回の対戦・復帰・再戦 |
| [ハイパーロボット](../e2e/tests/mobile-maps.spec.ts) | 画面回転後も目的地チップが盤面中央にあり、色の選択と移動先が保たれること。ギブアップの取消、獲得後の次の目標、10人卓での宣言更新と一覧の操作 |
| [ニャーメンズ、音速飯点](../e2e/tests/mobile-cards.spec.ts) | 仲間や相手の状況、手札の提出、修理と補充、端にある札の操作 |
| [ナナ、チャオチャオ、ハイパーロボットの終局](../e2e/tests/mobile-results.spec.ts) | 最大人数（上限のないハイパーロボットは10人）で最後の手を実行し、縦横どちらでも全員の成績と再戦・退出の操作が見えること |

対戦中の退出も試す。プレイヤー欄や遊び方を開いている最中、回答確認・初期配置・カウントダウン中でも、終了したらゲームタブへ戻り、操作中の表示が再戦・退出を覆わないことを確認する。

[Game Lab](development.md#game-lab) では最少・最大人数の両方で試す。縦持ちの幅639pxまでは下部タブ、640pxからは右のプレイヤー欄が現れる。横持ちで幅520〜1023pxかつ高さ540px以下なら右端の縦タブに替わる。320×568・390×844の縦持ちと568×320・667×375・844×390の横持ちで、タブと操作ボタンの重なり、画面外の手札、長い名前、モーダルを確認する。
