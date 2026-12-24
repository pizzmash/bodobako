# client

- `src/App.tsx` → `components/RoomPage.tsx` → `components/GameView.tsx` で盤面を表示。状態は `context/RoomContext.tsx`、通信は `lib/socket.ts`。盤面とプレイヤー欄の登録は [registry.ts](src/games/registry.ts)。新規追加と CSS の配置は[ゲームガイド](../../docs/games/index.md)を参照。
- `useRoom()` の gameState.gameId で型を絞り、操作はそのゲームの Move 型で送る。Hooks は早期 return より前で呼び、必要なら型を絞った子コンポーネントに分ける。
- 共通 UI、結果表示、モバイルタブ、右サイドバーを再利用する。固定値は Tailwind、計算値は inline style、複雑な装飾はゲーム固有の接頭辞を持つ CSS に置く。
- z-index は `src/styles/tokens.ts` の Z、画面幅は `useIsMobile()`（640px 未満）を参照。Tailwind と CSS で同名の keyframes を重複定義しない。アイコンは lucide-react か SVG、エラー表示は日本語。
- UI は実ブラウザで PC とスマホを確認。レイアウト変更は 639px と 640px の両側、最大人数、長い名前、モーダル、結果表示にも注意する。操作は表示だけでなく実際にクリックして検証。
- 同じ局面の確認には [Game Lab](../../docs/development.md#game-lab) を使う。画面サイズ、視点、モーダルや操作後の表示を確認し、実際の通信は E2E で検証する。
