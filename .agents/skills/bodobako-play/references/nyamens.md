# ニャーメンズの収録（nyamens）

ボド箱の[遊び方と公開範囲](../../../../docs/games/nyamens.md)、[手の検査と適用](../../../../packages/shared/src/games/nyamens/definition.ts)、[イベントと投票の裁定](../../../../packages/shared/src/games/nyamens/logic.ts)を正本とする。ボド箱は2〜5人用。この収録卓は **5人専用**。

## 開始前

- [制作環境](../../../../docs/studio/README.md#ローカルの準備)の Node で初回は `npm run setup`。別 Worktree で既存の素材を使う場合は `npm run studio:link`。先に `npm run studio:test` と `npm run test:game -- nyamens` を通す。
- 進行役とプレイヤー5人の空き枠を確認する。全員を同一条件の独立した新規スレッドで起動する。プレイヤーに親の文脈、ほかの席の手札・発言履歴、確認用の固定局面を渡さない。抽選は本番の1回だけ。役職は隊員5枚とアサシン2枚から5枚を配るのでアサシンがいない場合もある。
- 全員の目標は自分の陣営が勝つこと。キャラクターの演技、見せ場づくり、指定の作戦・台詞は頼まない。相談、沈黙、ブラフ、投票は各席が勝つために自分で決める。色・ニャー面・声は編集時に席を見分けるためのもの。
- 収録名は英数字、ハイフン、下線のみで未使用のものを選ぶ。以下の `nyamens02` は例。収録、再開、書き出しの**すべてで** `STUDIO_GAME=nyamens` を指定する。専用 TTY を使う。

```sh
export NODENV_VERSION=$(cat .node-version)
stty -echo; STUDIO_GAME=nyamens exec node --import tsx scripts/studio/room.ts new nyamens02 0
```

標準入力へ次の形式を1行で渡す。モデルと推論設定は実際に使用するものに合わせる。色駒で映像を作るときはこの5つのIDと名前を保つ。

```json
{"model":"gpt-6.3-astra","effort":"medium","cast":{"RED":{"name":"赤","profile":"自分の陣営の勝利を目指す"},"BLUE":{"name":"青","profile":"自分の陣営の勝利を目指す"},"YELLOW":{"name":"黄","profile":"自分の陣営の勝利を目指す"},"GREEN":{"name":"緑","profile":"自分の陣営の勝利を目指す"},"PURPLE":{"name":"紫","profile":"自分の陣営の勝利を目指す"}}}
```

初回の応答から進行役は port、pid、recovery を保管し、seats の一回限りの受取番号を各本人にだけ渡す。復旧鍵は共有ディレクトリ、引数、チャットの報告、配布資料、Git に残さない。

## 各席に渡す指示

`fork_turns: none` で起動する。以下のポートと受取番号を席別に渡す。

> ボド箱の参加者です。指定の端末だけを使用します。ファイルや別ツールでの調査、他席との直接通信、自動判断・自動返信は禁止です。TTY で `stty -echo; exec node scripts/studio/seat.mjs ポート` を起動し、受取番号を改行付きで一度だけ標準入力に渡してください。以後、届いた説明と自分の情報で判断し、毎回 turn を含む JSON 1行と改行を同じ端末に送ってください。出力が空なら空入力で待ち、再表示は `?`。接続が閉じた場合のみ進行役に再接続を依頼してください。個別取材、感想戦を含めて「完了」まで同じ席を担当し、最後は完了通知だけを返してください。

## 進行と秘密

- [卓の進行](../../../../scripts/studio/games/nyamens/match.ts)と[各席の入力](../../../../scripts/studio/games/nyamens/packet.ts)を参照。各手は shared で検査する。出目・補充・最後の通知確認も入力が必要。公開発言は全員が聞き、宛先は `to` に入れる。手札の具体的な数字を発言しない。同一 turn の発言は全員から集まった後に同時開示する。
- 通常の提出は全員の合計が出目と等しくなるまで再選択できる。手札が足りないときは全員の残り全部。オオカミは各1枚。条件が揃った時点で当番が確定か選び直しを決める。公開札は混ぜ、持ち主を表示しない。配置順、箱の使い方、シロクマの指名、チューニングの交換は当番本人が決める。
- 修理失敗時は公開討論を2巡、希望があれば3巡目を行い、全員で秘密投票する。無投票も集計し、単独最多の1人だけを逮捕する。同票または無投票最多なら逮捕しない。アサシンが2人なら、どちらか1人の逮捕で隊員の勝ち。成功時は投票を省く。
- 個別取材を全員分回収するまでは各自の投票先と自分の役職、アサシンなら仲間だけを本人に表示する。全員の回答後に結果・役職・票と取材回答を開示し、同じ5人で感想戦を2巡行う。試合中の個別コメントと開示後の発言は区別する。

## 中断・書き出し・検算

進行役は `kill -USR1 卓のPID` で進捗だけを確認できる。切断時は同じスレッドで復帰する。受取番号の再発行は `kill -USR2 卓のPID`。卓が止まった場合は旧プロセスの停止を確認し、同じコード・収録名・ポートで `new` を `resume` に替え、復旧鍵を標準入力へ送る。

全席の完了後に卓を Ctrl+C で停止。別の専用 TTY で次を実行し、復旧鍵を標準入力へ送る。

```sh
stty -echo; STUDIO_GAME=nyamens exec node --import tsx scripts/studio/room.ts export nyamens02
```

`npm run studio:replay -- nyamens02` が回答の順序、本人別の表示、全手、各局面と shared の再生結果を照合する。`.studio/nyamens02/replay/` の `verification.json` に検査数、`editor.html` に全視点、`spectator.html` と各 ID の HTML に視点別の記録が入る。原本 `record.json` と編集データは非公開。映像化する場合は[ニャーメンズの動画制作](../../bodobako-video/references/nyamens.md)に収録名を引き継ぐ。
