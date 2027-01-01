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

`npm run dev` はローカル Worker と Vite をまとめて起動する。開発中は [Worker の paths](../packages/worker/tsconfig.dev.json) と [Vite の alias](../packages/client/vite.config.ts) で shared のソースを直接監視し、テスト時の dist 再生成は影響しない。Ctrl+C で停止。ログの Client URL を開く。通常 checkout は 127.0.0.1 の 5173 / 8787、リンクした Worktree は絶対パスから決めたポートを使用。API 接続先はローカル Worker に合わせる。手動対戦のデータは各 checkout の `packages/worker/.wrangler` 配下に保存される。

Playwright は同じ checkout でも別ポート、実行ごとの一時ストレージを使い、既存サーバーは再利用しない。Wrangler 3 の開発用レジストリも手動用は Worktree とポート別、E2E は実行ごとに分ける。同じ checkout で複数の E2E を同時起動せず、並行作業は Worktree に分ける。衝突時は起動前に次の環境変数で上書きできる。

- 手動用は `BODOBAKO_CLIENT_PORT`, `BODOBAKO_WORKER_PORT`, `BODOBAKO_INSPECTOR_PORT`
- E2E 用は `BODOBAKO_E2E_CLIENT_PORT`, `BODOBAKO_E2E_WORKER_PORT`, `BODOBAKO_E2E_INSPECTOR_PORT`

Codex の [ローカル環境設定](../.codex/environments/environment.toml) からも同じセットアップと検証を呼び出せる。Node の指定バージョンは事前にインストールしておく。

## ローカル D1

`npm run dev` と Playwright はそれぞれのストレージに [SQL](../packages/worker/migrations/0001_user_data.sql) を適用してから Worker を起動する。`database_id` は本番用の識別子だが、`--local` では端末内のデータを使う。開発・テストに `--remote` を指定しない。テーブルの作成・変更は新しい連番ファイルにする。

```bash
cd packages/worker
npx wrangler d1 migrations create USER_DB change_name
npx wrangler d1 migrations list USER_DB --local
npx wrangler d1 migrations apply USER_DB --local
npx wrangler d1 execute USER_DB --local --command 'SELECT COUNT(*) FROM users'
```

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
| `USER_WRITES_DISABLED` | `1` の間はユーザー情報の更新と招待送信に 503 を返す。通常は未設定 |

移行時に書き込みを止める場合、全経路の Worker で `USER_WRITES_DISABLED=1` を有効にし、切替前のリクエストが完了してからバックアップを取る。プロフィールの参照、ルームの作成や対戦は継続できる。

## デプロイ（Cloudflare）

**R2 からの初回切替では [ユーザーデータ移行・ロールバック](user-migration.md) の順序を守る。** 空の D1 に接続した Worker を先に公開すると、既存ユーザーの再登録や別コードの発行につながる。ゼロ UUID は本番では使えない。[無料枠と運用の目安](d1-usage.md)も確認する。

本番の通常更新は main へのマージで Workers Builds と Pages が自動配信する。DB のスキーマ変更は自動適用されない。対象アカウント・D1 の ID とスキーマを確認し、DB 変更前にバックアップと復旧点を確保する。適用済みの SQL を書き換えず、旧 Worker と共存できるマイグレーションをマージ前に適用する。破壊的変更は別のリリースに分ける。

