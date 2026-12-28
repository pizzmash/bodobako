# ニャーメンズの動画制作（nyamens）

[収録手順](../../bodobako-play/references/nyamens.md)で検算した５席の対戦を使う。[ボド箱のルール](../../../../docs/games/nyamens.md)と[ゲーム定義](../../../../packages/shared/src/games/nyamens/definition.ts)が正本。再編集でも同じ `record.json` から作る。

## 初見で追える見せ方

- プレイヤーは自陣営の勝率を上げようとしている。色駒と声は席を見分けるために使う。遭難劇、工房の風景、演じる性格や台詞を足さない。ニャー面を付けた５色の駒、数字札、２列とリサイクル箱を大きく出す。スパナは当番の印。色に対応する[声と胸の印](../../../../scripts/studio/core/film/cast.ts)を固定する。
- 冒頭は実際の予告・手・反応をつなげ、何が不思議なのかを１つ残す。結末と役職は伏せ、本編でもう一度、なぜその手を選べたかを示す。基本は公開情報から推理する構成。隊員は修理成功か、失敗後のアサシン１人の逮捕で勝つ。アサシンは０〜２人。０人なら修理失敗後も逮捕なしで隊員が勝つ。
- 手札３枚、当番の交代、出目２〜５なら全員の合計枚数を合わせること、手札の数字は言えないことを最初の相談までに示す。１人で複数枚も、０枚も可。全員が聞ける相談と同時回答の印を説明する。選択中は席ごとの枚数だけを裏面で示す。公開後も数字の持ち主を勝手に割り当てない。
- アップの次は大きく、ダウンの次は小さく。空の箱にはどんな１枚でも入る。公開時・配置のたびに１枚でも置けなければ即失敗。出目１は箱から焼却、６は当番が回収。箱が空なら追加補充。焼却済みも処理した枚数に含む。手札と山札が尽きて手番が終われば、箱に札があっても成功する場合がある。
- 補充で引いたイベントは最後に引いたものから１手番に１枚ずつ。オオカミは全員１枚、シロクマは指名された席の無作為な１枚。チューニングでは当番の手札と列の先頭が入れ替わる。先頭の１枚手前にも注目する。同種が連続しても手番ごとに見せる。
- 無投票も１つの投票先。最多同票または無投票最多なら逮捕なし。１人ずつ開票する演出でも投票は同時。役職公開後に、対局中の非公開コメント、結果を知らない時点の取材、開示後の感想戦を区別して使う。修理成功時には投票を作らない。

## 検算と台本

`npm run studio:replay -- nyamens01` を実行し、`.studio/nyamens01/replay/editor.html` で発言前後を確認する。以後の収録では名前を置き換える。`replay.json` の `positions[0]` が初期配札、`rounds[t-1]` が一斉回答 t、`positions[t]` がその処理後。t は当番の手番数とは異なる。自席の見え方は各色 ID の HTML、観戦者は `spectator.html` で確認できる。

`.studio/収録名/edit.json` は [Shot](../../../../scripts/studio/games/nyamens/film/script.ts) の配列。必須は `scene`、`turn`、`text`。発声なしは空文字。話者を省略すると解説になる。以下は **nyamens01 の抜粋**。異なる収録ではその回の回答と手を使う。

```json
[
  {"scene":"roll","turn":2,"text":"３です。２から５が出たら、|その枚数を５人合わせて出します。"},
  {"scene":"seats","turn":4,"show":"counts","title":"提出 ４枚 ／ 必要 ３枚","text":"あ、４枚。"},
  {"scene":"open","turn":6,"text":"６、４、26。"},
  {"scene":"board","turn":7,"speaker":"GREEN","source":"publicSpeech","text":"いいね、アップに４、６、ダウンに26でいくよ。"},
  {"scene":"place","turn":8,"end":10,"pace":1.21,"text":""}
]
```

