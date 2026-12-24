# ボド箱の開発

オンライン対戦を提供する npm workspaces。変更範囲に応じて下のガイドを読む。

| 作業 | 最初に読むもの |
| --- | --- |
| 開発環境・Worktree | [環境構築](docs/development.md) |
| ゲームのルール・型・追加 | [shared](packages/shared/AGENTS.md)、[ゲーム追加](docs/games/index.md) |
| 表示・操作・レスポンシブ | [client](packages/client/AGENTS.md) |
| 入退室・通信・保存 | [worker](packages/worker/AGENTS.md)、[通信経路](docs/architecture.md) |
| 変更の確認 | [テスト](docs/testing.md) |

## 作業の流れ

1. 依頼に対応する仕様と既存テストを調べ、ユーザーから見た完了条件を決める。不具合ならまず再現する。
2. 新しい checkout は `.node-version` の Node で `npm run setup`。nodenv の環境変数が優先される場合は `export NODENV_VERSION=$(cat .node-version)` を先に実行する。
3. `npm run dev` が表示する URL で確認する。手動対戦と Playwright はそれぞれ独立したローカル Worker を使う。本番設定のコピーやデプロイは不要。
4. 実装と同じ変更に仕様と回帰テストを含める。ゲームの挙動、ロビー順、デザイン、操作感は依頼された範囲でだけ変える。
5. 変更中は `npm run test:game -- <id>` や `npm run test:e2e -- <ファイル名>` を使う。完了前に `npm run check` と変更に応じた検証を実行。共通基盤や複数パッケージの変更は `npm run verify`。
6. 検証結果と未確認の点を報告する。コミットは機能単位で日本語の件名にする。

## 守ること

- ルールの正本は shared、対戦の確定は Worker、操作と表示は client。クライアントからの入力は検証する。
- 秘匿情報は送信前にプレイヤー別に変換する。セッション・認証トークンや他者の手札をログに残さない。
- `dist` や生成されたゲーム一覧を手で編集しない。一覧は `npm run update-readme`。
- 他の Worktree やユーザーの変更は維持する。ポート衝突時には他のサーバーを使い回さない。
