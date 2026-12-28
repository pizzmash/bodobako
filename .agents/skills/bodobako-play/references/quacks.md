# クアックサルバーの対戦収録（quacks）

[ルールと操作](../../../../docs/games/quacks.md)と [shared](../../../../packages/shared/src/games/quacks/definition.ts) を先に確認する。[収録卓](../../../../scripts/studio/games/quacks/room.ts) は2〜4人、基本面、薬剤セット1、通常進行の全9回。動画の標準構成は4人。他の本や試験管を使う場合は先に収録卓の設定・保留・集計に対応する。

## 新規収録

1. リポジトリ直下で `export NODENV_VERSION=$(cat .node-version)`。初回は `npm run setup`。Worktree では[制作データを共有](../../../../docs/studio/README.md#worktree-で素材を共有する)し、既存名を避ける。`npm run test:game -- quacks` と `npm run studio:test` の成功を確認。
2. 進行役以外に人数分の独立したスレッドが使えることを確認。全員同じモデル・推論設定で新しいスレッドにする。配役例は下記。性格は選好として伝える。勝利、特定の購入、脱落、見せ場などを指示しない。振る舞いを事前プログラムで置き換えない。
3. 専用の使い捨てTTYで `stty -echo; export STUDIO_GAME=quacks; exec node --import tsx scripts/studio/room.ts new 収録名 0`。下の形式の JSON を1行で標準入力に渡す。`model` と `effort` は実際の設定に合わせる。席順とゲーム内の乱数は新規作成時の1回だけ無作為に決まる。検査用の seed や前の対戦の展開を指定しない。
4. 応答のポートとPIDは進行用。`recovery` は進行役だけの非公開保管先に分ける。各席には `seats` の本人分に限り一度使える番号を渡す。復旧鍵や番号を引数・ログ・報告・Git に残さない。席は `fork_turns: none` で起動する。
5. `kill -USR1 卓のPID` で未提出の席だけ確認できる。毎手の待ち時間に制限はない。復旧が必要なら同じスレッドのまま対応。端末終了時は `kill -USR2 卓のPID` で未使用番号を更新し、本人分だけを渡す。卓停止時は同じ版・ポート・収録名で `new` を `resume` に変更し、標準入力に復旧鍵を渡す。本人が復帰できない場合は記録を中断状態で残す。

```json
{"model":"Codex（親と同一の既定モデル）","effort":"medium","cast":{"NAGI":{"name":"ナギ","profile":"安全重視。安定して勝利点と購入機会を両立させる。リスクを慎重に見積もり、必要な勝負所は見逃さない。"},"GO":{"name":"ゴウ","profile":"ハイリスク・ハイリターン重視。先まで伸ばす利益やダイスを重く見る。局面を見て、冒すだけの価値がある危険を取る。"},"MIO":{"name":"ミオ","profile":"材料のコンボと相乗効果重視。引く順序や袋の組成を考え、噛み合う材料を集める。残りラウンドも考慮する。"},"SUZU":{"name":"スズ","profile":"ルビーと永続強化重視。印と材料効果から宝石を集め、次の起点や薬ビン、最終換算への投資を比較する。"}}}
```

## 各席に渡す指示

> 参加者として完了まで同じ端末だけを使う。他のファイル・ツール・他席のスレッドを調べない。TTY で `stty -echo; exec node scripts/studio/seat.mjs ポート` を起動し本人の番号を標準入力に一度だけ送る。以降は届いた局面ごとに今の自分で判断し、JSON 1行と改行を返す。自動選択はしない。空出力なら同じ端末を空入力で待つ。再表示は `?`。端末が停止したら進行役に再接続を依頼。個別取材と感想戦に回答し、完了表示を確認したら短い完了通知だけを返す。

進行役が一度限りの名前付きパイプを用意する場合は、上の起動と番号入力を `stty -echo; exec node scripts/studio/seat.mjs ポート --invite-fd 3<本人専用パイプ` に替える。パイプは進行役だけの一時ディレクトリに作り、受け渡し後に破棄する。

- `ready` は `{"turn":1,"say":"勝利条件の確認"}`。`play` は `{"turn":現在の番号,"action":"提示された鍵","say":"視聴者への一言"}`。番号は受け取ったものを使う。数字の鍵も文字列。購入は `buy` の後に半角空白で色と値を指定し、見送りなら `buy` だけ。選択時の短いコメントは対戦中は他の席に届かない。意図を説明できる一言を本人の言葉で。結果を知ってから書き足さない。
- A席が標準設定を確定する。1〜8回は個別に引き、9回目は毎回の合図で継続者が一斉公開。袋の内訳や山の順は席に渡さない。青、幸運カードの候補、確定内容は本人の View からのみ提示する。バースト後のD・Eや同時抽選も shared の処理に従う。
- `interview` では他席のコメントを伏せ、本人の結果と記録から振り返る。全員の回答後に `salon` で方針と取材内容を開示して感想戦。どちらも `turn` と `say` だけを送る。

## 検算と引き継ぎ

完了後に卓を止め、専用TTYで `stty -echo; export STUDIO_GAME=quacks; exec node --import tsx scripts/studio/room.ts export 収録名` に復旧鍵を入力。`npm run studio:replay -- 収録名` で回答・手の順、全局面、shared の再生、袋と得点を照合する。`.studio/収録名/record.json` が原本。`replay/editor.html`、`stats.json`、`decisions.json` は非公開。`replay/spectator.html` は公開分だけ、各IDの HTML は本人用。クリップの手番号には `position`、本人が見た時点には `seen` を使う。

映像も依頼されたときは [動画用の手順](../../bodobako-video/references/quacks.md) に同じ収録名で引き継ぐ。
