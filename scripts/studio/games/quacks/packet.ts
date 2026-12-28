import { book, fortunes } from "../../../../packages/client/src/games/quacks/catalog.js";
import { choices, q } from "./game.js";
import type { Match } from "./match.js";

const brief = [
  "目的は9回の合計勝利点で1位。同点は第9回末尾の大きさ、同じなら共同勝利。席順ABCD、次が左隣。開始席は毎回交代。",
  "全員、白1×4・白2×2・白3×1・橙1×1・緑1×1の9枚で開始。袋から等確率。橙=オレンジ。第2回に黄、第3回に紫を解禁。第6回に全員白1を1枚追加。",
  "幸運カード後、2回目以降は先頭との間のしっぽ分だけ雫より先から出発。最初は1枚必須。チップの値だけ進む。止めたら末尾の次のマスで判定。",
  "白合計が上限と同じでも安全。超えたらその白を置いて直ちにバースト。満杯の薬ビンなら、超える前に今置いた白だけ袋に戻し、末尾も戻す。空は次回も空。",
  "A 安全に止まり判定が最も先の全員にダイス。B 黒、緑、紫の順で効果。紫は枚数以内の1段階。C 判定マスに印があればルビー。",
  "D 小札の点を加算。E 評価を予算に異なる色を最大2枚購入、余りは消滅。鍋と購入品は袋へ。F ルビー2個ごとに雫を永久に1歩進めるか薬ビン補充。持ち越し可。",
  "バーストはAなし、DかEの一方のみ、B・C・Fは残る。第9回は最初からストップ可、各合図で引く/止めるを一斉公開。Eは評価5ごとに1点、Fはルビー2個ごとに1点。別々に切り捨て。",
  "実際のUIと同じく袋の内訳は非表示。公開された増減と鍋から判断。#は位置で、点や予算とは別。席の戦略を生かし、目の前の状況から自分の勝利を目指す。",
];
const label = (p: q.Seat) => q.seatLetter(p.index);
const chipList = (p: q.Seat) => p.pot.map((t) => t.chip + "@" + t.pos).join(" ");
const result = (p: q.Seat) => {
  const t = q.result(p);
  return `#${t.pos} 点${t.vp} 評価${t.coins}${t.ruby ? " 印" : ""}`;
};
const overview = (p: q.Seat) =>
  `${label(p)} ${p.score}点 雫${p.drop} 宝${p.rubies} 末${q.end(p)} 白${p.white} 黒${q.count(p, "黒")} ${p.stopped ?? (p.committed ? "確定待ち" : "")}`;

export function packet(m: Match, id: string) {
  const { turn, view: v } = m.offer(id);
  const { board: b, seats, prompt: p } = v;
  const me = seats.find((s) => s.id === id)!;
  const { cast, entries } = m.record;
  const intro = { turn, stage: m.stage, 自分: label(me) + "席 " + cast[id].name };
  if (m.stage === "ready")
    return {
      ...intro,
      方針: cast[id].profile,
      卓: seats.map((s) => label(s) + " " + cast[s.id].name),
      規則: brief,
      材料: q.market.map((c) => c + " " + book(c, b.settings.books, seats.length).text),
      手順: "今は {turn,say} で勝利条件を一言。以後 play の回答は {turn,action,say}。全て1行のJSON。actionは提示された先頭のキー1個（数字も文字列）、購入のみ buy 形式。say はその選択の狙いを視聴者に話す自然な日本語の短い一言。未確定の結果を断言しない。対戦中は他席に送られません。",
    };
  if (m.stage === "interview" || m.stage === "salon") {
    const outcome = q
      .rankings(seats)
      .map(({ seat: s, rank }) => `${rank}位 ${label(s)} ${cast[s.id].name} ${s.score}点 末尾${q.end(s)}`);
    if (m.stage === "interview")
      return {
        ...intro,
        結果: outcome,
        方針: cast[id].profile,
        自分の記録: b.history.map((r) => {
          const s = r.seats[me.index];
          return `第${r.round}回 ${s.score}点 ${s.stopped} #${q.end(s)} ${s.order.join(" ")}`;
        }),
        取材: "他の人のコメントを見る前に、印象に残った判断と自分の戦略が結果にどう響いたか、次に変えることを260字以内で。回答は {turn,say}。",
      };
    return {
      ...intro,
      結果: outcome,
      全員の取材: seats.map((s) => ({
        席: label(s),
        方針: cast[s.id].profile,
        声: entries.find((e) => e.stage === "interview" && e.id === s.id)!.say,
      })),
      感想戦:
        "全員の取材を読んだ感想、他の人の作戦から学んだことを260字以内で。{turn,say} で回答して完了を待ってください。",
    };
  }

  if (!p) throw Error("入力待ちの席が違います");
  const last = [...entries].reverse().find((e) => e.id === id && e.stage === "play");
  const old = last ? m.positions[last.seen].board : null;
  const events = b.events.slice(old?.events.length ?? 0);
  const fresh = old?.round !== b.round;
  const mine = events.filter(([r, , i]) => i === me.index && r === b.round).map((e) => e[3]);
  const t = q.end(me);
  const draw = p.kind === "draw" || p.kind === "signal";
  const formula = (pos: number) => {
    const c = q.track[pos];
    return `#${pos}=${c.vp}点/評${c.coins}${c.ruby ? "宝" : ""}`;
  };
  const recap = b.history.at(-1);
  return {
    ...intro,
    第: b.round,
    段階: q.phases[b.phase],
    合図: b.signal || undefined,
    札: b.card ? q.fortuneNames[b.card] + (fresh ? " " + fortunes[b.card].text : "") : undefined,
    ...(fresh && b.card
      ? {
          方針: cast[id].profile,
          開始: label(seats[b.first]),
          前回: recap?.seats.map((s) => `${label(s)} ${s.score}点 ${s.stopped} 購${s.order.join("・") || "なし"}`),
          変化: events.filter(([r, , i]) => i === me.index && r !== b.round).map((e) => e[3]),
        }
      : {}),
    全員: seats.map(overview),
    鍋: `起点${me.origin} ${chipList(me)}`,
    手元: me.held || undefined,
    状況: `白${me.white}/${me.limit} 袋${me.bagSize} 薬ビン${me.bottle ? "満杯" : "空"} 判定${result(me)}`,
    次: draw ? q.track.slice(t + 2, t + 6).map((c) => formula(c.pos)) : undefined,
    自分への処理: mine.length ? mine : undefined,
    自分の候補: v.candidates.length ? v.candidates : undefined,
    操作: [p.kind, p.title, p.note].filter(Boolean).join(" "),
    選択: choices(v, me),
    回答: "turn,action,say（狙いを短く）",
  };
}
