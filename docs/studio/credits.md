# 素材と公開前の確認

2026-12-25 時点に制作環境で確認した参照先。収録はローカルのみで、公開や収益化の手続きは行わない。

- 合成音声は [VOICEVOX Nemo](https://voicevox.hiroshiba.jp/nemo/)。[Nemo 利用規約](https://voicevox.hiroshiba.jp/nemo/term/) でクレジット付きの商用・非商用利用が許諾されている。音声から機械学習を行わない。音声ファイルを他者に渡すときは [ソフトウェアの利用条件](https://voicevox.hiroshiba.jp/term/) と音声の条件も伝える。エンジン本体は動画や再編集用素材に同梱しない。
- 字幕は [Zen Kaku Gothic New](https://github.com/google/fonts/blob/main/ofl/zenkakugothicnew/OFL.txt)、見出しは [Dela Gothic One](https://github.com/google/fonts/blob/main/ofl/delagothicone/OFL.txt)、欧文・数字は [Barlow Condensed](https://github.com/google/fonts/blob/main/ofl/barlowcondensed/OFL.txt)。いずれも SIL OFL 1.1。フォントをそのまま渡すときは各 OFL.txt を添付する。
- 島・天候・いかだ・行動・道具は [ボド箱用に生成した原画](../games/hellapagos/art.md)。初回の人物と会話の挿絵はこの企画用に imagegen で生成。２戦目の色駒は [輪郭・表情の描画](../../scripts/studio/core/film/piece.ts) から生成し、５人の声を色名で表記。音楽・効果音は OpenAI Sound でこの企画用に生成。既存楽曲や他社ゲームの原画を外部から取得しない。[OpenAI 利用規約の Output の扱い](https://openai.com/policies/terms-of-use/) と [サービス規約](https://openai.com/policies/service-terms/) を参照。生成物の独自性や第三者の権利まで保証するものではない。
- ニャーメンズは[ボド箱の役職とイベントの図版](../../packages/client/src/games/nyamens/WorkshopArt.tsx)を [SVG に書き出し](../../scripts/studio/games/nyamens/film/icons.mjs)て使う。色駒の[ニャー面・数字札と修理台の装飾](../../scripts/studio/games/nyamens/film/art.ts)はプログラムで描画。ヘルパゴスの色駒版と同じ[６つの声](../../scripts/studio/core/film/cast.ts)を使用。音楽・効果音はこの企画で生成した OpenAI Sound の音源を使う。
- タイムボムは[色駒のヘッドセット・導線・時計・ニッパー](../../scripts/studio/games/time-bomb/film/art.ts)をプログラムで描画。５人と解説の[声](../../scripts/studio/core/film/cast.ts)を固定し、音楽・効果音には企画用の OpenAI Sound 音源を使用。
- [YouTube の生成 AI コンテンツの開示](https://support.google.com/youtube/answer/14328491?hl=ja) に沿って投稿時に音楽などの生成 AI 利用を申告する。概要欄に「音声合成　VOICEVOX Nemo」と各役の声を記す。作品名・サービス名の扱いや掲載権限、最新の規約は投稿時にも確認する。
- [YouTube のサムネイル仕様](https://support.google.com/youtube/answer/72431?hl=ja) に合わせ、通常動画向けに16:9、3840×2160の JPEG を制作。ゲームごとに本編の素材を共用する。
