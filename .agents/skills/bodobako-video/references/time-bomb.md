# タイムボムの動画制作（time-bomb、５人）

[５席の収録](../../bodobako-play/references/time-bomb.md)から書き出した基本ルールの対戦を使う。[ボド箱のルール](../../../../docs/games/time-bomb.md)と [shared](../../../../packages/shared/src/games/time-bomb/logic.ts) で手を検算する。

## 構成

1. 予告を省く回はタイトルから遊び方に入り、迷った手や名場面は本番で一度見せる。予告を使う回は実戦の一節から入り、切断結果と他人の陣営を隠す。
2. 冒頭は「ニッパーで他人の伏せたカードを１枚切る」「時空警察３人は解除５枚で勝ち」「ボマー団２人は爆発か時間切れで勝ち」を絵で説明する。誰と一緒に推理するか決める。味方の正体も、自分のカードの位置も知らない。
3. 最初に相談するところで、全員に聞こえ、嘘をついてもよいことを話す。申告は任意。申告と実際の内訳は別にする。誰かが爆弾を持つだけでは陣営の根拠にならない。公開前の同じ巡の相談を掛け合いにしない。
4. 進行を詳しく見せる回は「遊び方　例」で赤が青を切り、青が赤を切り返すところまで見せる。全員で５回切って１ラウンド。残った２０枚を４枚ずつ配り、解除数は引き継いで最大４ラウンド。手を受け渡す相手の意味は実戦で補う。カードの位置を詰めない。５回目は判定が終わってから次のラウンドを表示する。
5. 誰を疑って誰に託したのか、根拠になる出来事の直後に本人の言葉を置く。結果の後に５人の正体を開き、対戦中の本人のコメント、正体公開前の個別取材、公開後の感想戦から疑問を回収する。
6. わざと「し〜ん」を切る場面では、誰の解除を先に取りたいのか、ニッパーを誰に渡すのか、あと何回切れるのかを順に見せる。ほかの案も成立するなら、同じ局面から `validateMove` と `applyMove` で両方を確かめる。実戦で選ばなかった手は「〜なら」と区別し、順番を変えるだけで二択の確率も変わるように見せない。

## 編集データ

