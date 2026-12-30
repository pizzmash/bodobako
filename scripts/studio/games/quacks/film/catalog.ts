import { q } from "../game.js";
import { moves } from "../replay.js";
import { ink, jade, sub, fire } from "./art.js";
import { gold, ease, type Ink } from "./ink.js";
import { inShop } from "./script.js";

// 映すのは本体の材料と価格・所持予算。席の入力ボタンは使わない。
export function catalog(d: Ink) {
  const { c, player: p } = d,
    b = d.state.board;
  const budget = q.result(p).coins;
  d.txt(c.title, 957, 74, 66, ink, 1238, "Display");
  d.icon("wallet", 803, 201, 108);
  d.txt("予算 " + budget, 1019, 202, 68, jade, 313);
  if (c.view === "order") {
    const order = moves(d.p.m).find((e) => e.id === p.id && e.seen === c.at)!.move;
    if (order?.type !== "buy") throw Error("購入品を確認してください");
    const items = order.items,
      cost = q.cost(b, items);
    items.forEach((chip, i) => {
      const x = 960 + (i - (items.length - 1) / 2) * 690;
      d.icon(chip, x - 146, 459, 238);
      d.txt(q.chipName(chip), x + 129, 393, 51, ink, 281);
      d.txt("値段 " + q.price(b.settings.books, chip), x + 129, 502, 58, jade, 284);
    });
    if (items.length === 2) d.txt("＋", 960, 459, 67, sub, 115);
    d.rule(347, 627, 1573, 627);
    const sum = items.map((k) => q.price(b.settings.books, k)).join(" ＋ ") + (items.length === 2 ? " ＝ " + cost : "");
    d.txt(c.fact ?? "合計 " + sum + "　　 残り " + (budget - cost), 960, 739, 70, ink, 1613);
    return;
  }
  const shelf = inShop(b, p);
  const colors = [...new Set(shelf.map((it) => q.color(it.chip)))];
  const cols = colors.length,
    pitch = 1730 / cols,
    mid = (i: number) => 960 + pitch * (i - (cols - 1) / 2);
  if (c.offer) {
    colors.forEach((color, i) => {
      const x = mid(i),
        item = shelf.find((it) => q.color(it.chip) === color)!;
      const focus = color === c.offer;
      if (focus) d.box(x - pitch * 0.455, 282, pitch * 0.91, 305, "#fff6cf", 45, "#eea627", 7);
      d.icon(item.chip, x, 388, focus ? 182 : 135);
      d.txt("値段 " + item.price, x, 524, focus ? 51 : 44, item.reason ? fire : focus ? jade : sub, pitch - 35);
    });
    d.row(c.fact!, 960, 737, 1648, 65, ink, 85);
    return;
  }
  // 上から1・2・4歩。売り切れも含め、その時点で実際に並んだ商品だけを載せる。
  colors.forEach((color, i) => {
    const x = mid(i);
    if (i) d.rule(x - pitch / 2, 293, x - pitch / 2, 717);
    d.txt(q.colorName(color), x, 312, 49, ink, pitch - 22);
    shelf
      .filter((it) => q.color(it.chip) === color)
      .forEach(({ chip, reason, price }) => {
        const j = [1, 2, 4].indexOf(q.value(chip)),
          y = 422 + j * 122;
        const h = Math.min(106, pitch * 0.37);
        const hot = !reason;
        d.live.push((k) => {
          const t = hot ? ease((k - d.c.lead) / 11) : 0;
          d.use(() => {
            if (t) {
              d.g.globalAlpha = t;
              d.box(x - pitch * 0.427, y - 56, pitch * 0.854, 112, "#ffecaa", 25);
            }
          });
          d.icon(chip, x - pitch * 0.162, y, h);
          d.txt(price, x + pitch * 0.174, y - 4, 68, hot ? jade : sub, pitch * 0.36, "Digits");
        });
      });
  });
  d.box(386, 758, 1148, 89, gold, 44);
  d.txt(c.fact ?? "黄色の背景が、1枚で予算に収まる材料", 960, 800, 49, ink, 1065);
}
