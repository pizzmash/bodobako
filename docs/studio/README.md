# ボド箱の AI 対戦と動画制作

## 次の動画を作るとき

- [`$bodobako-play`](../../.agents/skills/bodobako-play/SKILL.md) は新しい対戦の収録を担当する。対戦だけなら記録の検算で終了する。
- [`$bodobako-video`](../../.agents/skills/bodobako-video/SKILL.md) は保存した試合の編集、試写、投稿素材を担当する。同じ試合を直すときは収録名を指定する。

| ゲーム | 対戦を収録する | 編集・試写・梱包 |
| --- | --- | --- |
| クアックサルバー（収録2〜4席、動画4席） | [卓の開始と局面ごとの選択](../../.agents/skills/bodobako-play/references/quacks.md) | [調合・購入・同時公開・最終計算](../../.agents/skills/bodobako-video/references/quacks.md) |
| タイムボム（５席） | [基本ルールの収録](../../.agents/skills/bodobako-play/references/time-bomb.md) | [伏せ札・切断・推理と正体公開](../../.agents/skills/bodobako-video/references/time-bomb.md) |
| ニャーメンズ（５席） | [卓の開始と公開範囲](../../.agents/skills/bodobako-play/references/nyamens.md) | [数字札・イベント・推理と開票](../../.agents/skills/bodobako-video/references/nyamens.md) |
| ヘルパゴス（色駒版は５席） | [独立席と卓の開始](../../.agents/skills/bodobako-play/references/hellapagos.md) | [物資・交渉と投票](../../.agents/skills/bodobako-video/references/hellapagos.md) |

新規の依頼例

> $bodobako-play でクアックサルバーの基本面・薬剤セット1を4人で収録し、$bodobako-video で初めての人向けに9回の対戦を解説して。

> $bodobako-play でタイムボムを５人で収録し、$bodobako-video で初見向けの解説動画にして。１人の視点で正体を推理できるようにして。

> $bodobako-play でニャーメンズを５人で収録し、$bodobako-video でプレイと解説の動画にして。５人は自分の陣営の勝利を目指す。役職は開票まで伏せて。

> $bodobako-play でヘルパゴスを５人で新しく収録し、$bodobako-video でYouTube用の動画にして。全員が自分の勝ちを目指す。最初に冒頭と取引の場面を試写して。

再編集の依頼例

> $bodobako-video で island02 の交渉を見直して。誰が何を知って弾を渡したか、初見で追えるようにして。

仕組みを調べるときは[設計](design.md)と[素材の利用条件](credits.md)を参照。過去の制作記録は[初回](progress.md)、[再戦](island02.md)、[再編集](recut.md)、[初見向けの改善](viewer.md)に分けている。

## どこから始めるか

