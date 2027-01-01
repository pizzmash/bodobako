# 本番ユーザーデータを R2 から D1 へ移す

**以下は作業承認後の手順。** 本番のバックアップ取得、DB 作成・変更、デプロイ、復旧、データ削除、契約変更はそれぞれ許可された範囲でのみ行う。コードをマージするだけでは移行は完了しない。本番では main に入れると Workers Builds と Pages が自動配信する。切替中は main の更新を保留し、他のデプロイが進んでいないことを確認する。別ブランチのデプロイも調整する。

既存の `bodobako-user-data` を残し、新しい空の D1 に入れる。二重書き込みは行わない。旧 R2 版と新 D1 版の両方でユーザー更新を止めて照合し、**書き込み再開までは R2 を正本にする**。再開後の正本は D1。ルームの作成・WebSocket・対戦データには手を加えない。デプロイ時は接続し直しが発生し得るので対戦の少ない時間を選ぶ。

## 移す内容と停止条件

| R2 のキー | D1 | 検査 |
| --- | --- | --- |
| `users/{uid}/profile.json` | `users` | キーと UID、表示名、コード、写真 URL、作成・更新時刻、装飾とお気に入りの有無・順序。古いゲーム ID も保持 |
| `friendcodes/{code}` | `users.friend_code` と `friend_code_aliases` | 表示コードと本人の UID の一致が必須。同じ UID を検索できる別コードも移す。所有者がいない、表示コードの欠落や他人との衝突がある場合は停止 |
| `following.json` と `followers.json` | `follows` | 一方向ごとに両リストの一致、参照先、重複、自己参照と両方の並び順 |
| `invites.json` | `invites` | 送受信者、招待 ID、送信者名、部屋、ゲーム、既読状態と日時。期限切れも保持し、200件超や重複した未読は要確認 |
| `users/{uid}/avatar` | `avatars` | 本人の写真 URL と実体の対応、MIME・構造・寸法・デコード、全バイト。縮小を承認した場合は変換後の全バイト |

