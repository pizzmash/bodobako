# タイムボムの収録（time-bomb）

[ボド箱の仕様](../../../../docs/games/time-bomb.md)の基本ルール、5人専用。時空警察3人・ボマー団2人。スパイなし。ピックアップする手や台詞を指定せず、全員が自陣営の勝利を目指す。

## 準備と起動

[制作環境](../../../../docs/studio/README.md#ローカルの準備)を用意する。別 Worktree では必要に応じて `npm run studio:link` を実行。`npm run test:game -- time-bomb` と `npm run studio:test` を通す。進行役のほかに5席の空き枠を確保する。

未使用の収録名と専用 TTY で起動する。例の `timebomb01` は既存の収録を再現するときのみそのまま使う。再戦も別の収録名を使い、席順・陣営・導線を引き直す。

```sh
export NODENV_VERSION=$(cat .node-version)
stty -echo -icanon; STUDIO_GAME=time-bomb exec node --import tsx scripts/studio/room.ts new timebomb01 0
```

モデルと設定を実際の配役に合わせて次の形式の1行を標準入力に渡す。色と声を引き継ぐ場合は ID と名前を保つ。

```json
{"model":"gpt-6.3-astra","effort":"medium","cast":{"RED":{"name":"赤","profile":"自陣営の勝利を目指す"},"BLUE":{"name":"青","profile":"自陣営の勝利を目指す"},"YELLOW":{"name":"黄","profile":"自陣営の勝利を目指す"},"GREEN":{"name":"緑","profile":"自陣営の勝利を目指す"},"PURPLE":{"name":"紫","profile":"自陣営の勝利を目指す"}}}
```

復旧鍵は進行役だけが保管。ログや引数、制作資料には入れない。初回応答のポートと本人用の受取番号だけを各席に渡す。新しい５人は全席を同じ条件の `fork_turns: none` で起動する。席の指示例は以下。

> 専用の端末だけで実戦に参加してください。ファイルの調査、他の席との直接通信、自動判断や自動返信をしないこと。TTY で `stty -echo; exec node scripts/studio/seat.mjs ポート番号` を実行し、本人用の受取番号を標準入力へ1行で送ります。届いた説明と本人の情報だけを使い、turn を含む JSON を1行ずつ改行付きで送ってください。空出力なら同じ端末で待ち、再表示は ? です。個別取材と感想戦を含め、完了まで同じ席を担当し、終了時は完了だけを報告してください。

### 記憶を引き継ぐ再戦

同じ５人で前回の経験を生かす依頼なら、１戦目の感想戦を終えた５席のスレッドと色の対応を確認する。各スレッドへ `followup_task` で新しい卓の本人用の案内を渡す。引き継ぐのは本人の記憶と前回の感想戦までに本人が聞いたこと。編集用の全視点データを渡さない。前の席を確認できない場合は、代役を本人と扱わない。

作戦の検討を依頼された場合は全員に同じ内容を伝える。たとえば、ボマー団になったら早いうちに解除を助けて信用を得る手も考え、警察なら申告と切断結果の両方を見て相手を選ぶ。各席の行動と結末は指定しない。

## 相談と確認

- [進行](../../../../scripts/studio/games/time-bomb/match.ts)と[本人への説明](../../../../scripts/studio/games/time-bomb/packet.ts)を参照。各手の前に全員で公開相談、ラウンド最初の手だけもう1巡。発言は任意。各巡の全員分が揃ってから公開する。ニッパー係は任意で1席を指名して1回質問できる。返事も全員が聞く。進行役による手の補完は行わない。
- 係だけが他人の未切断の位置を指定。席順と札は別の乱数列で決め、[shared](../../../../packages/shared/src/games/time-bomb/logic.ts) で判定する。5回ごとに残りを混ぜ、最大4ラウンド。各自が分かるのは自身の陣営と内訳まで。位置は持ち主にも不明。陣営が同じ人も知らない。
- 終局直後は決着理由を伝える。全員の個別取材が揃ってから陣営と取材内容を見せ、感想戦を2巡行う。試合中の個別コメントは他の席へ渡さない。
- 進捗は `kill -USR1 卓のPID`。切断時は同じスレッドで再接続、番号の再発行は `kill -USR2 卓のPID`。停止時は同じ版・ポート・収録名で `new` を `resume` に替えて復旧鍵を標準入力から渡す。途中の回答も照合して再開する。
- 全員の完了後、卓を Ctrl+C で止めて別の TTY を使う。以下の最初のコマンドに復旧鍵を標準入力から渡す。書き出し後に2つ目を実行する。

```sh
stty -echo; STUDIO_GAME=time-bomb exec node --import tsx scripts/studio/room.ts export timebomb01
npm run studio:replay -- timebomb01
```

`.studio/収録名/replay/` の `verification.json` に検査結果、`editor.html` に全視点、`spectator.html` と各席 ID の HTML に視点別の情報が入る。原本と編集者のデータ、各自の情報は非公開。

動画化するときは[編集・試写・梱包](../../bodobako-video/references/time-bomb.md)へ進む。
