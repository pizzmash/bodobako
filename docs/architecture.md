# アーキテクチャと通信

| 領域 | 入口 | 責務 |
| --- | --- | --- |
| shared | [GameDefinition](../packages/shared/src/types/game.ts)、[ゲーム一覧](../packages/shared/src/games/index.ts) | ゲームの初期化、入力解析、ルール、勝敗、プレイヤー別の表示 |
| worker | [HTTP](../packages/worker/src/index.ts)、[RoomSession](../packages/worker/src/RoomSession.ts) | Hono、ルームごとの Durable Object、WebSocket、保存、切断猶予 |
| client | [App](../packages/client/src/App.tsx)、[RoomContext](../packages/client/src/context/RoomContext.tsx)、[GameView](../packages/client/src/components/GameView.tsx) | React Router、ブラウザのセッション、盤面とサイドバー |

## 対戦の流れ

1. ロビー `/` で名前を入力し、作成は HTTP `POST /rooms`、参加は WebSocket の `room:join`。セッションはブラウザの localStorage に保持する。ルームの URL は `/room/:code`。
2. [socket](../packages/client/src/lib/socket.ts) が接続を維持する。参加と明示的な復帰は reqId と ack で対応付ける。[メッセージ型](../packages/shared/src/types/protocol.ts) を参照。
3. [CPU 対戦](cpu-opponents.md)に対応するゲームでは待機中にホストが CPU 席を増減できる。開始操作で Worker が参加順をシャッフルし、ゲームを初期化する。人間と CPU の手の確定は parseMove → validateMove → applyMove。状態は DO storage の room に保存する。
4. shared の登録からゲーム ID、内部状態、手、プレイヤー別表示の型を導出する。[client の登録](../packages/client/src/games/registry.ts)から Board と PlayerSlot を読み込み、本人向け状態を表示する。[useGameLog](../packages/client/src/hooks/useGameLog.ts) が表示の差分からログを生成する。終了時には結果と再戦希望を共有する。
5. 直接アクセスと再読み込みは [RoomPage](../packages/client/src/components/RoomPage.tsx) が制御する。既存セッションの復帰を試し、失敗時に参加処理へ移る。ブラウザの戻る操作は退出確認を挟む。

## 認証とプロフィール

ゲスト対戦では Firebase は不要。設定時は [AuthContext](../packages/client/src/context/AuthContext.tsx) で Google ログインと ID トークンを管理し、Worker が jose で検証する。プロフィール、フレンド、招待は [R2 の保存処理](../packages/worker/src/lib/r2UserStorage.ts) が担当する。ローカルのゲスト E2E は実際の Google ログインを検証しない。

- 新しい席を作る `POST /rooms` と `room:join` は認証とプロフィールの復元を待つ。ゲストは ID トークンを省略する。トークンが届いた場合は検証した UID を席の `userId` に使い、検証失敗時には席を作らない。既存の席はセッションで復帰でき、その際に席のアカウントは変更しない。
- [RoomPage](../packages/client/src/components/RoomPage.tsx) は入室から退出まで、[公開プロフィール](../packages/client/src/components/AppHeader/hooks/useParticipantProfiles.ts)を UID ごとに取得して共有する。参加応答と `room:updated` が続いても同じ取得を使い、通信エラーとサーバーエラー時は一度再試行する。表示対象から外れた人の取得は取り消す。

## 状態の復元

- 全員共通の RoomInfo の gameState は互換用の null。開始・更新・復帰の本体は同じプレイヤー別変換を使う。結果の参加者一覧は退出者の名前も表示できるよう終了時に保持する。
- [クアックサルバー](games/quacks.md)のようにゲーム定義で `roomOptions.showReconnectingSeats` を有効にした対戦では、最後の接続が切れたときも `room:updated` を送り、`reconnectingPlayerIds` に復帰待ちの席のIDを載せる。ルールの判断番号や対戦の更新番号は変えない。手が不成立なら `getMoveError` で指定された理由を送信者だけに返す。
- `roomOptions.unrankedOnForfeit` が有効なら、途中終了の結果は `ranking: null` と退出者を返す。`roomOptions.requireRematchRequests` が有効なら、希望者が0人のときも、再戦にはホストを含む最低参加人数の希望が必要。
- 入室後の通信再開では socket が `session:reconnect` を明示的に送り、対応する ack の RoomSnapshot を RoomContext に渡す。ページ再読み込みとロビーからの `room:join` も同じ復元処理を使う。接続直後の固定 ID の ack は個別リクエストへの応答と区別する。本人の席は作成時の HTTP 応答または本人用のスナップショットで確定する。
- [ニャーメンズ](games/nyamens.md)の補充の自動確認や[ハイパーロボット](games/hyper-robot.md)の移動では、送信前に RoomContext の `isSessionCurrent()` で現在の接続に対応する局面かを確認する。通信再開後は本人用の状態が復元されるまで待つ。同じ局面に復帰したときも、通常のルーム更新と区別できる。
- 通信断後の自動復帰には `resume=1` を付ける。その席やルームがなくなった場合は Worker から理由付きの `room:left` を返し、再接続を終了する。初めての入室や、ロビーからの参加ではこの指定を使わない。
- 対戦ごとに gameInstanceId を変え、手を適用するたびに revision を増やす。再接続で同じ更新を繰り返し適用せず、再戦中は前の対戦の更新を無視する。旧形式のルームは初回の読み込みで不足する対戦 ID と結果の参加者一覧を補い、次の休眠に備えて保存する。旧形式で既に退出していた参加者は復元できない。

## 切断・退出・再戦

- 同じ席の接続がすべて閉じた時点から標準30秒の猶予を設ける。期限より前に復帰すればその席の予約を解除する。
- 時間制の局面ではゲーム定義の `getTimer` が絶対時刻と、時間切れで適用する手を返す。Durable Object の alarm はルームに1つなので、切断した全席の猶予、ゲームの期限、連続する CPU の次の手のうち最も早い時刻に合わせる。接続と手の受信時にも期限を調べ、同時刻なら退出を先に処理する。ゲームの自動進行でも通常の手と同じく revision を増やして保存・配信する。
- 旧形式のゲーム状態は初回読み込み時にゲーム定義の `restoreState` で変換して保存し、alarm を設定し直す。ハイパーロボットは旧データの計時開始時刻から締め切りを復元する。
- 明示的な退出と猶予切れを同じ処理で確定する。ホストがいなくなった場合は、退出予約のない人間を優先して入室順に引き継ぐ。プレイ中の退出は従来通りその人の敗退で対戦終了。最後の人間が退出すると CPU 席が残っていても保存データを削除する。
- 再戦では希望者にホストが含まれ、最小人数が揃ったことを再確認してから非参加者に room:left を送る。希望を収集しない開始操作は従来通り全員で開始する。