旧リスト自体の `updatedAt` と R2 のメタデータは原本バックアップに残す。アプリが参照しないリストの更新時刻は D1 の行には持ち込まない。ユーザー用の公開管理 API は作らず、[移行 CLI](../scripts/user-migration/cli.ts) が [R2 List](https://developers.cloudflare.com/api/r2/objects/methods/list/)・[Get](https://developers.cloudflare.com/api/r2/objects/methods/get/) と [D1 Query](https://developers.cloudflare.com/api/d1/methods/query/) を使う。

- 認識できないキーやフィールド、孤立画像、不整合がある場合は切替禁止。バックアップを変更せず、暗号化された端末上だけで内容を確認する。旧版は2つのフォローリストを独立に更新していたため、片側だけの関係を自動で承認・削除しない。判断を記録し、承認された補正を移行処理とテストに追加してやり直す。実データや UID をチケット、チャット、画面共有、テストやログに出さない。
- 64 KiB 超の画像は既定で停止する。原本を保管し、変換への明示的な合意を得た場合に限って、以降の `dry-run`・`import`・`verify` すべてに `--resize-oversized` を加える。長辺128px以内、縦横比維持、JPEG は JPEG、それ以外は透過を扱える WebP に変換する。64 KiB 以下は再圧縮しない。アニメーション、4,096px 超、形式不正など変換に適さないものは個別に確認し、合意なく静止画化・破棄しない。元画像の URL とバージョンは引き継ぐため、キャッシュ済みの原画像は最長1時間表示され得る。
- バックアップは全オブジェクトを収めた SQLite ファイル。作成前後のページ付き一覧、取得した ETag とサイズ、保存後の件数と SHA-256 を照合する。ファイルは上書きしない。中断したファイルは移行元にできない。R2 一覧は1ページ最大1,000件で、最終ページではページ情報自体が省略されることがある。単一パートの32桁の ETag は圧縮による表記の違いを取り除き、展開後の本文の MD5 と照合する。ハッシュは誤破損検出用であり暗号化や改ざん防止の代わりにならない。

## 1. 準備と予行

リポジトリ直下で [開発環境](development.md) を準備し、`npm run check` と `npm run verify` を実行。ローカルの架空データだけなら `npm run test:user-migration` を使える。実データを使う場合は Git 管理外のアクセス制限された暗号化ボリュームに専用ディレクトリを作る。以下は同じシェルで実行し、失敗時は次へ進まない。

- `SAFE` は暗号化ボリュームの絶対パス。平文の SQLite、ローカル D1、エクスポート、ログはすべて保護対象。共有端末・同期ディレクトリ・CI は使わない。バックアップを別の安全な場所にも暗号化保管し、復元テスト後に保管期限と責任者を記録する。
- シークレット管理ツールから `CLOUDFLARE_ACCOUNT_ID`、`BODOBAKO_R2_READ_TOKEN`、`BODOBAKO_D1_TOKEN` を必要な工程だけ環境に渡す。Wrangler は別途承認済みの認証で操作する。認証値は引数、Git、.env ファイル、シェル履歴に入れず、デバッグログ・HTTP 本文の記録とシェルのトレースを無効にする。
- R2 の CLI には Cloudflare REST API 用の読み取り専用 Bearer トークンを使う。[トークンの説明](https://developers.cloudflare.com/r2/api/tokens/)ではバケット別の Object Read only は S3 互換 API 専用。S3 の Access Key ID や Secret Access Key はこの CLI に渡さない。REST の `Workers R2 Storage Read` はアカウント単位で他のバケットも読めるため、範囲を承認・確認し、短い有効期限と接続元制限を設ける。権限が不足したら停止し、書き込み権限は追加しない。
- D1 の CLI には同じアカウントの [D1 Query](https://developers.cloudflare.com/api/d1/methods/query/) 用トークンを使う。照合には `D1 Read`、投入時のみ `D1 Write` を使う。CLI は対象 DB の UUID を設定ファイルと突き合わせてから D1 に接続する。
- [無料枠](d1-usage.md)の残量・既存 DB 数を確認する。予行も [R2 の Class A 一覧・Class B 取得](https://developers.cloudflare.com/r2/pricing/) を消費する。R2 の契約中は無料枠を超過する操作を避ける。CLI は [API 制限](https://developers.cloudflare.com/fundamentals/api/reference/limits/) を考慮し直列で呼び出す。429 の場合は他の処理も確認して制限解除を待つ。

```bash
set +x
set -eu
umask 077
export NODENV_VERSION=$(cat .node-version)
export WRANGLER_SEND_METRICS=false
OPS=$(mktemp -d "${SAFE:?暗号化ボリュームを指定}/bodobako.XXXXXXXX")
export WRANGLER_LOG_PATH="$OPS/wrangler-logs"
CFG=packages/worker/wrangler.toml
PRE="$OPS/pre.sqlite"
FINAL="$OPS/frozen.sqlite"

npm run --silent users:migrate -- backup --remote --snapshot "$PRE"
npm run --silent users:migrate -- dry-run --snapshot "$PRE"

mkdir -m 700 "$OPS/rehearsal"
npx wrangler d1 migrations apply USER_DB --local --config "$CFG" --persist-to "$OPS/rehearsal"
npm run --silent users:migrate -- import --local "$OPS/rehearsal" --snapshot "$PRE"
npm run --silent users:migrate -- verify --local "$OPS/rehearsal" --snapshot "$PRE"
npm run --silent users:migrate -- import --local "$OPS/rehearsal" --snapshot "$PRE"
```

`dry-run` は外部通信・D1 更新をせず、メモリ上の SQLite に同じ DDL を適用する。件数、旧コード数、未読数、画像バイト数、縮小件数、見積容量 `pageBytes` と書き込み `estimatedWrites` を確認する。予行の初回 `inserted` は5テーブルの行数の和。R2 のコード数がプロフィール数と旧コード数の合計に一致することも確認する。照合は `verified: true`、再実行は `inserted: 0` が合格。ローカル D1 は Wrangler 3 の `--persist-to` と同じ親ディレクトリを指定する。実データを開発用 Worker に接続しない。

### 予備取得中に更新や通信中断があった場合

CLI はリクエストを350 ms 以上あける。初回取得で1万オブジェクトを読むと少なくとも約58分かかる。認証・通信や更新の問題を確認してから、次のように**別名で再取得**する。稼働中の取得を成功させられない場合は、更新停止を前倒しするか、安全に予行できる時間帯にやり直す。

```bash
BASE="$PRE"
PRE="$OPS/pre-retry.sqlite"
npm run --silent users:migrate -- backup --remote --base "$BASE" --snapshot "$PRE"
npm run --silent users:migrate -- dry-run --snapshot "$PRE"
```

途中まで取得して正常に閉じたファイルは、未完了の印とハッシュを検査して `--base` にだけ使える。新たに一覧を取得し、キー、更新時刻、ETag、サイズが一致するオブジェクトだけ再利用する。削除分は除外し、追加・変更分は再取得する。強制終了、破損、取得件数ゼロなどで検査を通らなければ `--base` を外して新しいパスに取り直す。成功後は確定した `PRE` でローカル予行に戻る。

## 2. 移行先の準備

以下は移行先を新設するときだけ、承認後に1回実行する。既存の本番 DB に初期データを再投入しない。別アカウントへの誤投入を避けるため、Wrangler のアカウント、対象 Worker 名 `bodobako`、DB 名と UUID を照合する。

```bash
npx wrangler d1 create bodobako-users --location apac --config "$CFG"
```

発行された UUID を `$CFG` の `USER_DB` の `database_id` と環境変数 `BODOBAKO_D1_ID` の両方に設定する。通常のローカル検証では設定済みの UUID を変更せず、必ずローカルのストレージを使う。DB ID は認証トークンではない。以後のデプロイでも同じ ID を使う。R2 のバインディングを D1 版に追加しない。

```bash
npx wrangler d1 migrations list USER_DB --remote --config "$CFG"
npx wrangler d1 migrations apply USER_DB --remote --config "$CFG"
npx wrangler d1 execute USER_DB --remote --config "$CFG" --command "SELECT hex(unhex('00FF')) AS blob_check, (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM friend_code_aliases) AS aliases, (SELECT count(*) FROM follows) AS follows, (SELECT count(*) FROM invites) AS invites, (SELECT count(*) FROM avatars) AS avatars, (SELECT count(*) FROM user_import) AS imports"
npx wrangler d1 time-travel info USER_DB --config "$CFG"
npx wrangler deploy --dry-run --config "$CFG" --var USER_WRITES_DISABLED:1
```

空の状態のブックマークを保護して記録する。`blob_check` が `00FF` で、すべての件数がゼロであることを確認し、異なれば停止。`d1_migrations` に [初期スキーマ](../packages/worker/migrations/0001_user_data.sql)、[送信者の索引](../packages/worker/migrations/0002_invite_sender_index.sql)、[移行管理](../packages/worker/migrations/0003_user_import.sql)、[旧フレンドコード](../packages/worker/migrations/0004_friend_code_aliases.sql) の4件が順にあることを確認。D1 の [SQL マイグレーション](https://developers.cloudflare.com/d1/reference/migrations/) と RoomSession の DO マイグレーションは独立している。

## 3. R2 を更新停止し、最後のバックアップを確定する

本番稼働中の Git リビジョンを `LIVE_SHA`、切替前の Worker バージョン ID を `R2_LIVE_VERSION`、公開 Worker の URL を `API` に控える。旧版用の停止機能はコミット `19737a2` に分けた。**現に稼働中の R2 版**にこの変更だけを適用する。並行開発中のルーム処理を古いリビジョンで上書きしない。履歴を squash する場合は事前に停止用コミットまたはパッチを保管する。

```bash
git worktree add --detach "$OPS/r2-release" "${LIVE_SHA:?稼働中のリビジョンを指定}"
(
  cd "$OPS/r2-release"
  git cherry-pick --no-commit 19737a2
  # 元の設定に preview_urls がない版向け。トップレベルで無効にする。
  sed -i '/^compatibility_flags = /a preview_urls = false' "$CFG"
  export NODENV_VERSION=$(cat .node-version)
  npm run setup
  npm test -w packages/worker -- userMaintenance
  npx wrangler deploy --dry-run --config "$CFG" --var USER_WRITES_DISABLED:1
)
```

競合やテスト失敗があれば停止。差分が書き込み停止機能とバージョン別 URL の停止だけで、旧版の `USER_DATA` が元の R2 を指すこと、ルート・環境変数・DO の設定に意図しない差分がないことを確認後、承認済みの旧版を配信する。

```bash
(cd "$OPS/r2-release" && npx wrangler deploy --config "$CFG" --var USER_WRITES_DISABLED:1)
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT "$API/users/me"
curl -sS -o /dev/null -w '%{http_code}\n' -X POST "$API/rooms/AAAA/invites"
curl -fsS "$API/health"
```

1. 停止中の旧版の ID を `R2_FROZEN_VERSION` として記録。全ドメイン・ルートで旧版の停止版に100%切り替わり、上の認証なしの更新確認が両方 503、ヘルスチェックが成功するまで待つ。認証トークンを送らない。更新の再開後は同じ確認が 401 になる。
2. 別の書き込み元、[旧バージョンの URL](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)、外部ツールや自動ジョブからの書き込みも止める。旧リクエストが完了し、R2 の書き込みが止まったことを確認する。デプロイの完了表示だけで判断しない。初回登録、表示名・写真・カード・お気に入りの更新、フレンド更新、招待送信・既読化はこの間失敗する。プロフィール取得や入室は続けられる。
3. 最終取得を行う。予備分がなければ `--base "$PRE"` を外す。追加・削除も含め、確定時の一覧に合わせる。R2 の[整合性モデル](https://developers.cloudflare.com/r2/reference/consistency/)にかかわらず、一覧の複数ページと個々の取得全体はトランザクションにならないので、停止を維持する。

```bash
npm run --silent users:migrate -- backup --remote --snapshot "$FINAL" --base "$PRE"
npm run --silent users:migrate -- dry-run --snapshot "$FINAL"
npm run --silent users:migrate -- check-source --remote --snapshot "$FINAL"
```

予行との差分を確認し、確定分を別の暗号化保管先にも複製して読み出せることを確認。移行予算を超えそうなら投入前に中止するか、停止期間と日をまたぐ運用について合意する。

例として、架空の1,000人・片方向フォロー10,000件・招待2,000件（未読1,000件）・8 KiB の画像500件では、R2 の5,500オブジェクトが D1 で13,500行になった。索引と移行管理を含む見積もりは43,002行書き込み。ローカル D1 で投入済みバッチの応答消失と予算到達から再開し、照合・再実行後の累計も43,002行だった。DDL は別に見込む。同じ比率で2,000人なら約86,000行となり、1回の既定予算を超える。

## 4. D1 投入、照合、切替

```bash
npm run --silent users:migrate -- import --remote --writes-frozen --write-budget 80000 --snapshot "$FINAL"
npm run --silent users:migrate -- verify --remote --snapshot "$FINAL"
npx wrangler d1 time-travel info USER_DB --config "$CFG"
```

- `--writes-frozen` は運用者による確認。コマンド自体に書き込みを止める機能はない。`--write-budget` は1回分の概算上限（7〜80,000、既定80,000）。当日の残枠から十分な余裕を引いた値にする。自動でアカウント全体の残枠を取得する機能はない。
- 取り込み前後と検証前後に R2 一覧を再照合する。D1 の初回は空の DB に限定。各バッチの SQL はパラメータ化し、画像は16進数を文字列パラメータで渡して `unhex` で BLOB にする。投入時は既存のユーザーデータを上書き・削除しない。
- 通信中断や予算到達時は停止を維持し、原因解消後に**同じファイル・同じ変換指定**で再実行する。既存行を主キー順で比較し、一致した続きだけ入れる。別のバックアップ、行の不一致、異なるスキーマでは停止。完了記録後の再投入は照合だけで、稼働後の削除や変更を巻き戻さない。
- 旧コードを含む5テーブルを読み戻し、全列・画像のバイト列・行数を比較し、`PRAGMA foreign_key_check` も確認する。件数と `verified: true` を確認し、投入後のブックマークを保管。エラー時は次に進まない。

次に **D1 の書き込みを止めたまま** 配信する。旧版と新版で書き込み先が分かれる段階配信は行わない。

```bash
npx wrangler deploy --config "$CFG" --var USER_WRITES_DISABLED:1
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT "$API/users/me"
npm run --silent users:migrate -- verify --remote --snapshot "$FINAL"
```

D1 停止版の ID を `D1_FROZEN_VERSION` に記録。全経路で更新が 503 を返すことを確認する。公開プロフィールと画像を原本と比較し、フレンド・招待・お気に入り・装飾も照合する。ログイン操作には許可されたテストアカウントだけを使う。ゲストのルーム作成・参加・開始・再接続も確認する。D1 バインディングだけがユーザーデータの保存先で、R2 版にトラフィックが残っていないことを確認する。ここまでがデータの逆移行なしで旧版へ戻せる区間。

本番の自動配信を使う場合、ここで検証済みのリビジョンと main の差分を最終確認する。別の変更が入っていなければ、停止フラグのない D1 版を main にマージし、Workers Builds と Pages の成功、Worker の実際の割り当てとバインディングを確認する。**マージ後は更新が再開し得る。** 以下の手動デプロイは自動配信を使わない場合に行う。

```bash
npx wrangler deploy --config "$CFG" --var USER_WRITES_DISABLED:0
curl -sS -o /dev/null -w '%{http_code}\n' -X PUT "$API/users/me"
```

認証なしの確認が 401 になったら、承認済みのテストアカウントで表示名・画像変更と初期化・相互申請と解除・待機室からの招待と既読・設定変更を確認する。Cloudflare Pages は [通常の手順](development.md) で同じ API URL に配信する。旧クライアントからも同じ HTTP API を使える。以後は更新によって確定スナップショットと差が生じるため、正常性はテストアカウントと集計・メトリクスで確認する。

## ロールバック

**D1 の更新を再開する前** は R2 の停止版に戻す。外部からも R2 に更新がなかったか確認し、旧版の読み取りが正常であることを確認してから旧版の更新を再開する。

```bash
npx wrangler rollback "${R2_FROZEN_VERSION:?停止中のR2版ID}" --config "$CFG"
npm run --silent users:migrate -- check-source --remote --snapshot "$FINAL"
npx wrangler rollback "${R2_LIVE_VERSION:?元のR2版ID}" --config "$CFG"
```

`FINAL` の取得前なら、更新停止の原因を確認して元の R2 版に戻す。R2 が変化していたら差分の原因を調べ、新しいバックアップと空の D1 でやり直す。既に書き込んだ D1 は調査用に保護する。Worker の[ロールバック](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)は DB やバケットの内容を巻き戻さない。古いバージョンやバインディングが使用不能なら、保管した該当版を同じ設定で再ビルドして配信する。

**D1 の更新を再開した後** は R2 へ直接戻さない。古い R2 のまま戻すと新規登録や変更・削除が欠落する。まず D1 停止版へ戻し、進行中の書き込みが終わってから最新の D1 を退避する。

```bash
npx wrangler rollback "${D1_FROZEN_VERSION:?停止中のD1版ID}" --config "$CFG"
npx wrangler d1 time-travel info USER_DB --config "$CFG"
npx wrangler d1 export USER_DB --remote --config "$CFG" --output "$OPS/incident.sql"
```

- Worker 側の不具合なら、同じ D1 に接続する正常な版で修正・確認し、停止を解除する。別バージョンへの変更で DO マイグレーションを巻き戻さない。
- DB 破損なら退避と復旧点の確認後、**別途復旧の承認を得て** [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) を使う。Free の復旧可能期間は7日。復元先より後の更新は失われ得る。先に最新の退避データと突合し、追加・変更・削除を反映する手順を検証する。復元操作が返す取り消し用ブックマークも保管する。

```bash
npx wrangler d1 time-travel restore USER_DB --bookmark "${RESTORE_BOOKMARK:?承認済みの復旧点}" --config "$CFG"
```

- [SQL エクスポート](https://developers.cloudflare.com/d1/best-practices/import-export-data/)には個人情報と画像が含まれる。大きな BLOB の16進表記は SQL 1文の上限を超える場合がある。未検証のダンプ一括投入は避け、隔離環境で復元と全件照合を確認する。D1 更新後にどうしても R2 に戻す場合は、差分の逆移行・検証を別途設計、承認してから行う。この CLI は R2 へ書き込まない。

## R2 を解約できる条件

1. 全経路の現行 Worker、CI、プレビュー、外部ジョブと他サービスから R2 の利用がなく、旧版の再配信が不要になっている。過去の DO マイグレーション履歴は残す。
2. 正常な更新・対戦、D1 の日次消費量・容量・エラー率を通常時とピーク時に観測し、合意した監視期間に問題がない。R2 のアクセスが止まっている。
3. 確定時の R2 原本と稼働後の D1 バックアップを暗号化保管し、復元可能性と保管期限を確認済み。R2 に依存しない復旧手順がある。移行用のトークンを失効し、一時ファイルは保管方針に従って処理する。
4. アカウント全体のバケット、未完了のマルチパートアップロード、通知、他契約との依存関係と未精算額を確認する。**データ削除、バケット削除、契約解除は別途明示的な承認が必要**。承認後に[公式の削除条件](https://developers.cloudflare.com/r2/buckets/delete-buckets/)を満たし、ダッシュボードで契約と請求の状態を確認する。バインディングの削除だけでは契約は解除されない。