[制作環境](../../../../docs/studio/README.md#ローカルの準備)で `npm run studio:replay -- timebomb01` を実行。以下は収録名の例。別の収録では名前と回答番号を置き換える。`.studio/収録名/replay/editor.html`、各席の HTML、`spectator.html` を見比べる。`positions[0]` は配札直後、`rounds[t-1]` が回答 t、`positions[t]` がその処理後。切断の回答番号は `cuts` にある。

`.studio/収録名/edit.json` と試写用の `sample.json` は [Shot](../../../../scripts/studio/games/time-bomb/film/script.ts) の配列。試写では各抜粋の先頭にその時の `music` を指定する。例は timebomb01 の最初の切断。

```json
[
  {"scene":"choice","turn":3,"speaker":"PURPLE","source":"publicSpeech","address":"GREEN","text":"じゃあ緑、こっちに返してね。"},
  {"scene":"cut","turn":3,"text":"し〜ん…。","reading":"しーん。","music":"ticktock"},
  {"scene":"silent","turn":3,"text":"このカードは空振り。|１回切ったことにはなります。","point":1,"title":"１手消費"},
  {"scene":"pass","turn":3,"text":"切られた緑に、|ニッパーが移ります。"}
]
```

| 目的 | 指定 |
| --- | --- |
| 解説・発言 | 必須は `scene`、`turn`、`text`。無言なら空文字。引用は `speaker` と `source` を指定し、`publicSpeech`、`privateComment`、`review` の連続した原文から取る。取材の `answer` は０始まり。記録の宛先に加え、明示的な呼びかけは `address` を指定できる |
| 予告・ルール | `teaser:true` で予告。選んだ位置も伏せるなら `cards` や `talk` を使う。`title`、`how`、`police`、`bomber`、`silent` は説明用 |
| 相談 | `lineup` は５人。`talk` は１人か相手を添えて２人。`claims` はその巡の発言にある解除の申告数を席順で `declared` に並べ、`visible` 人まで表示。省略時は合計と実際の残り枚数を比較する。全員が枚数を明言した場合に使う |
| 推理 | `cards` は `focus` か発言者の公開済みの札。`secret` では本人が知る種類ごとの枚数だけを描く。`position` で以前の局面を指定できる。`evidence` は `focus` と `partner` を比べる。`relay:true` でニッパーの往復を図解できる |
| 判定 | `choice`、`cut`、`pass` は実際に切った `turn` を指定。`choice` は直前の配置、`cut` は選んだ札を開く。`suspense` は刃が閉じるまでの秒数。効果音・カード・解除数は確定フレームに同期。`pass` は次の係、`deal` は配り直し。本編に全手の `cut` が順に必要 |
| 結末 | `result` で勝敗、`roles` で５人の正体。`hide:true` の `roles` は公開前の問いかけ。`flashback:true` で以前の場面を振り返り、最後は `credits` |
| 字幕・章 | 半角の縦棒で字幕を送る。`point` は強調を始める字幕（０始まり）。`reading` に発音の修正、`cutFrames` に声の開始から測った区切りのフレーム数の配列を指定できる。`lead`、`pause`、`hold` は発声前・後・最小表示時間を秒で指定。`chapter` で章を始める |

## 図解と連戦

- [手順の例](../../../../scripts/studio/games/time-bomb/film/example.ts)には `scene:"example"`、`turn:0` と `example` の種類を指定。順に `deck`（全２５枚）、`hand`（青だけが知る枚数）、`offer`（申告）、`choose`、`hit`、`pass`（赤から青へ）、`reply`、`miss`、`return`（青から赤へ）、`five`、`redeal`、`rounds`。１人５枚の配札は `deal` の `turn:0`。例には実戦の発言や手札を使わず、切断回数にも含めない。
- `five` の字幕は３つに区切る。最初は実演した２枚、２つ目で３枚を加えて５回を数え、３つ目で各回を切った人を順に表示する。赤と青だけで交互に５回切る例で、１人１回の決まりがないことを伝える。
- ２試合を１本にする場合、両方の収録で `studio:replay` を実行。２戦目のフォルダーにだけ以下の形式で `edit.json` と `sample.json` を置く。配列の中身は各試合の Shot。下は試写用の短い例。

```json
{
  "firstRecording": "timebomb01",
  "first": [{"scene":"match","turn":0,"title":"誰を信じる？","text":"第１戦。","music":"ticktock"}],
  "second": [{"scene":"match","turn":0,"title":"同じ５人でもう一度","text":"第２戦。","music":"gambit"}]
}
```

- [連戦の検算](../../../../scripts/studio/games/time-bomb/film/program.ts)は試合ごとに `turn` と `position` を解釈し、両方で全手・５人の発言・勝敗と正体発表を確認する。時刻だけをつなぐ。第２戦で陣営と札を引き直すことを伝える。実際の記憶の引き継ぎは[対戦の手順](../../bodobako-play/references/time-bomb.md#記憶を引き継ぐ再戦)で確認する。サムネイルの `rematch:true` は「AI５人 全２戦」。音源は２戦目の `sound/` または共通の `.studio/sound/` に用意する。
- 書き出し以降は２戦目の収録名を指定する。検査後の１戦目の記録変更も検出する。非公開の `START.html` では試合別の切断番号、原文とリプレイを開ける。

## 試写・書き出し

[声と色](../../../../scripts/studio/core/film/cast.ts)は５席と解説で固定。[音声合成](../../../../docs/studio/README.md#新しいセリフを合成するとき)はキャッシュがない場合に使う。音源は `.studio/収録名/sound/曲名.wav` が優先で、なければ `.studio/sound/` を使う。timebomb01 は `ticktock`、`pressure`、`fuse` と `snip`、`signal`、共通の `card`、`wood`、`toast`。新しい音源の名前と効果音の位置は [script.ts](../../../../scripts/studio/games/time-bomb/film/script.ts)、音量は [render.ts](../../../../scripts/studio/games/time-bomb/film/render.ts) で確認する。

```sh
npm run studio:film -- timebomb01 prepare
npm run studio:film -- timebomb01 preview
npm run studio:film -- timebomb01 sample
npm run studio:audit -- timebomb01 sample
npm run studio:film -- timebomb01 render
npm run studio:audit -- timebomb01
npm run studio:thumbnail -- timebomb01
npm run studio:pack -- timebomb01
```

- `prepare` は音声・字幕・章、`preview` は `qc/page-*.jpg`。台本を変えたら試写を見直す。`sample/film/movie.mp4` と本編 `film/movie.mp4` を分けて保存する。`mix` は対応する映像の断片がすべてある場合に使える。
- 小画面と音声で、誰が誰の何番を切るか、結果を先読みしていないか、助数詞や方角が自然かを確認。検査結果は `qc/`。字幕帯は全フレーム、転換と切断は前後の描画との相関も調べる。`motion.json` の候補は目で確かめる。
- `cover.json` に例として `{"title":"解除か","question":"爆弾か？","dark":true}` を保存。サムネイルは `thumbnail.jpg`。タイトルは `titles.txt`、概要は `description.txt` に確定した `chapters.txt` と声のクレジットを含める。[素材の記載](../../../../docs/studio/credits.md)と `credits.txt` を照合する。制作情報は `production.json` に置く。
- `.studio/delivery/収録名/youtube.zip` に投稿用だけを収録。`production-private.zip` は全員の非公開情報入り。展開先の `START.html` からカット・発言と原文を確認できる。保管先は非公開にする。

## 本編と同じ駒を使うサムネイル

表紙の人物・表情・胸の印・ヘッドセット・導線は[本編の描画](../../../../scripts/studio/games/time-bomb/film/art.ts)を共用する。他の動画を参考にするときは文字の読みやすさや配色を参考にし、構図はそのゲームで迷う瞬間から考える。

\`cover.json\` に以下のいずれかを設定し、\`npm run studio:thumbnail -- 収録名\` で \`thumbnail.jpg\` を出力する。これらは固定のイラストなので、発言と局面が実際の対戦に合う場合に使う。表紙を変更したら投稿用の梱包もやり直す。

| 設定 | 場面 |
| --- | --- |
| \`{"scene":"choice"}\` | 「片方は爆弾！」と２枚の伏せ札 |
| \`{"scene":"trust"}\` | 「こっち切って！」と誘う黄と迷う紫 |
| \`{"scene":"cut"}\` | 「解除か爆発か」と２種類のカード |
