# クアックサルバーの対戦を動画にする

ゲーム本体の[ルール](../games/quacks.md)、[収録](../../.agents/skills/bodobako-play/references/quacks.md)、[解説の組み立て](../../.agents/skills/bodobako-video/references/quacks.md)を参照。収録は基本面・薬剤セット1・通常進行で2〜4人。映像はこの条件の4人戦専用。テスト用の乱数、固定シナリオや手の自動選択を本番の卓に渡さない。

## 収録済みの試合を再生成する

[ローカルの準備](README.md#ローカルの準備)に沿って Node、依存パッケージ、Playwright の Chromium、FFmpeg と ffprobe を用意。既存素材のある Worktree では `npm run studio:link`。`.studio/収録名/` を起点とする。対戦記録と編集設定は非公開で保管する。以下は `quacks01` の例。

```sh
export NODENV_VERSION=$(cat .node-version)
npm run studio:replay -- quacks01
npm run studio:film -- quacks01 prepare
npm run studio:film -- quacks01 stills
npm run studio:film -- quacks01 sample 1-12,33-55,64-66,77-95,106-111,151-154,200,228-229,254-258,264-267,272-274
npm run studio:audit -- quacks01 sample
npm run studio:film -- quacks01 render
npm run studio:audit -- quacks01
npm run studio:pack -- quacks01
```

- 合成済みの `speech/` と `.studio/fonts/` があれば同じ台本をオフラインで再編集できる。声や文を変えるときは [Nemo 0.26.0](README.md#ローカルの準備) を起動。既定はループバックの50127番。変更時は `export VOICEVOX_URL=http://127.0.0.1:50186` のように制作側にも設定する。[素材とクレジット](credits.md)も確認する。
- 新しい試合のみ `npm run studio:film -- 新しい収録名 draft` で `edit.json` を生成。雛形は勝利条件、1回の流れ、白の上限、配役、初期の袋と各回のカード・順位・袋を含む。実際の着地や最初の注文、しっぽの例も条件に合う局面から選ぶ。収録ごとに各席の紹介、実際の判断、購入や合図、最終計算を編集する。過去の試合の手番号を流用しない。既存の台本は上書きしない。
- `prepare` で `readings.tsv` の読み、`movie.srt` の発話区間、`chapters.txt` の見出し、`credits.txt` を確認。`mix` で音だけ先に確認できる。`stills` はゲーム本体の鍋、得点表、チップとコマをローカルで撮影する。残りを記録と図解から組み立て、`film/stills/` に全カットの見本を作る。画像のキャッシュは `film/ui/`。`sample` の番号は1始まりのカット番号で、出力は `sample/movie.mp4`。本編の `film/movie.mp4` を上書きしない。
- 本編は1920×1080、30fps、H.264、AACステレオ48kHz。`render` は変更のない映像断片を再利用する。旧版と比較したい場合は先に本編を退避。撮影用の専用 Vite はコマンド内で起動して閉じる。普段の開発サーバーや本番の対戦には接続しない。
- `studio:audit` は対戦を再検算し、映像・台本の版、全フレームの字幕と切り替え、各カットの構図、声の波形、音量、チャプター、解説項目を確認。`qc/report.json` の `motion.candidates` や `jumps` は人が確認する箇所。検査後も実際の MP4 を再生し、発音・誤解しやすい説明・結論の先出しを点検する。試写の結果は `qc/sample.json`。
- `render` は鍋のイラストと本体の白2で「もう1枚引く？」と尋ねる表紙 `thumbnail.jpg` も作る。表紙だけ作り直すときは `npm run studio:thumbnail -- 収録名`。検査後の `studio:pack` は動画、章から見られる `watch.html`、表紙、字幕、章、クレジットと照合用の一覧を `.studio/delivery/収録名/viewer.zip` にまとめる。展開後に `watch.html` をブラウザで開く。台本、対戦記録や動画を変更したら、再生成と検査をやり直す。
- 同時に作られる `youtube.zip` は投稿用の動画・字幕・表紙・タイトル案・概要欄・章・クレジットと照合用一覧。章と声のクレジットは検査した本編から引用する。投稿先への送信は行わない。

## 編集用 JSON

[Shot と検証処理](../../scripts/studio/games/quacks/film/script.ts)を正本とする。`cast` のキーは記録のプレイヤーID。`style` に短い作戦名、`hint` に狙い、`voice` に4人で重複しない Nemo の話者番号を指定。任意の `icon` には作戦を表す `gem` や `赤1` などを指定できる。実況の男声1（10001）は予約済み。`shots` は下のカットの配列。台詞を60文字以内に分け、各カットで一つのことを説明する。

```json
{"scene":"lesson","at":0,"round":0,"title":"白の合計は7まで安全","text":"白の合計が6。次に白の1なら、7でセーフ。","figures":[{"art":"6","label":"いまの白"},{"art":"白1","join":"＋"},{"art":"7","join":"＝","label":"セーフ"}],"tone":"safe","reveal":[0,0.37,0.7],"pause":0.9}
```

| 項目 | 指定方法 |
| --- | --- |
| `at` と `round` | `at` は適用した手数、0は設定前。`round` は1〜9、導入は0。`seat` はAが0、Bが1、Cが2、Dが3 |
| `text` と `quote` | 通常は実況の字幕。本人の言葉は `record.entries` の0始まりの添字を `quote` に指定し、`at` をその `seen` にそろえる。別人の発言や後付けは不可。読みだけを変えるときは `reading` |
| `title`・`note`・`detail` | `title` が説明の見出し。`note` と `detail` は検索やルール早見用の短い補足。`chapter` のあるカットから章を開始 |
| `lead`・`pause` | セリフ前後の秒数。声の長さは実際の波形から計算。`speed` はカットごとの話速 |
| `scene` | `title`・`lesson`・`cast` で目標、毎回の流れ、作戦を先に説明。`bag` は初期9枚。`key` を `white` にすると白だけ、`colors` は色つきだけ |
| `figures` | 1〜4個の絵。各要素の `art` に `白1` 等の材料、数字、`star`・`wallet`・`gem`・`drop`・`rat`・`full`・`bag` などの [記号](../../scripts/studio/games/quacks/film/script.ts)。`label` は15字以内、前の絵との間に `join` で「→」「＋」「か」などを添える |
| `reveal`・`tone` | 発声区間を0〜1とした各図の登場時点を、0〜0.85の昇順で絵の数だけ指定。`tone` は `safe` か `danger`。白の計算で答えを後出しする場合は結論の見出しも遅らせる |
| `view` | `rounds` は9回の流れ。`demo` と `demo4` は2歩と4歩の例。`into` は先頭の材料を袋へ入れる動き |
| `scene: "pot"` | 本人の `seat` を指定。`view` は `spiral` で鍋の道、`pot` で周囲を暗くして拡大、`spot` で判定マスの一点。対象は `mark` に `last`・`judge`・`origin` またはマス番号。`spot` の `show` は `points` で勝利点、`judge` で予算、`sign` でルビー印 |
| 鍋を追う | `view: "table"` に `seat`。左に本体の鍋、右には `figures` で3個までの図と短い `fact`。鍋上の主役は `mark`、一緒に指す位置は `rings` にマス番号の配列。2人の鍋で同じ値を比べるときは `view: "duet"` に `pair: [0, 2]` のように2席を指定 |
| 鍋の拡大 | `table` の `lens` に `zoom` で周辺、`start` と `mark: "origin"` で雫とネズミ、`bottle` で薬ビン。ダイスは `scene: "die"` と `lens: "dice"` で出目を表示。判定マスは `lens: "award"` と `mark: "judge"`。小札は `show: "points"`、予算は `judge`、ルビーの印は `sign`。あと1歩進めた場合のマスは `lens: "next"` と対応する番号を指定 |
| チップの移動 | `table` の `lens: "pour"` で `at` の最後の材料を直前の鍋から着地まで動かす。`trail` を使うと同じ席の連続ドローを短縮できる。`effect: "chip"` では各着地のフレームに音を合わせる。`atSound` は発話を等分した各区間での着地時刻の割合。指定時は0.16〜0.9 |
| 得点表 | `view: "openBoard"` の `region` は `lamps` で9回の流れ、`unlock` で2・3・6回目の材料、`score` で途中順位、`gains` で指定席の得点、`conversion` で最終換算、`steps` で報酬の旗。`view: "rewards"` と `step` で1段階ずつ指す。説明には自動処理が始まる前の旗を使う |
| 得点表から鍋へ | 同じ `seat` で `openBoard` の `region: "route"` → `view: "tails"` → `table` の `lens: "start"`。しっぽは2人の得点間の境目から求め、shared の本数と照合。続いて最初の1枚を `pour` で示す |
| 最初の値段表 | `view: "market"` に購入直前の `at` と `seat` を指定。shared の価格・在庫・購入可否を使い予算に収まるものを強調。次に同じ局面で `offer: "緑"` のように色を指定し、`fact` にその色の効果を簡潔に入れる。1歩のチップが店にある色を使う |
| 動きと危険度 | `pot` の `view: "walk"` で道を一列に並べる。`trail` は `at` より前の同じ席・回の手数を昇順で指定。`risk: true` は次の通常抽選で白が上限を超える枚数。初回の残りが7枚以下なら `view: "pair"` で実際の材料も示せる。初期の袋から白1の除外と鍋の分を差し引ける場合に使う。残り4枚以下で `risk` に `figures` を併用するときは、残る全チップを公開情報から数えて指定。袋の内訳と照合し、上限を超える白のラベルを赤くする |
| 判断・特殊効果 | `board`・`white`・`dialog`・`score`・`fortune`・`book`・`die`・`steps` は `figures` で図解する。`key` は本人が選んだ行動、本の色、実際の出目。`steps` には `step` でA〜Fを指定 |
| 買い物 | `shop` に注文直前の `at`、本人の `seat`、実際の購入品を半角空白で区切った `key` を指定。`view: "order"` で判定マスの予算と実際の注文を使い、値段、合計、余りを表示 |
| 比較と集計 | `compare` の `show` は `origin`・`tail`・`points`・`judge`・`white`・`fate`・`sign` のいずれか。`sequence` は最終回の同時公開後の時点を昇順で送り、`at` で止める。`ledger`・`bags`・`race`・`total` は `stats.json` の `closing` を指定。`total` の `step` はD・E・F。`result` は最終順位、`review` は振り返り、`credits` は声と制作素材 |
| 音 | `music` は次の変更まで継続。既定は `none`。この収録では `music/` の `market.wav`、`village.wav`、`risk.wav` を使用。`effect` には `chip`、`bag`、`water`、`burst`、`die`、`gem`。発声に対する効果音の位置を0〜0.9の `atSound` で調整できる。効果音は `foley.wav` の [指定区間](../../scripts/studio/games/quacks/film/mix.ts) を使用 |

新しい試合の音楽は無指定でも制作できる。今回の素材を再利用するときは音源の利用条件を確認し、必要な WAV のみ同じ構成で置く。新しく作るときは音源と効果音の区間・クレジットを揃える。公開用の MP4、字幕、章、クレジットには、復旧鍵・招待番号・内部向けの記録・生成サービスの作業データを含めない。

[本体の部品](../../scripts/studio/games/quacks/film/stage.jsx)を個別に取り込み、[鍋](../../scripts/studio/games/quacks/film/playfield.ts)と[得点表](../../scripts/studio/games/quacks/film/scoreboard.ts)は説明する場所を拡大する。各席のロボットは動画専用。材料は[値段表](../../scripts/studio/games/quacks/film/catalog.ts)も含めて本体の描画で統一する。ボタン、購入画面、選択画面は撮影に使わない。[図解](../../scripts/studio/games/quacks/film/paint.ts)は大きな絵と短い言葉で構成し、[集計](../../scripts/studio/games/quacks/film/summary.ts)は一度に一つの指標に絞る。連続する手のアニメーションには、説明が終わる前に最後の手が読める余裕を持たせる。

## ルールを見返す

スマホ幅で表紙の「引く？」に操作バーがかからないよう、最初は鍋の上の再生ボタンだけを表示する。表紙を押すか、下の一覧から解説を選ぶと通常の再生操作が使える。JavaScript が使えない環境ではブラウザの操作バーで再生できる。

`watch.html` を `film/movie.mp4`、`thumbnail.jpg` との位置関係を保ってブラウザで開く。最初は動画を大きく表示し、下のボタンで必要な項目だけを開く。パネルを開くと一時停止し、項目を選ぶと動画に戻る。「章から見る」はラウンドごと、「ルール早見」は白の上限や各色の本、A〜F、最終換算などの解説から再生する。「字幕を探す」は字幕、話者、見出し、補足の言葉が対象。「薬びん」「青４ ゴウ」のようにひらがなや全角数字、複数の言葉でも探せる。

早見のリンクは[再生ページの生成処理](../../scripts/studio/games/quacks/film/watch.ts)が各収録の解説から選ぶ。本人のコメントは使わない。同じ本を複数回紹介するときは最初の解説に移動する。新しい試合では、各項目が実際に説明されるカットへ移動することを確認する。

「各回の表」は、選んだラウンドの累積点と加点、順位、判定マス、雫、購入品、材料の内訳を4席分並べる。最終回は購入品の位置に換算点を出す。「順位の解説を再生」「袋の解説を再生」からその回の集計へ戻れる。順位と袋の両方の説明がある回を表示する。最終回の順位は `result` があればそちらを優先する。

頭出しの確認では、選んだカットが出たあとに再生時刻も進むことを確かめる。WebKit で移動先の時刻に止まったまま再生中になる場合に備えて、1.7秒たっても動かないときだけ同じ位置から一度開き直す。手動で一時停止した場合や画面が非表示の間は再生を再開しない。
