# 収録の実施記録

[各工程の計画と完了条件](design.md) に従う。テスト素材と本編の記録は別ディレクトリに置き、配信環境には入れない。

## Phase 0

- `git fetch origin main` を実行し cb4f27d から `codex/astra-island-studio` を作成。
- Node 24.20.0 で `npm run setup`、`npm run doctor`、`npm run test:game -- hellapagos` が成功。4ファイル55件。
- GPT-6.3-Astra と親を含む6枠を確認。VOICEVOX Nemo の公式 Linux x64 配布物を SHA-256 で照合し、localhost で9種類の話者を確認。
- 調査に基づいて、製品コードに接続口を追加せず既存 GameDefinition を利用する方式を選定。