| 目的 | 必要なもの | 手順 |
| --- | --- | --- |
| 完成映像を見る | MP4 | 通常の動画プレイヤーで開く。日本語字幕は映像内にも表示済み |
| 投稿用に２戦目を再生成する | 色駒の回の制作資料 | [本編の編集と再生成](viewer.md)。投稿向けの動画と概要欄に制作資料への案内を入れない |
| 編集時に発言と手札を照合する | 色駒の回の制作資料 | `guide.html` と `film/movie.mp4` の位置関係を保つ。「会話」で話者や宛先を絞り込める。日付と色を選ぶとその人の手番に移動できる |
| 章から再生し、資料をたどる | 制作資料一式 | 非公開 ZIP の展開先にある `START.html`、または `.studio/収録名/index.html` を開く |
| 対戦を見直す | HTML 1枚 | `replay/editor.html` を最近の Chromium で直接開く。ローカルサーバー不要 |
| 記録の検算・再生データの更新 | Node、`record.json` | `npm run studio:replay -- 収録名` |
| 同じ対戦の声や演出を変える | 編集用の素材一式、FFmpeg、必要に応じて VOICEVOX | [編集と書き出し](#編集と書き出し) |
| 新規対戦の収録 | Node、同時に稼働する独立した参加者 | [新しい対戦](#新しい対戦) |

生成物はすべてリポジトリ直下の `.studio/` に置く。対戦中の `table.bin`、復旧鍵や接続情報は配布しない。編集者用のデータは全員の秘密を含む。観戦者には `spectator.html`、特定の席にはその ID の HTML だけを渡せる。

## Worktree で素材を共有する

元のチェックアウトに `.studio/` の実体を保管する。初めて使う場合は元のチェックアウトで `mkdir -m 700 .studio` を実行する。既に素材がある場合はそのディレクトリを使う。

同じリポジトリの別の Worktree で収録・編集するときは、最初に次を実行する。

```sh
npm run studio:link
```

この Worktree の `.studio` から元のディレクトリにシンボリックリンクを作る。通常のセットアップでは共有しない。同じ参照先なら何度実行してもよい。既存のディレクトリや別のリンク、Git 管理下のファイルがある場合は上書きしない。表示された保管先と手元のデータを照合してから整理する。

- リンク先の変更・削除は全 Worktree に反映される。並行作業では収録名を分ける。共有だけを解除する場合は、リンクを作った側で `test -L .studio && unlink .studio` を実行する。
- 実体もリンクも Git の対象外。元のチェックアウトの削除や `git clean -x` で原本を失わないように、別の保管先にも非公開でバックアップする。別のクローンや PC で使う場合はバックアップからディレクトリ構成ごと復元する。

## ローカルの準備

Linux x64 での確認環境は Node 24.20.0、npm 11.19.0。最初にリポジトリ直下で以下を実行する。既にセットアップした作業ツリーなら `npm run setup` は省略できる。

```sh
export NODENV_VERSION=$(cat .node-version)
npm run setup
npm run doctor
npm run studio:test
npm run test:game -- hellapagos
```

映像には FFmpeg と ffprobe が必要。H.264（libx264）・AAC・EBU R128・silencedetect・blackdetect・freezedetect が使える構成を使う。フォントは [fonts.ts](../../scripts/studio/core/film/fonts.ts) が初回にハッシュを検査して取得する。`.studio/fonts/` が揃っていればダウンロードは発生しない。実盤の撮影は専用の Game Lab をループバックで一時起動し、ローカルの Chromium に保存済みの1視点を渡す。Firebase、既存のルーム、Worker や外部フォントには接続しない。

### 新しいセリフを合成するとき

[VOICEVOX Nemo Engine 0.26.0](https://github.com/VOICEVOX/voicevox_nemo_engine/releases/tag/0.26.0) の CPU 版を使用。既存の音声キャッシュで足りる再編集時はエンジン不要。導入する前に [利用条件](credits.md) を確認する。Linux x64 の新しい環境では以下の手順で導入できる。

```sh
mkdir -p .studio/engine
chmod 700 .studio
cd .studio/engine
curl -fL --retry 3 -o nemo.vvpp https://github.com/VOICEVOX/voicevox_nemo_engine/releases/download/0.26.0/voicevox_engine-linux-cpu-x64-0.26.0.vvpp
echo 'c28722fe4af0f52907111317c8fc33471f3bf301209e365dc50ec417dd130d56  nemo.vvpp' | sha256sum -c - &&
  python3 -m zipfile -e nemo.vvpp nemo &&
  chmod +x nemo/run
```

リポジトリ直下から別の端末で起動し、合成が済んだら Ctrl+C で停止する。ローカルログには合成文が含まれ得る。ポートを変える場合は制作する端末で `VOICEVOX_URL=http://127.0.0.1:別ポート` を設定する。

```sh
cd .studio/engine/nemo
./run --host 127.0.0.1 --port 50127 --cpu_num_threads 4 --disable_mutable_api
```

## 新しい対戦

クアックサルバーは卓の起動・再開・書き出しで `STUDIO_GAME=quacks` を指定する。初見向けの動画は勝利条件と1回の流れから始め、鍋と得点表を使って一手を追う。購入や判断の図解にもゲーム本体の材料を使う。[4人対戦の制作と再生成](quacks.md)も参照。

以下の `island` で始まる収録・編集・再生成の例はヘルパゴス向け。ニャーメンズは [専用の卓](../../.agents/skills/bodobako-play/references/nyamens.md) と [編集用 JSON・コマンド](../../.agents/skills/bodobako-video/references/nyamens.md) を使う。卓の起動・再開・書き出しに `STUDIO_GAME=nyamens` を指定する。タイムボムは [STUDIO_GAME=time-bomb の卓](../../.agents/skills/bodobako-play/references/time-bomb.md) と [切断の演出・試写](../../.agents/skills/bodobako-video/references/time-bomb.md) を参照。記録の検算以降は `record.json` の `game` を読み分ける。

Codex では、プロジェクトを開き `$bodobako-play` にゲーム・参加人数・人格・モデル・推論設定・会話・保存対象を指定する。例は「ヘルパゴス、5人、GPT-6.3-Astra medium、指定の5人格、会話あり、対戦記録とリプレイを保存」。既存の収録を使う場合は新しい卓を作らない。

1. 全席と進行役が同時に維持できることを確認する。進行役の専用の対話端末で `stty -echo; exec node --import tsx scripts/studio/room.ts new island03 0` を起動。Linux の使い捨て TTY を想定している。通常のシェルで使う場合は別端末を開き、終了後に必要に応じて `stty echo` で戻す。
2. 標準入力に `{"model":"gpt-6.3-astra","effort":"medium","cast":{"A":{"name":"アオ","profile":"穏やか"},"B":{"name":"ベニ","profile":"慎重"},"C":{"name":"チャ","profile":"好奇心旺盛"}}}` の形式で全員分を1行で送る。例は3人用。再戦時は既存の `record.json` の model、effort、cast の3項目だけを使い、前の手札や判断を渡さない。席 ID は大文字の英字で始まる英大文字・数字・下線、20文字以内。新しい収録名が必要。
3. 進行役だけが初回の port、pid、recovery、seats を受け取る。recovery は復旧と終了後の書き出しに必須。進行役だけが読める別の保管先に控え、コマンドラインや共有ディレクトリ、Git、配布物には残さない。seats は1席1回だけ使える番号。各プレイヤーに渡すのは本人分だけ。
4. [Skill の席への指示](../../.agents/skills/bodobako-play/references/hellapagos.md#席に渡す指示) に従い、各席を独立した新規スレッドで起動。親の文脈は継承させない。各自の端末が `stty -echo; exec node scripts/studio/seat.mjs ポート番号` で起動したら本人分の番号を標準入力に送る。1手ごとに当人が判断し、全員の個別取材が完了するまで他席の秘密は開示されない。進行役は停止や接続だけを扱う。
5. `kill -USR1 卓のPID` で受付状況を表示できる。接続が途切れた席は同じスレッドで再接続する。`kill -USR2 卓のPID` は**未使用の全番号**を更新する。接続済みの席はそのまま。卓が停止したら古いプロセスの停止を確認し、同じ版・収録名・ポートで `resume` を指定し復旧鍵を標準入力に送る。受理済みの入力が残り、未入力の本人だけに聞き直す。代役も抽選のやり直しも不要。スレッドが失われ、本人として戻れない場合は中断として扱う。
6. 同じ5席での感想戦が完了し、全員の完了表示を確認して卓を Ctrl+C で停止する。別の専用 TTY で `stty -echo; exec node --import tsx scripts/studio/room.ts export island03` を起動し、復旧鍵を送る。未完了の書き出しや既存ファイルの上書きは拒否される。
7. `npm run studio:replay -- island03` が全員の回答・確定手と各時点の状態を再計算し、shared の `replayGame` でも照合する。検証後、HTML と JSON が生成される。対戦だけでよければここで終了。

席の分離はローカルのアプリケーション層で行う。共有する OS の権限は別途必要に応じて分離する。ループバック以外へ公開せず、手動の上書きや複数の進行役による同じ卓の同時起動は避ける。カードの説明、交渉、割り込み、投票の入力形式は [packet.ts](../../scripts/studio/games/hellapagos/packet.ts)、合法性の正本は [shared](../../packages/shared/src/games/hellapagos/definition.ts) にある。

### 色駒で再戦するとき

参加 ID を `RED`、`BLUE`、`YELLOW`、`GREEN`、`PURPLE` とし、公開名を赤・青・黄・緑・紫にする。５席すべてに同じ profile を指定できる。演技を求めない場合は「自分の勝率だけを最大化する。自分が脱出したとき、ほかの勝者の人数は問わない。ロールプレイをせず卓上のプレイヤーとして判断する」など。前回と同じ条件は `record.json` の cast から復元できる。

映像の配色、声と描画方式は５つの ID で決まる。色駒は [piece.ts](../../scripts/studio/core/film/piece.ts) から描画し、`.studio/art` は不要。`node --import tsx scripts/studio/games/hellapagos/film/contest/sample.ts` はテスト記録で短い色駒の試写を行う。本戦の再生時に実行する必要はない。

## 記録から場面を探す

- `record.json` は収録バージョン、配役、シード、回答・保留・確定手、状態照合用の値を持つ。現在のルールと照合できない古い対戦は、記録の version と一致する Git コミットの別チェックアウトで再生する。秘密を含む原本は編集しない。
- `replay/replay.json` の timeline は0始まり。発言や感情は送信時の局面、操作は実行後の局面を参照する。position は positions の添字。各要素に state（完全な状態）と views（空文字キーは観戦者、他は席 ID）がある。turn は一斉回答の通し番号で、同じ turn の発言は互いを読んでからの応答とは限らない。
- `replay/stats.json` は行動、在庫の追加、譲渡、救済、票、脱落、信頼度の自己申告を集計。木材から完成したいかだは完成させた席の欄に入る。個人での直接確保は水や食料の共有への追加とは区別する。信頼度は単発の主観的な自己申告として扱う。
- `replay/editor.html` で視点、日付、編集用イベント番号を選べる。矢印、スライダー、再生ボタンで前後を確認する。編集者版の視点変更は表示だけの切り替え。公開範囲を小さくする場合は書き出し済みの別ファイルを使う。
- `review.html` は動画と同じ親ディレクトリに置く。字幕・発言全文・話者から検索し、カットを選ぶと `film/movie.mp4` の時刻を移動できる。「記録」を開くと同じイベントの編集者リプレイに飛ぶ。書き出し前の原稿を確認している間は、前の MP4 と時刻が異なることがある。

## 編集と書き出し

閲覧のみなら `production-private.zip` を空のフォルダーに展開し、直下の `START.html` を最近の Chromium で開く。リプレイと視点切り替え、章の選択、字幕の検索にサーバーは不要。タイトルは `titles.txt` の1行目を使う。ZIP 内の `.studio/` は隠しフォルダーとして扱われることがあるので、展開した階層を保つ。配布できるファイルを選ぶときは `youtube.zip` を使う。

再生成には、ボド箱のゲーム本体・既存の画像と、このブランチのコードが必要。新規にセットアップした作業ツリーで、制作資料の `.studio/` のみを復元する。使うコミットは `.studio/収録名/production.json` で確認する。

| キー | 対応する版 |
| --- | --- |
| `render.version` | 同梱の手札ガイドや手順も含めて再生成するときの制作コード |
| `render.movieVersion` | 本編を描画した制作コード。記載のない回は `render.version` と同じ |
| `version` | 収録時点のゲームと対戦環境 |

以下は Linux の例。ファイルの完全性を先に検査し、作業中のデータがあれば移動を止める。

```sh
archive=/path/to/production-private.zip
temp=$(mktemp -d)
python3 -m zipfile -e "$archive" "$temp" &&
  (cd "$temp" && sha256sum --quiet -c SHA256SUMS.txt) &&
  test ! -e .studio && chmod 700 "$temp/.studio" && mv "$temp/.studio" .studio
```

### 素材

| 場所 | 内容 |
| --- | --- |
| `.studio/art/` | 前作の5人の透過 PNG と生成指示。色駒の場合は原画不要。[piece.ts](../../scripts/studio/core/film/piece.ts) で表情まで描画し、収録フォルダーの `faces/` にガイド用の絵を出力 |
| `.studio/sound/` | Sound で作ったステレオ WAV。通常島内の island、相談の huddle、駆け引きの duel、懸念の tide、緊張の tension、終盤の reckoning、回想の sunset。効果音は splash・wood・card・vote・bell・thud・wind・surf・report・toast。再編集用 ZIP は使用した音源を収録 |
| `.studio/fonts/` | 指定4書体と OFL。文字をゲームの画像素材に焼き込まず毎フレーム描く |
| `.studio/voice/` | テキスト、合成条件、エンジン識別名をキーにした読み上げ WAV と読みの記録。発話内容を含むため非公開 |
| `packages/client/public/hellapagos/` | ボド箱で使っている島、気象、難破船の札、行動、いかだの既存素材 |

### 編集用 JSON

`.studio/収録名/edit.json` に [Shot 型](../../scripts/studio/games/hellapagos/film/script.ts) の配列を置く。イベント番号は編集用 HTML または replay.json の timeline で確認する。下の例は本番とは別の `npm run studio:sample` 用ダミー記録に対応する。

```json
[
  {"event":0,"scene":"title","chapter":"導入","text":"試写用映像です。","music":"island"},
  {"event":2,"scene":"table","source":"publicSpeech","text":"今日は雨だね。"},
  {"event":2,"scene":"aside","source":"privateComment","text":"実は斧がある。","reading":"じつは、おのがある。","effect":"card"}
]
```

- `source` のない行はナレーション。引用は該当イベントのセリフの連続した一部分に限る。長いものは同じイベントで文節ごとに分ける。本人の公開発言は publicSpeech、本音は privateComment と aside の組、取材は review と interview と0始まりの reviewIndex。引用中の ID の日本語表記と音声入力用の reading は字幕の原文から分離して管理する。
- `table` は5席の全景、`duet` は話者と partner、`aside` は本人の手札と信頼度。aside に `"echo":{"event":2,"text":"今日は雨だね。"}` を渡せば、同じ人物のそれまでの発言と本音を並べられる。過去の発言を後日の同意として扱わない。
- `duet` に相手の ID を `partner`、相手の発言番号を `together` で与えると、同じ言葉を左右から同時に再生する。別の二人が同じ巡・局面で発した公開発言の共通部分のみ。確認ページと読み一覧から両者の出典をたどれる。
- 感想戦の挿絵 `harbor` は `.studio/art/HARBOR.png` と同名の生成指示の txt を使用。声なしのカットでは終わりに暗転する。乾杯の効果音は `toast`。この演出を使わない回はこれらの素材は不要。
- `memento` は公開の会話をもとにしたイメージ。実際のセリフとともに `image` に RIBBON、KEY、LEAVES のいずれかを入れる。各 PNG と txt は港と同じディレクトリに置く。話し手の表情を指定しなかった箇所と聞き手には、同日の直近5巡以内の申告を使用し、なければ通常の表情を描く。
- `day` は天候を公開したイベント、`board` は実画面の共有欄。label に「水」「食料」「木材」「いかだ」のどれかを入れると該当欄を指せる。`action` は行動、`roll` は釣りか追加伐採の抽選結果、`card` は使用済みの札の記録を入力。各場面の event には発言と同じ turn であっても操作そのものの番号を指定する。
- `vote` は開票前後に応じて表示が変わる。開票後に label を「一斉開票」とすると順に見せる。決選の裁定や追加の一票とは分ける。指名直後は救済できる可能性があり、脱落が確定した局面のみに `exit` を使う。
- `ledger` は終局後の共有への追加量。label が「行動回数」なら行動別と使用札の回数。`history` は focus で指定した本人が申告した信頼度の変化。`stats` の items は時計回りの席順に対応する。数値を入力する場合は stats.json と照合する。
- `history` の `change` に、注目する変更の event、相手の ID を target、きっかけを label として指定できる。前後の値を記録から取り出しグラフ上にも印を付ける。本人が変更する前の数値がない場合、または現在の場面より後の申告の場合はエラーになる。
- `polls` は終局後に開票履歴を5回分ずつ並べる。6回目以降を表示するには次のカットで `"page":1` と指定する。items に投票者の ID を並べると、その行を強調できる。
- `chapter` は MP4 の章と概要欄用の時刻。`music` は次に指定するまで引き継ぎ、surf で波音、none で背景音なし。`effect` は通常カットの冒頭で1回。「一斉開票」の vote は1票ごとに、roll の wood と splash は玉の着地ごとに鳴る。射撃が確定した shoot では report で発射音を鳴らし、0.3秒後に解説を始める。別の効果音に差し替える場合は [mix.ts](../../scripts/studio/games/hellapagos/film/mix.ts) で素材ごとの音の立ち上がりも調整する。`pause` は声の後の秒数、`hold` はカット全体の最短秒数。`transition` は章替わりのワイプ。章の時刻は [YouTube の条件](https://support.google.com/youtube/answer/9884579?hl=ja) に合わせて確認する。

### 色駒の編集

#### 会話と場面のつなぎ方

- 会話中の並びは記録の席順に固定する。`source` が `publicSpeech` のとき、`to` に呼びかけた相手の席 ID を配列で入れる。全体に呼びかけた場合は `[]`。発言の中で名前を挙げた人が、必ずしも話しかけた相手とは限らない。実際の発言と前後を必ず聞き直す。
- 同じ巡で互いの返事を知らずに決めた発言は、紹介する発言のイベント番号を `simultaneous` に上映順に並べる。これは編集時の照合に使う。１人のせりふを複数カットに分けても番号は同じ。複数人が同じ言葉を発したときは、`together` にもう１人のイベントを指定できる。
- `received` は譲渡を受けた後の発言に重ねて、誰から何が届いたかを表示する。`pledge` の `pledges` は、同じ人が別々の相手にした約束を並べる。各要素には元の発言番号 `event`、引用 `text`、話しかけた相手 `to`、残すと約束した人の配列 `spare` を入れる。名前と意味の対応は編集時に確認する。
- `history` の `change.earlier` で同一の相手に以前つけた点数を再掲できる。`ammunition` に `prompt` を設定すると最後に撃った弾の入手経路を伏せる。`recall` はこの対戦の「食料を出した」「礼を言った」「弾を拾った」「撃った」に対応する報告を `share`・`thanks`・`found`・`shot` のイベント番号で指定する。`rule` の `gifts` は実際の譲渡を集計する。
- `guide.html` の「ここまでの会話を振り返る」は、再生中の時点までの公開発言を話者と宛先から検索する。２人を指定して逆方向の発言も含めると、席順を保ったまま両方の発言を読める。選ぶと発言の頭で停止し、「元の場面に戻る」で検索前の位置に戻れる。予告と本編は別々に表示する。

#### ルールと手番

- `rule` で `action`、`simultaneous`、`cards`、`cost`、`storm`、`shortfall` を必要になる順に挟める。`cost` の２枚目（`page` が `1`）で、配給した分がどれだけ減り、航海用にいくつ残るかを示す。`wood` は釣りと伐採での黒玉の扱いを比較し、２枚目で伐採の追加分を見せる。`lastChoice` は嵐の日の残り１手で、ミルとにごった水を持つ場合の計算例。
- `chooseAt` は手番内で選択を示す時刻を秒で指定する。`narrateAt` を `"result"` にすると、玉や札が開いた時点で実況と字幕が始まる。それまでの問いかけが `prompt`。連続した水汲みの `run` には各手番のイベントを順に並べる。一斉開票では `openAt` で票を開き始める時刻を調整できる。

- 各日、天候公開後の `day` と、札が判断を左右する場面に `inventory` を配置。`page: 1` と `highlights` で紹介する札だけを所有者と一緒に描く。全員を比較する従来の表示では `focus` で１行を強調できる。
- 解説に合わせて札の位置を示すには `inventory` に `highlights` を指定する。各要素は所有者の `id`、札の種類 `kind`、カット先頭からの秒数 `at`。例は `[{"id":"YELLOW","kind":"shell","at":1.1}]`。該当局面の手札にあることと、時刻順を確認してから表示する。`trust` の `focus` と `partner` で、前者が後者に付けた値を表の中で強調できる。
- `rule` の `jobs` で仕事の選択肢を紹介する。`action` と `roll` では直前の本人視点から選んだ行動を取り、結果を時間差で表示する。日付や手番を再構成する処理は [decisions.ts](../../scripts/studio/games/hellapagos/decisions.ts)。カードの使用は `card`、射撃は `shoot`、譲渡や伏せた交換は `exchange`。各局面の全選択肢と札の使用可否は制作側の手札ガイドで照合できる。
- ガイドの「いまの５人の手札を比べる」は同じ局面で全席の手札と公開装備を表示する。✓ が付いた札は、その人がその場で使える。人を押すとその席に固定し、個別のカードの説明に移動する。「自動」を押すと解説に合わせて人物が切り替わる。
- `roundup` は指定時点までに行動した人の４択・選択・獲得結果を行動順に並べる。日末に置く場合は次の朝へ進む直前を指定する。ガイドの「全員の手番と結果を見る」は各人の行動直前の手札と公開装備、４択と結果をまとめて比較できる。手番が来なかった人には朝の手札と手番がなかった理由を表示する。行を押すとその手番に移動する。先の結果を伏せるため、日が変わると表は閉じる。
- 縦長のスマートフォンでガイドを開くと、動画を上部に残したまま「日付・章」「会話」「色・行動」「手札」「ルール」へ移動できる。特定の色を選ぶとその人を追い続ける。「自動」で発言者や手番の人に戻る。横画面や縦の狭い画面では動画の固定を解除する。
- `armory` は銃・弾丸・トタン板と実際の射撃可否、`trust` は本人の最新の申告値。過去の公開発言とその後の記録を並べる `compare` では `statement` の `event` に発言番号、`text` に引用原文、`fact` に `hand`（手札）・`play`（行動、札の使用や譲渡）・`vote`（開票済みの投票先）を指定する。カット本体の `event` が比較する局面になる。
- 配給・乗船は `supply`。水の配給後に食料が不足したら、水は残数を示す。出航時に必要な水・食料は日々の配給とは別。手番や開票、脱落を編集から落としていないか `studio:audit` が `qc/coverage.json` に書き出す。手番を含まない対局でも時系列に沿って確認する。
- `rescue` は不足した物資に関係する手札と、それを今使える人の一覧。共有・救済・出航予約などを区別する。譲渡は含めない。物資が指定されていない局面では `resource` に `water`・`food`・`rafts` のどれかを設定する。
- 脱落前後で他の人の手に渡った札を表示する場合、`spoils` に実際に持ち主が変わったイベントを指定。射撃なら `shoot` は射撃した側、`exit` と `spoils` は被弾側の処理で、各カットは別。発射音 `report` は実際に発射したカットに限る。防がれた時や札が１枚も移動しなかった時は移動の画面を入れない。
- 睡眠薬の使用を `spoils` に指定すると、対象者ごとに失った札と手札の前後を示し、使用者は薬１枚を引いて獲得数を足す。１枚だけの譲渡は `exchange` で `flipAt` を秒で指定すると、その時刻まで札を伏せる。`card` の効果音と手札ガイドも開く時刻に合わせる。表にしてから0.8秒以上の表示時間を確保する。
- `qc/coverage.json` の `missingCards` は使用・装備・予約など、`missingTransfers` は譲渡・交換の提案・成立・取消、`missingDistributions` は脱落者の札の行き先。ここには専用の表示がない操作の番号が残る。件数はコマンド単位で、札２枚を１回で使ったときの数え方は、消費・装備した枚数を載せる戦績表とは異なる。
- ２戦目の書き出しでは、下記のコマンド例の `island01` を `island02` に変更する。試写用の短編は `color-sample`。色駒のサムネイルは `showdown`、`lineup`、`rush` から選べる。

### コマンド

```sh
npm run studio:replay -- island01
npm run studio:film -- island01 prepare
npm run studio:storyboard -- island01
npm run studio:film -- island01 render
npm run studio:storyboard -- island01 movie
npm run studio:audit -- island01
npm run studio:thumbnail -- island01
```

1. prepare で実測した音声長からカット位置を決め、`film/timeline.json`、`film/subtitles.srt`、`film/readings.tsv`、`film/mix.wav`、`film/mix.mp3`、`credits.txt`、`chapters.txt`、`review.html` を作る。読みを変更する場合は edit.json の reading を調整し再度 prepare。字幕は維持される。タイムラインは自動生成するため直接編集しない。
2. storyboard は発話中の代表フレームを12カット単位で並べる。`qc/draft/` と `qc/labels.json` で視認性を確認する。render は音声の準備も兼ね、カットごとのキャッシュを使って映像を再生成する。異なる edit ファイルは `npm run studio:film -- island01 render 別案.json` と指定できる。出力先は常に同じなので比較する版を先に保管する。
3. `film/movie.mp4` は H.264、1920×1080、30 fps、BT.709、AAC ステレオ48 kHz。movie モードの storyboard は実ファイルを復号して `qc/movie/` に一覧を作る。audit は全フレームの時刻、MP4 の章と投稿用一覧、字幕、録音との対応、黒画面、フリーズ、長い無音、ラウドネスとトゥルーピークを確認する。音声のずれは波形の強弱を10ミリ秒刻みで比較した推定値。誤読や発言のニュアンスは `readings.tsv`、再生、元の記録で別途確認する。色駒の回で `transition` を使うと、`audit` は完成 MP4 の各切り替えを復号し、最初のコマと帯が開く間に次の絵が先に出ていないかを調べる。該当カット、開始フレーム、異常画素の個数は `qc/readability/wipes.json` に残る。
4. 音声設定は [voice.ts](../../scripts/studio/games/hellapagos/film/voice.ts) の voices を変更。Engine を替える場合は [SpeechEngine](../../scripts/studio/core/film/voice.ts) を実装し、版名を変更して48 kHz・16 bit・モノラル PCM WAV を返す。利用条件とクレジットも更新する。音量や BGM 素材だけを同じ時刻のまま変えるなら `npm run studio:film -- island01 mix` が使える。映像キャッシュがない場合は render を使う。
5. thumbnail は cover.json がなければ3案を `covers/` に出力する。選んだ JSON を同じ収録の cover.json として保存して再実行すると `thumbnail.jpg` ができる。
6. 自作の `titles.txt`、`description.txt`、`production.json`（収録の方式と検証の記録）を収録フォルダーに置く。概要欄に最新の `chapters.txt` と `credits.txt` の内容を反映する。任意で `qc/first-review.md`、`qc/final-review.md` を添付できる。Python 3 で `npm run studio:pack -- island01` を実行すると、手元の `index.html` と、`.studio/delivery/island01/` の ZIP ができる。投稿や公開の操作はしない。

| ZIP | 内容 |
| --- | --- |
| `youtube.zip` | 本編、サムネイル、字幕、タイトル、概要欄、クレジット、章の7ファイル |
| `production-private.zip` | 上記と、収録ログ、個別取材、リプレイ全視点、編集台本、音声・絵・フォント、手順と検証資料。秘密の手札・非公開コメントも含む |

色駒の回の制作資料には手札ガイド、全手番と札の掲載記録、ヘルパゴスのルールとカード解説、対戦用と動画制作用の２つの Skill も収録する。ゲーム本体とソースコードへのリンクは同じ版のリポジトリで開く。

どちらにも `SHA256SUMS.txt` が入る。制作資料に含む合成済みセリフは本編に使用した部分のみ。エンジン、復旧鍵、暗号化された卓、他の対戦、音源プロジェクトの内部データは含めない。`python3 -B scripts/studio/pack_test.py` で対象の切り分け・ハッシュ・HTMLのエスケープ・古い検査結果の検出を確認できる。

### 再利用の範囲

- 同じメンバーでも新しい5スレッド・新しい収録名で再抽選する。人格を変えるときは新しい cast の profile を変更する。人数はゲーム側で3〜12人、実行環境では同時に維持できる独立席数まで。今回の Codex では親と5席の合計6枠。5人以外の映像にはレイアウト、人物、声、集計表示、サムネイルを変更する。
- 別のゲームでは [ヘルパゴスの接続例](../../scripts/studio/games/hellapagos/game.ts) を参考に、各ゲームの `game.ts` で GameDefinition・手の表現と列挙・乱数を接続し、match の参加者・相談・割り込みと packet のルール説明・公開範囲を適合させる。リプレイの View、集計、画像も専用のものが必要。卓の認証、保存、録音のタイミングと映像の結合は再利用できる。
- 収録不要の確認には `npm run studio:preview` で画面一覧、`npm run studio:sample` でテスト用の短い動画を生成できる。sample の初回には音声エンジンと対応する音源が必要。テストの手順や固定配札を実際のプレイヤーに渡さない。

## 制作コードの分け方

- [core](../../scripts/studio/core/) にはゲームを知らなくても動く処理を置く。卓の接続、暗号化保存、再開、音声合成とキャッシュ、フォント、章、映像の結合、瞬間的な画面の逆戻りの検査、ZIP 作成を共有する。５席の色駒・配色・音声設定、音声のミックス、字幕帯や音量・同期の検査も [core/film](../../scripts/studio/core/film/) に置く。TypeScript でここから `games/` 以下を直接 import すると ESLint が検出する。
- [games/quacks](../../scripts/studio/games/quacks/)、[games/hellapagos](../../scripts/studio/games/hellapagos/)、[games/time-bomb](../../scripts/studio/games/time-bomb/) と [games/nyamens](../../scripts/studio/games/nyamens/) はルールとの接続、進行、各席に開示する情報、リプレイ、演出、読み方・配役、梱包するファイルを決める。ゲーム固有のテストも同じ場所に置く。
- 入口は既存の npm コマンドと卓・席の端末。卓の既定値はヘルパゴス。ニャーメンズとタイムボムでは録画用の５色の席を使う。保存形式と音声のキーは共通化前と同じ。描画コードが変わるため以前の映像断片には初回に `render` が必要。

## ゲームを追加するとき

対戦と動画制作は役割ごとに管理する。全ゲームで使う判断基準は各 `SKILL.md` に、個別のルールや操作例は各スキルの `references/<ゲームID>.md` に置く。ヘルパゴスとニャーメンズの５席用の色駒を共用している。

| 役割 | 共通手順 | ヘルパゴス | ニャーメンズ | クアックサルバー | タイムボム |
| --- | --- | --- | --- | --- | --- |
| 対戦 | [独立した席の進行と秘密の管理](../../.agents/skills/bodobako-play/SKILL.md) | [人数・卓の起動・席への指示・検算](../../.agents/skills/bodobako-play/references/hellapagos.md) | [５席の相談・手の確定・非公開の取材](../../.agents/skills/bodobako-play/references/nyamens.md) | [独立席・判断時の一言・検算](../../.agents/skills/bodobako-play/references/quacks.md) | [基本ルール・相談と取材](../../.agents/skills/bodobako-play/references/time-bomb.md) |
| 動画 | [構成・字幕・試写・納品](../../.agents/skills/bodobako-video/SKILL.md) | [説明順・画面表示・前回の編集例・書き出し](../../.agents/skills/bodobako-video/references/hellapagos.md) | [修理台・同時発言・別の置き方の検算](../../.agents/skills/bodobako-video/references/nyamens.md) | [鍋の拡大・判断時の確率・得点集計](../../.agents/skills/bodobako-video/references/quacks.md) | [切断・配り直しと正体公開](../../.agents/skills/bodobako-video/references/time-bomb.md) |

1. [ゲーム一覧](../games/index.md) と shared でゲームIDを確認する。収録記録の `game` と資料のファイル名に同じIDを使う。
2. 対応する役割の資料を追加し、各 `SKILL.md` から直接リンクする。試合固有の演出例には対象の収録を明記する。別ゲームの資料を前提にしない。
3. `scripts/studio/games/<ゲームID>/` に [RoomGame](../../scripts/studio/core/room.ts) の実装を置く。[ヘルパゴスの接続例](../../scripts/studio/games/hellapagos/room.ts) を参考に卓の作成・検算・席別の表示・進捗を定義する。「再利用の範囲」に沿って収録・描画とコマンドの接続を実装し、対応済みの工程と人数を明記する。資料の追加だけでは新しい卓や映像は動かない。
4. 制作資料を梱包する場合は各ゲームの `pack.py` の対象にそのゲームの資料を明示する。`pack_test.py` で他ゲームの資料が混ざらず、公開用に制作資料が入らないことを検査する。
