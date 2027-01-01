# worker

- `src/index.ts` は HTTP と WebSocket の入口。`src/RoomSession.ts` はルームごとの Durable Object。`src/lib/d1UserStorage.ts` と `src/lib/d1Invites.ts` はプロフィール、画像、フレンド、招待の D1 操作を担当。スキーマ変更は `migrations/` に新しい SQL を追加し、適用済みのファイルは変更しない。
- ルールは shared から取得。通信を変えたら shared の protocol 型、client の socket と RoomContext、保存済みのルームとの互換性を確認する。
- `npm run build:shared && npm test -w packages/worker` で Workers ランタイムを検証。WebSocket のテストは各自のルームを作成する。Hibernation API のため isolatedStorage は無効。
- 切断・再接続・退出・再戦は [テスト手順](../../docs/testing.md) に沿い、本人と別のプレイヤーで確認。認証情報や生の通信内容は記録しない。
- ビルドは dry-run。本番デプロイや実データの操作はローカル検証に含めない。
