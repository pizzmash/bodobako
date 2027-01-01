# ロビーの画像生成とプロンプト

[共通画面](main-ui.md)の画像は、Codex の画像生成ツール `image_gen.imagegen` で生成した。初回と参加画面に各1枚、ゲーム紹介に4カットずつ3枚、合計5枚のPNGを使った。リポジトリには[配信用のWebP](../packages/client/public/lobby)を収録している。ヘッダーとファビコンの[サイコロ](../packages/client/public/mark.svg)は別途作成したSVG。

## 新しいゲームに画像を付ける

1. ゲームを象徴する物と背景色を決める。木でできたミニチュアを左上から柔らかく照らし、斜め上から撮影した構図にそろえる。小さな表示でも形が分かるように主役を大きく、特徴が出る部分を中央の縦横75%に収める。ゲーム名・人数・説明は画面側で表示する。
2. 下のプロンプトを参考に、背景まで描いた横長の画像を生成する。1ゲームだけなら、次のひな形の山括弧を置き換えて使える。4ゲームをまとめる場合は、[今回の生成手順](#今回の生成手順)のように4分割で作る。
3. 縦横比を保って切り出し、760 × 504 px のWebPを `packages/client/public/lobby/<id>.webp` に置く。ファイル名には [shared の登録ID](../packages/shared/src/games/index.ts) を使う。[GameArt](../packages/client/src/components/Lobby/GameArt.tsx) がこのパスを読み込むため、画像ごとのインポートは不要。
4. `npm run dev` でロビーの一覧と待機室を開く。PCとスマホで主役が見切れず、幅64pxの小さな表示でも判別できるかを見る。文字や数字を描いたコマは向きと内容も確認する。画像が表示されないときは、アイコンへの切り替えとパスの間違いを区別するため、ブラウザのネットワーク欄でWebPの応答を確認する。[表示の回帰テスト](testing.md#表示の回帰テスト)も実行する。

### 1枚用のひな形

```text
Create one edge-to-edge 3:2 landscape studio photograph of an original handmade wooden tabletop miniature. On a <background color> surface, show <main subject and action> with <one or two supporting details>. Use softly rounded painted wood with subtle grain, soft directional light from above left, gentle cast shadows, and a slightly overhead, off-axis view. Make the main silhouette large and clear even at thumbnail size. Keep the key details within the central 75% of the width and height. Extend the setting to all edges. No titles, captions, logos, borders, watermarks or people.
```

## 今回の生成手順

- **原画1** は白い背景でコマを空中に配置した。1536 × 1024 px の [pieces.webp](../packages/client/public/lobby/pieces.webp) と、半分の768 × 512 px の [pieces-small.webp](../packages/client/public/lobby/pieces-small.webp) に書き出した。[ロビー](../packages/client/src/components/Lobby.tsx)では `srcSet` で切り替える。
- **原画2** は原画1を参照画像として渡し、同じ材質と照明で4色のコマを並べた。生成された1774 × 887 px の画像を1120 × 560 px に縮小した [table.webp](../packages/client/public/lobby/table.webp) を、ルーム参加とゲストのマイページに使った。
- **原画3〜5** は下の「共通指示」に、該当する原画の4カット分の指示を続けて、原画ごとに1回ずつ生成した。各PNGは1536 × 1024 px。中央で縦横に分けた各768 × 512 px の領域から、境界の混入を避けるため上下左右を4pxずつ除いた。左上を原点にすると切り出し開始位置は順に `(4, 4)`、`(772, 4)`、`(4, 516)`、`(772, 516)`。再生成時は実際のサイズと境界を確認してから切り出す。

| 原画 | 左上 | 右上 | 左下 | 右下 |
| --- | --- | --- | --- | --- |
| 3 | [coyote](../packages/client/public/lobby/coyote.webp) | [aiuebattle](../packages/client/public/lobby/aiuebattle.webp) | [ciao-ciao](../packages/client/public/lobby/ciao-ciao.webp) | [citychase](../packages/client/public/lobby/citychase.webp) |
| 4 | [sonic-restaurant](../packages/client/public/lobby/sonic-restaurant.webp) | [blokus](../packages/client/public/lobby/blokus.webp) | [blokus-trigon](../packages/client/public/lobby/blokus-trigon.webp) | [nana](../packages/client/public/lobby/nana.webp) |
| 5 | [nyamens](../packages/client/public/lobby/nyamens.webp) | [hyper-robot](../packages/client/public/lobby/hyper-robot.webp) | [bluffit](../packages/client/public/lobby/bluffit.webp) | [hellapagos](../packages/client/public/lobby/hellapagos.webp) |

## 初回とルーム参加の背景透過版

白い背景の原画1・2を元に、添付の PNG をそれぞれ Codex の組み込みツール `image_gen.imagegen` の画像編集モードで処理した（`transparent_background: true`）。コマの間も透明にし、サイコロの白と半透明の影を残した。元の WebP は参照用に保持し、透過版をライトとダークで共用する。

| 用途 | 入力 | 表示用 WebP |
| --- | --- | --- |
| 初回 | 768 × 512 px | [pieces-alpha.webp](../packages/client/public/lobby/pieces-alpha.webp)（1536 × 1024 px）、[pieces-small-alpha.webp](../packages/client/public/lobby/pieces-small-alpha.webp)（768 × 512 px） |
| ルーム参加・ゲストのマイページ | 1120 × 560 px | [table-alpha.webp](../packages/client/public/lobby/table-alpha.webp)（1120 × 560 px） |

WebP への変換には sharp の `quality: 83`、`alphaQuality: 100`、`effort: 6`、`smartSubsample: true` を使った。影の階調を保つためアルファは可逆圧縮する。

### 初回の透過指示

```text
Use case: background-extraction. Image 1 is the edit target, a landscape 3:2 photo for a website. Remove only the white studio backdrop, including all white between pieces. Output genuine RGBA transparency. Keep exactly the same composition, scale, positions, overlaps, camera angle, lighting and photographic detail. Preserve the single vermilion wooden meeple, two fanned geometric blue and cream cards, green and maple cubes, gold pawn, two blue disks, and ivory die with 1 black pip on top, 5 front and 3 right. Preserve cream edges, white highlights and wood grain as fully opaque. Keep only subtle translucent black cast shadows on alpha, no white floor, no outline or halo. All objects fully inside the original frame. No additions, no text, no checkerboard.
```

### ルーム参加の透過指示

```text
Use case: background-extraction. Image 1 is the edit target, a wide 2:1 website photograph. Replace only the white background and white floor, including between the pieces, with genuine RGBA transparency. Keep the exact composition, scale and locations, photographic lighting, colors and wood grain. Keep precisely four wooden tokens in the same loose arc, from left to right yellow, red, green, blue, and one solid ivory die in front showing 1 black pip on top, 5 front, 3 right. Keep all highlights intact and opaque. Keep the soft contact shadows as faint translucent black on alpha, no white spill or halo. Keep the whole group inside the frame. No additions, no text, no checkerboard.
```

## 使用したプロンプト

### 原画1　初回

```text
Use case: product-mockup. Standalone photographic hero artwork for a premium, playful Japanese online board game service. An iconic, meticulously art-directed studio still life: real tactile tabletop pieces floating above a seamless pure white cyclorama in a playful mid-toss, frozen by a fast strobe. No text or graphic layout. Landscape 3:2, near-square dynamic central group.
The protagonist is a large, thick chunky vivid vermilion red wooden people-shaped board game token (classic simple 'meeple' silhouette, round head, arms pointing outward, two broad separated legs, no face, red paint with delicate wood grain, subtly rounded edges), tilted in midair at the middle, its front and its right thickness both visible. Slightly behind it high on the left a pair of fanned thick playing cards with a sophisticated saturated cobalt blue and ivory fine geometric diamond print on the backs and cream margins. At lower left, nearer the camera, a big glossy ivory six-sided die with precise black recessed round pips, seen in three quarter view, showing five dots on front, one on top, three on right. At upper right floats a single gorgeous golden yellow turned wooden pawn. Lower right one or two cobalt blue wooden round checkers spinning midair. Accents: one small mint green wood cube and one tiny natural maple cube. Space between pieces, a few convincing overlaps, clear silhouettes. Beautiful warm and cool color contrast, sculptural diagonal composition, hero objects huge but ENTIRELY INSIDE THE FRAME including shadows. All objects larger than life. High-end industrial design campaign photograph, ultra-clean yet physical, accurate thicknesses, subtle natural material grain, crisp focus, soft highlights and modelling, no obvious CGI. Large softbox high to the left, delicate pale grey very diffuse shadows directly below the group on the white floor to show it levitating. Pure WHITE #ffffff background extending to all edges, no horizon, no vignette. Group spans 85% of frame, tightly framed, comfortable white air on edges. No words, no numbers or letters, no logos or watermarks, no typography anywhere, no people, no props beyond those specified, no box, no background scenery.
```

### 原画2　参加

```text
Use case: product-mockup. Companion photograph for the same online tabletop game service. Image 1 is the reference for real materials, the exact shape of the red wooden meeple token, colors, die and lighting. Now photograph the pieces resting on the ground after the toss, as friends joining a table. Change to a horizontal studio still life on a pristine, full white seamless background. Wide horizontal panorama 2.5:1 aspect ratio, silhouette of group roughly twice as wide as tall. A row in a loose semicircle of FOUR of exactly the same thick people-shaped wooden meeple as the red one in the reference but each painted in a different color (from left to right bright golden yellow, vermilion RED, fresh mint green and royal cobalt BLUE). Show them standing upright in a group on a white surface, with only one large ivory die like the reference in the foreground between two of them, 5 black pips on the front face, one on top, three on right. Seen close slightly above, portrait group, some pieces in profile turned towards one another, subtle perspective, beautifully painted wood grain. Each piece about the same size as the others. Well balanced but lively and asymmetrical. Warm physicality, softly rounded edges and gentle studio reflections. True bright white #ffffff across all four edges, very soft grey cast shadows under the pieces grounding them on the white table. Show entire group including shadows in the middle of the frame, leave a small clear margin around outside. Do not include any cards, pawns, disks, cubes or any objects other than these four meeples and one die. No faces, no printed design. No text, no logo.
```

### 原画3〜5　共通指示

```text
Use case: product-mockup. Produce a 2x2 PHOTO CONTACT SHEET, in a 3:2 landscape image. Exactly 4 independent richly colored edge-to-edge horizontal photographs of original tactile miniature still lifes for an online tabletop game collection. Four equal rectangles, split exactly in half horizontally and vertically, NO white gutters, NO frames, NO dividing lines, NO captions or overlays. Each photograph will stand alone as an independent thumbnail, so make the central subject BIG and simple with clear silhouette, keep its most important parts in the central 75% width and central 75% height of each photo. Entirely fill the photo with that scene, backgrounds extend through all crops. A beautiful unified art direction: meticulous Japanese handmade painted wooden designer toys, three dimensional sculptural forms with softly rounded bevels, subtle grain in the painted surface, tactile cutouts of natural wood, whimsical modern graphic details. Real high-end studio tabletop product photography of detailed miniatures, very soft directional lighting from above left, angled cast shadows, gently shallow depth of field. Off-axis, slightly overhead compositions with different angles for each photo. Sophisticated joyful colors, confident minimal compositions, easy to read even when very small. No floating props, no plain white backgrounds, no people, no logos or watermarks, no cards with titles.
```

### 原画3　coyote / aiuebattle / ciao-ciao / citychase

```text
TOP LEFT: deep midnight navy blue scenery. A sculptural honey-colored carved wooden coyote howling upwards with a pointed nose and large tail stands on a little dark blue mesa. A big pale yellow full moon disk behind it slightly to the right and a few engraved golden stars. Darker layered blue silhouetted desert mountains.
TOP RIGHT: sunny butter-yellow studio surface, macro flat lay, diagonal arrangement of chunky ivory square wooden game tiles scattered casually. Three hero tiles prominently and cleanly display the single Japanese hiragana letters “あ” in red, “い” in blue, “う” in green, painted large and bold, one letter per tile. Accent with a couple little red and blue wooden discs. No other text.
BOTTOM LEFT: lush mint-green miniature jungle with layered paper-cut leaves and bright teal river far below. Bold arched hanging bridge made of planks of pale wood and rope across the frame, two BRIGHT RED and yellow little lacquered pawn game pieces, one walking on the bridge and one falling over the side.
BOTTOM RIGHT: miniature toy city, architectural modernism, grey-blue wooden office building blocks with little windows, seen from overhead at an angle, a small sculptural red wooden helicopter flying low above the buildings as the clear focus. Cool, graphic urban feel.
No typography except for the three specified letters. Ensure the perfect four-quadrant layout.
```

### 原画4　sonic-restaurant / blokus / blokus-trigon / nana

```text
TOP LEFT: bright chilli-red tabletop, a bamboo steamer of three cute sculptural white dumplings and a pair of yellow lacquered chopsticks picking one up, a little red carved wooden shrimp and scallion rings. A touch of blue and white Chinese plate, overhead dim sum still life, all miniatures made from wood.
TOP RIGHT: pale icy cyan wooden studio table. Very satisfying macro closeup of a few beautifully painted square-grid POLYOMINO wooden game pieces, each piece assembled from four or five squares in a single color, e.g. red L-shape, cobalt T shape, sunflower yellow zig-zag, green plus. Flat, lying on their sides, oblique near-overhead view. Each square has a softly bevelled edge and no markings. No single triangles.
BOTTOM LEFT: warm pale apricot sand colored studio surface with a different geometry game made of EQUILATERAL TRIANGLES, vivid cobalt, brilliant yellow, red and emerald green triangular wood tiles with small bevels laid down flat edge to edge to make up larger shapes tessellating to a hexagon, some pieces pulled away. Rich shadows. Absolutely no square tiles.
BOTTOM RIGHT: warm pale lavender backdrop with 3 beautifully thick rounded small ivory playing cards in a fan seen in macro. Each card face has one very large single number “7” in the middle and simple silkscreened decorative, matching stylised flowers and stars. Gorgeous red, blue, pink variety. A couple of small wood discs in the background on the table.
No typography except for the three specified 7s. Ensure the perfect four-quadrant layout.
```

### 原画5　nyamens / hyper-robot / bluffit / hellapagos

```text
TOP LEFT: warm pastel peach tabletop workshop. A charming handmade little white and ginger calico cat mechanic wooden figurine with indigo overalls holding a chunky wooden spanner, among a couple of cobalt and golden wood gear wheels and a miniature toolbox. Cat is central and fills much of the frame, original contemporary character with simple graphic painted dot eyes, cute and precise.
TOP RIGHT: an iconic small retro robot with a rounded RED square head with very simple black visor and two white dot eyes, a red wooden body and yellow antenna. Seen from above at an angle, on an ivory wooden maze with some low cobalt walls and a green shiny round goal disc in the foreground. One big subject easy to read, lots of contrast.
BOTTOM LEFT: an elegant playful bluff game miniature still-life, a mysterious little black eye mask with gold painted details, on top of a fan of crimson playing cards (backs showing, fine gold art deco print), with three golden wood coin chips in the foreground. Dramatic graphic composition on deep purple plum colored table, precise clean details. No faces, just the mask.
BOTTOM RIGHT: a tiny raft made from bundled logs with an ivory triangular sail and a little red flag, surrounded by vibrant turquoise blue stylized layers of wood ocean waves and a miniature yellow sand island with a green wooden palm tree behind. Bright tropical sunlight. Beautiful cutouts, joyful colors.
Absolutely no lettering, numbering or text of any kind. Ensure the perfect four-quadrant layout.
```

### タイムボム

[タイムボムの紹介画像](../packages/client/public/lobby/time-bomb.webp) は内蔵の `image_gen.imagegen` で単独生成し、中央を基準に760 × 504 pxのWebPに書き出した。

```text
Use case: product-mockup. One edge-to-edge 3:2 landscape studio photograph of original handmade wooden board game miniatures. On a rich saffron-yellow painted tabletop, a playful chunky midnight-blue ball-shaped toy bomb with a little gold cap has an inset ivory analog clock on its front with thick black tick marks and two bright red clock hands, no numbers. A single bright vermilion curved cord loops up from the cap. On the right, a pair of toy wire cutters with chunky teal wooden handles and silver-painted wood jaws is laid diagonally next to it, jaws pointing up left towards the loop, handles on the table. Two small wooden round game chips in red and cobalt blue at the bottom left. Premium Japanese designer toys with subtly rounded beveled edges and tactile wood grain. Artful, simple, vivid, cheerful, entirely whimsical. Soft directional light from above left, gently cast shadows, slightly overhead off-axis composition. Large central group with clear silhouette at thumbnail size. Keep the key details within the central 75 percent of width and height, all pieces fully in the frame. No letters, numerals, captions, logos, borders, sparks, people, hands, or other props.
```

### クアックサルバー

[クアックサルバーの紹介画像](../packages/client/public/lobby/quacks.webp) は内蔵の `image_gen.imagegen` で生成し、760 × 504 px の WebP に変換した。

```text
Use case: product-mockup. One edge-to-edge 3:2 landscape studio photograph of an original handmade wooden board game miniature. On a warm light lilac tabletop show a large charming round copper-red painted wood cauldron with two little handles, filled with glossy turquoise-green wooden potion with a sculpted spiral of bubbles. A carved wooden mixing spoon tilts out of the pot. Near it a tiny orange pumpkin, a red mushroom with white spots and two small faceted ruby-red wooden jewels. Tactile rounded bevels, subtle painted grain, high-end Japanese designer toys, artfully simple playful shapes. Soft directional lighting from above left, gentle contact shadows, slightly overhead off-axis composition. Hero silhouette large, centered and clear at thumbnail size. Keep all important details in the central 75 percent of the frame with no cropping of pieces. No lettering, numbers, cards, titles, logos, borders, watermarks, people or hands.
```

### ガイスター

[ガイスターの紹介画像](../packages/client/public/lobby/geister.webp) は、木製のおばけ3体の原画を内蔵の `image_gen.imagegen` で編集し、760 × 504 px の WebP に変換した。盤面と同じく、駒は色だけで区別する。

```text
青い駒の白い丸と赤い駒の白いひし形だけを消し、それぞれの木目と塗装を自然につなげる。3体の駒の形・色・黒い目、緑の盤、金色の門、光と影、横長の構図はそのまま。文字や記号を追加しない。
```
