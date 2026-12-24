# shared

- `src/games/<id>/` にルールを閉じ込める。React、HTTP、Cloudflare API は使わない。相対 import の拡張子は `.js`。
- `src/types/game.ts` の GameDefinition に従い、入力の構造検証、ルール検証、適用を分ける。手番、同時選択、勝敗、保存後の復元、本人以外の視界をテストする。
- 変更中はルートで `npm run test:game -- <id>`。dev はソースを直接参照する。client と worker の個別の workspace テスト前は `npm run build:shared`。
- 追加手順と各ゲーム固有の判断は [ゲームガイド](../../docs/games/index.md) を参照。
- 乱数・時刻が必要なら GameRuntime の任意引数で再生可能にする。通常対戦の乱数列を変更しない。局面のテストには [replayGame](src/testing/replay.ts) を使える。
