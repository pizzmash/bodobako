# 収録の実施記録

[各工程の計画と完了条件](design.md) に従う。テスト素材と本編の記録は別ディレクトリに置き、配信環境には入れない。

## Phase 0

- `git fetch origin main` を実行し cb4f27d から `codex/astra-island-studio` を作成。
- Node 24.20.0 で `npm run setup`、`npm run doctor`、`npm run test:game -- hellapagos` が成功。4ファイル55件。
- GPT-6.3-Astra と親を含む6枠を確認。VOICEVOX Nemo の公式 Linux x64 配布物を SHA-256 で照合し、localhost で9種類の話者を確認。
- 調査に基づいて、製品コードに接続口を追加せず既存 GameDefinition を利用する方式を選定。

## Phase 1

- Node の卓、暗号化保存、局面番号付きの席端末を追加。卓の操作は shared の検査と適用を経由し、全員の同じ局面への応答を受けてから確定する。手番終了と被弾の確認は当人、他の通常の操作と相談は生存席に送る。
- `npm run studio:test` 5件、tools の型検査と ESLint が成功。手番・鍵・二重送信の拒否、伏せ交換、伐採後の解毒、未開票時の保存と復元、開票後の検算を確認した。
- 固定局面は1回目の伐採が成功するため、割り込みテストは2回目の黒玉まで進めた。テスト用の配札や乱数は収録の起動オプションに含めていない。
