# Bodobako - ボド箱

ブラウザ用リアルタイムマルチプレイヤーボードゲームプラットフォーム。
ルームコードを共有してオンライン対戦が可能。

## 技術スタック

| レイヤー       | 技術                                               |
| -------------- | -------------------------------------------------- |
| 言語           | TypeScript (strict mode)                       |
| フロントエンド | React 19 + Vite 6 + React Router v7                |
| バックエンド   | Hono 4 + Cloudflare Workers + Durable Objects + D1 |
| 通信           | ネイティブ WebSocket（reqIdベースプロトコル）      |
| 認証           | Firebase Authentication（Google サインイン）       |
| モジュール     | ES Modules                                         |
| パッケージ管理 | npm workspaces (monorepo)                          |

## 開発

[.node-version](.node-version) の Node.js と npm 11 で以下を実行し、表示された Client URL を開きます。ゲスト対戦は Firebase の設定なしで利用できます。

```bash
npm run setup
npm run dev
```

- [環境構築・並行開発・デプロイ](docs/development.md)
- [アーキテクチャと通信](docs/architecture.md)
- [D1 の無料枠・運用の目安](docs/d1-usage.md)
- [R2 から D1 への移行・復旧手順](docs/user-migration.md)
- [テストと不具合調査](docs/testing.md)
- [ゲーム仕様・追加方法](docs/games/index.md)
- [エージェント向けの作業手順](AGENTS.md)
- [開発基盤の変更前後の検証結果](docs/baseline.md)

## 収録

<!-- GAMES:START -->
| ゲーム | 人数 | 概要 |
|--------|------|------|
| [コヨーテ](docs/games/coyote.md) | 2〜10人 | 自分だけ見えない。数字を上げるか、見破るか。月夜のブラフカードゲーム |
| [あいうえバトル](docs/games/aiuebattle.md) | 2〜5人 | お題に沿った言葉を書き、相手の文字を当てて攻撃するワードバトル |
| [チャオチャオ](docs/games/ciao-ciao.md) | 2〜4人 | サイコロを振ってウソをつけ！橋を渡るブラフすごろく |
| [シティチェイス](docs/games/citychase.md) | 2〜4人 | 犯人と警察に分かれて、5×5のビル群を舞台に追跡劇を繰り広げる非対称対戦ゲーム |
| [音速飯点](docs/games/sonic-restaurant.md) | 2〜6人 | 中華料理の具材カードをスピード勝負で重ねて、いち早く手札を無くせ！ |
| [ブロックス](docs/games/blokus.md) | 2〜4人 | 20×20 の盤面にピースを角で繋げて配置する陣取りゲーム |
| [ブロックストライゴン](docs/games/blokus-trigon.md) | 2〜4人 | 三角形のピースを角で繋げて配置する六角形盤面の陣取りゲーム |
| [ナナ](docs/games/nana.md) | 2〜5人 | 7をねらえ！3枚ペアの神経衰弱ゲーム |
| [ニャーメンズ](docs/games/nyamens.md) | 2〜5人 | アサシンが潜む協力修理ゲーム。全30枚のカードを順番に並べ修理を完成させよ！ |
| [ハイパーロボット](docs/games/hyper-robot.md) | 2人以上 | 壁にぶつかるまでスライド移動！最少手数でロボットをゴールへ導け！ |
| [ブラフィット](docs/games/bluffit.md) | 2〜6人 | 伏せた1枚で読み合うBLUFFIT。場の得点を取るか、一騎打ちで奪うか。 |
| [ヘルパゴス](docs/games/hellapagos.md) | 3〜12人 | 嵐が来る前に、いかだで無人島を脱出しよう。限られた水と食料をめぐるサバイバル交渉ゲーム |
| [タイムボム](docs/games/time-bomb.md) | 3〜8人 | 陣営を隠して相談し、誰かの導線を1本切ろう。時空警察は完全解除を、ボマー団は爆発を狙う正体隠匿ゲーム |
| [クアックサルバー](docs/games/quacks.md) | 2〜4人 | 薬袋から材料を引いて鍋で調合。白が多すぎるとバースト！ 材料を買い足し、9回の調合で一番の薬師を目指そう |
| [ガイスター](docs/games/geister.md) | 2人 | 相手のおばけの色を読み、青を逃がすか、赤を取らせよう。 |
<!-- GAMES:END -->
