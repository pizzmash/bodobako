# ゲームガイド

[収録ゲーム一覧](../../README.md#収録)のゲーム名から、採用ルール、表示してよい情報、終了条件、受け入れ確認と関連ファイルをたどれる。全ゲーム共通の入退室・再接続・再戦は[通信の仕様](../architecture.md)を参照。

各ページはこのアプリの実装とテストで確認した挙動を記録する。個別の裁定や出典がある場合は該当ページに記載する。市販版のルールや未確認の挙動を推測で補わず、変更依頼で決まった仕様、現状の制約、未決定の点を区別する。受け入れ確認には手動で確かめる項目も含む。

## ゲームの追加

通常はゲームごとの新規ファイルに加え、次の2ファイルを編集する。

| 登録先 | 登録内容 |
| --- | --- |
| [shared の一覧](../../packages/shared/src/games/index.ts) | 定義を import して games に登録。キーは定義の id と揃え、ロビーの表示順を保つ |
| [client の一覧](../../packages/client/src/games/registry.ts) | 同じキーで Board と PlayerSlot を lazy import。独自のアイコン、色、ログの拡張は任意 |

1. `docs/games/<id>.md` を作る。先頭をゲーム名の H1、本文冒頭を「2〜4人。」「2人以上。」など定義と同じ人数にする。下記4項目を H2 にし、ルール・盤面・テストへ相対リンクを張る。[ブラフィット](bluffit.md)が一例。
   - **進行と操作** で手番、同時入力、禁止手、特殊な裁定を決める。
   - **公開範囲** で自分と他人、公開前後、脱落時、復帰時の違いを明記する。
   - **終了と順位** で勝利条件、同点、例外を明記する。
   - **受け入れ確認** に具体的な局面、確認する席と期待結果を書く。
2. `packages/shared/src/games/<id>/definition.ts` に [GameDefinition](../../packages/shared/src/types/game.ts) を実装して shared に登録。状態、手、プレイヤー別表示を型引数にする。型宣言を生成できるよう、名前を付けた型は定義元のファイルで export する。shared のルートからの個別の再エクスポートは不要。全公開でも getPlayerView を実装する。入力は parseMove で形式を、validateMove で権限と合法性を検査し、applyMove で反映する。ランダムな処理や時刻は [GameRuntime と再生処理](../../packages/shared/src/testing/replay.ts) で検証できるようにする。
3. 同じディレクトリの `__tests__` に正常系、違反手、秘匿、終了、状態復元のテストを置く。最小・最大人数、保存と配信用 JSON、ログなどは[共通テスト](../../packages/shared/src/games/__tests__/registry.test.ts)にも自動で加わる。
4. `packages/client/src/games/<id>/` に Board と PlayerSlot を実装し client に登録する。型は shared の GameMove、GamePlayerView と gameState.gameId による絞り込みを使う。共通の GameView、RoomContext、Worker への個別分岐は不要。登録後は [Game Lab](../development.md#game-lab) に初期局面が追加され、[盤面の共通テスト](../../packages/client/src/dev/__tests__/boards.test.tsx)も走る。
5. [ロビーの画像生成とプロンプト](../lobby-images.md)を参考に紹介画像を生成し、`packages/client/public/lobby/<id>.webp` に保存する。ロビーと待機室で表示を確認する。
6. [対戦ヘルパー](../../e2e/fixtures/room.ts)を使って `e2e/tests/game-<id>.spec.ts` で開始、代表的な操作、復帰、終了と再戦を確認する。複数の視点で非公開情報を検査する。
7. `npm run update-readme` で一覧を生成し、`npm run test:game -- <id>`、対象の E2E、`npm run verify` を実行する。[検証手順](../testing.md)を参照。

## 既存ゲームの変更

- CPU を追加する場合は [CPU 対戦の共通基盤](../cpu-opponents.md)を参照。定義の `cpu` に席数の上限、本人用の表示からの行動判定と手の選択を登録する。
- ルールは先にテストで再現する。表示と送信情報を分け、以前に保存した対戦が再開できるか確認する。表示用データから非公開の状態を復元しない。
- UI は [Game Lab](../development.md#game-lab) で視点と画面幅を切り替え、実通信は E2E で検証する。再利用する局面のみ [scenes.ts](../../packages/client/src/dev/scenes.ts) に合法手の列を残す。
- スマホでは手番の判断に必要な相手の情報と操作をゲームタブ内に置く。プレイヤータブを開かずに対戦が完結するか、各席の公開範囲で確認する。プレイヤータブにはPCと同じ色分けされたプレイヤーカードを並べ、アバターから参加者情報を開く。縦横の回転では選択中のタブを保ち、終局・再戦時にはゲームへ戻る。通常表示の必要幅は [useCompactGame](../../packages/client/src/hooks/useCompactGame.ts) に渡し、ヘッダーとタブを除いた高さには `var(--game-height)` を使える。
- 新しいゲーム固有 CSS はゲーム配下に置き、クラス・アニメーション名に固有の接頭辞を付け、該当コンポーネントから読み込む。既存の Tailwind のレイヤーに依存する場合は [index.css](../../packages/client/src/index.css) の import 順を保つ。[global.css](../../packages/client/src/styles/global.css) に残っている旧スタイルは関連画面の変更時に移し、移動前後を比較する。
- 盤面で[共通の表示テーマ](../main-ui.md#表示テーマ)を使う場合は [registry.ts](../../packages/client/src/games/registry.ts) の `GameUI` に `supportsDarkMode: true` を指定する。[GameView](../../packages/client/src/components/GameView.tsx) が盤面に `.bb` を付け、背景と `color-scheme` を設定する。文字や境界線には [shell.css](../../packages/client/src/styles/shell.css) の `--ink`、`--muted`、`--line` などを使い、固有色は [ブロックスの例](../../packages/client/src/games/blokus/board.css)のように `light-dark()` で指定する。設定の保存と端末への追従は共通側が担当する。未指定または `false` の盤面は既存の配色を保つ。
- `PlayerSlot` は[共通の表示テーマ](../main-ui.md#表示テーマ)に従う。カードの地色と文字色を継承し、補足や強調には [match.css](../../packages/client/src/styles/match.css) の `bb-seat-note` や `bb-seat-value` を使う。盤面と同じ部品を使う場合、カード用の配色は `.bb-seat-detail` 内に限定する。