```bash
# 1. D1 の履歴を確認し、承認済みの変更を適用する
npx wrangler d1 migrations list USER_DB --remote --config packages/worker/wrangler.toml
npx wrangler d1 migrations apply USER_DB --remote --config packages/worker/wrangler.toml

# 2. 手動配信が必要な場合のみ、検証済みのリビジョンから Worker を更新する
npx wrangler deploy --config packages/worker/wrangler.toml

# 3. Cloudflare Pages のビルド設定（本番では既存の API URL と環境変数を維持する）
#    ビルドコマンド: npm run build
#    出力ディレクトリ: packages/client/dist
#    環境変数（Cloudflare Pages の設定画面で入力）:
#      VITE_API_URL=https://bodobako.YOUR_SUBDOMAIN.workers.dev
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

## Game Lab

`npm run lab` で Worker、認証、外部フォントを使わずに起動できる。通常の `npm run dev` でも同じ Client URL の `/__dev/games` を使える。両コマンドの手動用ポートは共通。開発専用のルートと再生コードが本番に入ると client ビルドが失敗する。

- 全ゲームの初期画面は `/__dev/games/<id>/initial`。画面サイズと視点を選び、実際の操作で進める。別の席に切り替えても確定した手は残る。「1手戻す」は試した手を1件取り消し、「初期化」は指定した局面に戻す。
- ヘルパゴスの `/__dev/games/hellapagos/vote` は2日目に食料が4人分不足した12人卓。a で一番下の長い名前の席を選び、画面を回転してから投票する。別の席に切り替えると、開票前は誰に投票したかが隠れる。
- `/__dev/games/<id>/full` は最大人数と20文字の名前で開始する。人数上限のないゲームは10人で確認する。`?board=1` を付けると検証用の枠を外した盤面を直接開ける。
- `/__dev/games/aiuebattle/battle` は5人の攻撃開始時。a で「か」を選ぶと2人の回答に命中する。`/__dev/games/ciao-ciao/challenge` は a の「4」の宣言に b が返答する場面。
- `/__dev/games/citychase/pursuit` は4人の第4ラウンド。a の H1 で2行4列を捜索すると痕跡が見つかる。`/__dev/games/citychase/escape` は犯人 d が未訪問のビルを選んで逃げる場面。
- `/__dev/games/sonic-restaurant/order` は6人で「チャー」「シュー」を重ねた局面。a の「メン」で料理を完成できる。
- `/__dev/games/coyote/bid` は10人で、長い名前の2席が続けて手番になる局面。c が「123」を宣言し、d が判断する。
- ナナ、チャオチャオの `finish` は最大人数での終局直前。それぞれ「確認してセット獲得」、「信じる」で成績を確認できる。
- `/__dev/games/blokus/midgame?board=1` と `/__dev/games/blokus-trigon/midgame?board=1` は[各色8手を置いた4人卓](../packages/client/src/dev/blokus.ts)。緑の直前の駒と、次の青の仮置きを同時に確認できる。手を確定すると強調が青に移る。
- [ハイパーロボット](games/hyper-robot.md)の `full` と `finish` は長い名前を含む10人卓。後者では中央の赤い炎に対応する F14 へ、赤いロボットを下・右の順に動かすと終局し、解答の振り返りを試せる。Game Lab の残り秒数は再生時点の値に固定する。実時間での自動進行は Worker に接続して確認する。
- `/__dev/games/bluffit/duel?viewer=c&size=390x844` は一騎打ちを第三者から見る。a は防衛側、b は挑戦者。`/__dev/games/coyote/eliminated` は脱落後、`/__dev/games/coyote/full` は10人と長い名前、`/__dev/games/hyper-robot/solving` は固定盤面の解答中。
- `/__dev/games/nyamens/selection` はニャーメンズで出目が2のとき。a と b で1枚ずつ選び、a が修理を確定する前後で相手の札が公開されるタイミングを確認できる。`bonus` は追加補充で a の手札が7枚になった局面。
- ニャーメンズの5人卓は `/__dev/games/nyamens/roll` で当番のサイコロ、`repair` で公開カードの配置、`vote` で失敗後の投票を試せる。`wolf` は全員が1枚を提出、`bear` は b が1人を指名する局面。`tuning` はシロクマの後にチューニングを引いた局面で、b がアップの25と手札の20を交換したら、c に切り替えてシロクマを指名する。
- [タイムボム](games/time-bomb.md)の `/__dev/games/time-bomb/round` では、かえでがなつの1番を切ると第2ラウンドへ進む。なつの視点に切り替えて配り直し後の内訳と手番を確認できる。`finish` は第4ラウンドの最終手、`absent` はボマー団不在の4人卓。
- [クアックサルバー](games/quacks.md)の `/__dev/games/quacks/brew` は第4回、A席の白合計6・末尾 #15・判定 #16。`buy` は予算15の購入、`extra` はA席だけが見られる5枚、`tubes` は試験管面の同時公開、`names` は4人同名、`finish` は第9回の最後のダイスを試せる。判断を単独で確認するには `retry`（やり直し）、`burst`（全員バースト）、`reds`（保留した赤）、`dice`（2投ずつ）を開く。[局面の手順](../packages/client/src/dev/quacks.ts)で抽選と合法手を指定し、通常のルールを通して再生する。
- URL に `board=1` を付けると操作パネルなしで表示する。再読み込みで追加した手はリセット。プレビューは架空の席を使い、ルームの作成、招待、再戦や自動復帰は再現しない。通信の検証は [実対戦のテスト](testing.md) を使う。
- [局面定義](../packages/client/src/dev/scenes.ts) にプレイヤー、シード、合法手の列を追加する。[再生処理](../packages/shared/src/testing/replay.ts) は通常の入力検証と勝敗判定を使い、盤面には選択した席の表示データだけを渡す。テストデータには実際の対戦記録や認証情報を含めない。

## AI 対戦の収録

[対戦の収録と動画制作](studio/README.md) に、ヘルパゴスの独立した席、保存済みの対戦の再生、音声と映像の生成手順がある。対戦の原本と制作素材は元のチェックアウトの `.studio/` に置き、Game Lab やビルド成果物に含めない。別の Worktree で既存素材を使うときだけ [npm run studio:link](studio/README.md#worktree-で素材を共有する) を実行する。
