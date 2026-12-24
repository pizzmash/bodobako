# ゲームガイド

ゲーム ID は [登録一覧](../../packages/shared/src/games/index.ts) を参照。個別仕様は [コヨーテ](../coyote-spec.md)、[ブラフィット](bluffit.md) を参照。

## ゲームの追加

1. 採用ルール、公開範囲、終了条件と受け入れ条件を docs/games に記録する。
2. packages/shared/src/games/ 以下に型、ロジック、定義、テストを追加する。shared の games/index.ts の ID・型・登録、必要な公開型を src/index.ts に追加。
3. packages/client/src/games/ 以下に Board と PlayerSlot を配置。RoomContext の GameStateEntry と GameView の遅延読み込み、分岐、表示マップに登録。任意でサイドバー拡張とアイコンを追加。
4. Worker は共通の GameDefinition を使用する。追加したゲームの E2E を用意し、対戦・結果・復帰・再戦を検証する。
5. `npm run update-readme` と [検証手順](../testing.md) を実行する。