| 目的 | 指定 |
| --- | --- |
| 発言の出典 | `speaker` と `source` をセットで指定。`publicSpeech`、`privateComment`、`review` の連続した原文を抜粋。取材の `answer` は０始まり。引用はその回答の直前、それ以外は処理後を表示。`position` で過去の盤面を指定できる |
| 相談 | `seats` は全員、`close` は１人、`pair` は２人。宛先は回答の `to`、名前を明示して呼びかけた場合は `address` で補う。話題に出ただけの人を相手にしない。同じ turn の発言を並べるときは `together:true` で同時発言を示す |
| ルール・進行 | `title`、`goal`、`order`（配置例）、`roll`、`queue`（補充中の処理順）、`event` と `event:"okami" / "shirokuma" / "tuning"`。イベントを引いた瞬間と処理当番を区別する |
| 札の動き | `open` は公開した turn、`board` は公開後の確認。`place` は配置した turn。連続配置なら最後の turn を `end`、１枚の秒数を `pace` にする。`swap` は交換した turn。確定のフレームで数値・効果音を更新する |
| 推理 | `risk` と `feature` はその公開札の置き先。`reserve` は山札切れ後に公開情報から確定できる残りの数字だけを表示。`hand` と `focus` はその１人の非公開手札。最後まで役職と内訳を伏せる場合は、開示後にだけ使う |
| 答え合わせ | `case` の `show:"owners"` は提出確定時の持ち主。`show:"exchange"` は２回続けて交換したときに受け取った数字を新しい順に `cards` へ。`alternate` に配置手の配列を指定すると同じ公開札から合法性を検査して左右に並べる |
| 投票と結果 | `ballot` の `show:"rule"` はルール、`opened:1` から `5` は順次開票、`show:"result"` は開いたまま。`assume` は最後の投票先だけを仮定して再集計。`roles`、`result`、`credits` で正体・勝敗・クレジットを示す |
| 時間と読み | `lead`、`pause`、`hold` は声までの間、発声後の間、最低表示時間を秒で指定。縦棒で声を切らずに字幕を送り、改行は同時に出す２行に使う。`cutFrames` は音声冒頭からのフレーム数の配列（30 fps）。誤読は `reading` で直して字幕の原文は保つ |

### nyamens01 での確認例

- turn 56〜59 のチューニングは同じ列を２人が続けて交換する。手札に戻した２枚を示し、74 の一斉公開で戻ってきたことを確認する。83 の「けっこう大きい」は相対表現。88 で公開された数字の持ち主は、最後の答え合わせまで伏せる。
- turn 104 では手番前の宣言と実際の置き先を比較する。110 は同じ列の先頭が同じ数字で終わる別案がある。最終値だけでなく置いた順番と、置けずに残った札を並べる。111 の発言は全員同時。ほかの席の告白を聞く前に決めたことが分かるようにする。113 の仮の集計から実際の開票に戻るときは見出しも変える。
- 数字の列挙は文字数と音声の長さが大きく異なる。特に「６、４、26」「28、29」の直後の字幕を先に出さない。「下って」「手札が空」「予定通り下」「無投票」の読みを `readings.tsv` と試聴で確認する。

## 試写と出力

[制作環境と VOICEVOX Nemo](../../../../docs/studio/README.md#ローカルの準備)を用意する。キャッシュが揃った再生成では音声エンジンは不要。音源は `.studio/収録名/sound/` を優先し、次に `.studio/sound/` から同名 WAV を読む。[使用可能な曲と効果音](../../../../scripts/studio/games/nyamens/film/script.ts)と[ミキサー](../../../../scripts/studio/games/nyamens/film/mix.ts)を参照。新規の回は使う音だけを用意する。既存の素材を上書きしない。

```sh
export NODENV_VERSION=$(cat .node-version)
npm run studio:replay -- nyamens01
npm run studio:nyamens:icons -- nyamens01
npm run studio:film -- nyamens01 preview
npm run studio:film -- nyamens01 sample
npm run studio:audit -- nyamens01 sample
npm run studio:film -- nyamens01 render
npm run studio:audit -- nyamens01
npm run studio:thumbnail -- nyamens01
npm run studio:pack -- nyamens01
```

- 初回はボド箱の役職とイベントの SVG を `art/` に書き出す。保管した図版で再生成する場合は icons を省く。preview の `qc/page-*.jpg` は15カット単位。prepare で音声と字幕だけを作れる。編集途中のタイムラインや章は更新されるので、旧版は別に保管する。
- 試写は冒頭・判断の難しい手・決着を抜き出した `sample.json` を置く。同じ Shot 形式で各抜粋の最初に曲を書き、出力は `sample/film/movie.mp4`。本編は `film/movie.mp4`。再ミックスだけなら `mix` が使える。試写後、実際の出力を小画面・音声・映像と音の組み合わせで確認する。
- `qc/report.json` は版・章・音量・録音の同期、`captions.json` は字幕帯、`motion.json` は短い逆戻り候補、`coverage.json` は配置・出目・公開・交換・開票と別案の検算。公開発言を同じ turn の相手への返事に見せていないか、名前・読み・間・持ち主も人の目と耳で確認する。
- 表紙は `cover.json` に実際の配置の turn、別の席の `observer`、見出しの前半 `headline` と強調部 `accent` を指定する。例は `{"turn":104,"observer":"GREEN","headline":"なんで","accent":"箱に!?"}`。公開用の `titles.txt`、`description.txt`、`credits.txt` と非公開の `production.json` を用意する。概要欄には確定版の章と合成音声の表記を含める。
- `.studio/delivery/収録名/youtube.zip` は公開用、`production-private.zip` は全員の秘密を含む再編集用。後者を展開し `START.html` を開けば本編と記録を照合できる。再描画するときは記載の版のリポジトリで、展開した `.studio/` と同じ相対配置を使う。鍵、卓の途中保存、端末ログ、別の試合の資料を含めない。
