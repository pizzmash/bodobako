import type { Replay } from "../replay.js";
import type { summarize } from "../stats.js";
import { cream, dark, ease, gold, ink, mint, W, H, type Paint } from "./paint.js";
import { actor, ja, palette, trustChange, type Shot } from "./script.js";

type Totals = ReturnType<typeof summarize>["totals"];
const actionColumns = [
  ["water", "水汲み"], ["fish", "釣り"], ["chop", "伐採"], ["search", "船あさり"], ["cardsUsed", "使用札"],
] as const;
const supplyColumns = [
  ["waterAdded", "水"], ["foodAdded", "食料"], ["woodAdded", "木材"], ["raftsBuilt", "いかだ完成"],
] as const;

// 資源は共有への追加分だけ。個人で確保した分は資料の別項目で集計する。
export function ledger(d: Paint, ids: string[], totals: Totals, c: Shot, t: number) {
  const actions = c.label === "行動回数";
  const cols = actions ? actionColumns : supplyColumns;
  d.rect(0, 0, W, H, "#031e33ea");
  d.text(c.title || (actions ? "１人ずつの行動回数" : "共有の物資をどれだけ増やした？"),
    96, 103, 70, cream, "left", "Display", 1740);
  const x0 = 530, length = 1260 / cols.length;
  for (const [k, [, label]] of cols.entries())
    d.text(label, x0 + length * (k + .5), 228, 44, gold, "center", "Heavy", length - 12);
  for (const [i, id] of ids.entries()) {
    const y = 318 + i * 94;
    const color = palette[actor(id)].color;
    d.rect(91, y - 43, 1736, 86, i % 2 === 0 ? "#b9deee20" : "#00192ccc", 12);
    d.portrait(id, 158, y, 80, color);
    d.text(ja(id), 237, y, 45, color, "left", "Heavy", 268);
    for (const [j, [key]] of cols.entries()) {
      const max = Math.max(...ids.map(other => totals[other][key]));
      const value = totals[id][key];
      const x = x0 + length * (j + .5);
      const w = length - 55;
      const ratio = max ? value / max : 0;
      d.rect(x - w / 2, y + 28, w, 6, "#c8f2ff25", 3);
      if (ratio) d.rect(x - w / 2, y + 28, w * ratio * ease((t - .1 * j) / .69), 6, color, 3);
      d.text(String(value), x, y - 7, 54, ratio === 1 ? gold : value ? cream : "#93a9b5", "center", "Digits");
    }
  }
}

export interface Trace {
  id: string;
  values: { turn: number; value: number }[];
}

// 未回答は0にしない。更新のあった時点から次の更新まで水平に保つ。
export function traces(replay: Replay, event: number, from: string): Trace[] {
  const series: Trace[] = replay.ids.filter(id => id !== from).map(id => ({ id, values: [] }));
  for (const e of replay.timeline.slice(0, event + 1)) {
    if (e.id !== from || !e.reply?.trust) continue;
    for (const entry of series) {
      const value = e.reply.trust[entry.id];
      if (value !== undefined && value !== entry.values.at(-1)?.value) entry.values.push({ turn: e.turn, value });
    }
  }
  return series;
}

export function trustHistory(d: Paint, replay: Replay, c: Shot, from: string, t: number) {
  const series = traces(replay, c.event, from);
  const { turn: end } = replay.timeline[c.event];
  const x0 = 510, x1 = 1430;
  const x = (turn: number) => x0 + (x1 - x0) * turn / Math.max(1, end);
  d.rect(0, 0, W, H, "#031c31ed");
  const color = palette[actor(from)].color;
  const mark = trustChange(replay, c);
  d.portrait(from, 170, 131, 145, color);
  d.text(c.title || ja(from) + " から見た信頼度", 285, 124, 71, color, "left", "Display", mark ? 775 : 1215);
  if (mark) {
    d.rect(1092, 59, 735, 125, "#fff2d61a", 19, gold, 3);
    d.text(mark.label, 1120, 124, 46, cream, "left", "Heavy", 390);
    d.text(mark.before + " → " + mark.after, 1798, 124, 59, gold, "right", "Heavy", 260);
    d.text("自己申告  0〜100", 105, 232, 34, cream, "left", "Heavy", 350);
  } else {
    d.text("自己申告  0〜100", 1810, 128, 40, cream, "right", "Heavy", 340);
  }
  d.text("初回  →  直近", 1635, 232, 36, gold);
  const days = new Map<number, number>();
  for (const e of replay.timeline.slice(0, c.event + 1)) {
    const day = replay.positions[e.position].state.board.day;
    if (!days.has(day)) days.set(day, e.turn);
  }
  let lastMark = 0;
  for (const [day, turn] of days) {
    if (x(turn) - lastMark < 77) continue;
    lastMark = x(turn);
    d.text(day + "日", lastMark, 232, 33, mint, "center", "Heavy", 71);
    d.rect(lastMark, 268, 2, 461, "#c1f2fe42");
  }
  const reveal = ease(t / 2.7);
  for (const [i, { id, values }] of series.entries()) {
    const y = 323 + i * 119;
    const yFor = (value: number) => y + 44 - .88 * value;
    const other = palette[actor(id)].color;
    const selected = mark?.target === id;
    d.rect(91, y - 53, 1736, 106, selected ? "#ffd88625" : "#b9deee13", 11, selected ? gold : undefined, 3);
    d.portrait(id, 163, y, 91, other);
    d.text(ja(id), 240, y, 41, other, "left", "Heavy", 234);
    if (!values.length) {
      d.text("記録なし", 980, y, 42, cream);
      continue;
    }
    const first = values[0], last = values.at(-1)!;
    d.group(() => {
      const g = d.g;
      g.beginPath(); g.rect(x0 - 11, y - 61, (x1 - x0 + 22) * reveal, 122); g.clip();
      g.beginPath();
      g.moveTo(x(first.turn), yFor(first.value));
      for (const [j, v] of values.entries()) {
        if (j) g.lineTo(x(v.turn), yFor(values[j-1].value));
        g.lineTo(x(v.turn), yFor(v.value));
      }
      g.lineTo(x1, yFor(last.value));
      g.strokeStyle = other; g.lineWidth = 6; g.stroke();
      for (const v of values) d.circle(x(v.turn), yFor(v.value), 6, cream, ink, 2);
      if (selected) d.circle(x(mark.turn), yFor(mark.after), 10, gold, ink, 3);
      d.circle(x1, yFor(last.value), 8, other, dark, 2);
    });
    d.text(first.value, 1548, y, 53, cream, "center", "Digits");
    d.text("→", 1635, y, 42, mint);
    const current = values.filter(v => v.turn <= end * reveal).at(-1);
    d.text(current?.value ?? "—", 1721, y, 57, gold, "center", "Digits");
  }
}

// 左の人物が、各投票で誰の名前を書いたか。開票は水晶玉の有無により複数のイベントに分かれる。
export function polls(d: Paint, ids: string[], votes: ReturnType<typeof summarize>["ballots"], c: Shot, t: number) {
  const rounds = [...new Set(votes.map(vote => vote.round))];
  const start = c.page ?? 0;
  const cols = rounds.slice(start * 5, start * 5 + 5);
  if (!cols.length) throw Error("開票の記録がありません");
  d.rect(0, 0, W, H, "#031e33ee");
  d.text(c.title ?? "誰が、誰に投票した？", 95, 98, 73, cream, "left", "Display", 1228);
  d.text("― は投票なし", 1817, 105, 41, mint, "right", "Heavy");
  const x = (i: number) => 520 + (i + .5) * 1300 / cols.length;
  const cell = 1300 / cols.length;
  const y = (i: number) => 337 + i * 93;
  for (const [i, id] of ids.entries()) {
    const color = palette[actor(id)].color;
    d.rect(95, y(i) - 42, 1722, 84, c.items?.includes(id) ? "#8e793388" : i % 2 ? "#b9deee22" : "#021628aa", 11);
    d.portrait(id, 157, y(i), 74, color);
    d.text(ja(id), 231, y(i), 43, color, "left", "Heavy", 244);
    d.text("→", 480, y(i), 38, mint);
  }
  d.text("投票した人", 112, 243, 42, gold, "left");
  for (const [j, round] of cols.entries()) {
    const group = votes.filter(row => row.round === round);
    const { day, resource } = group[0];
    const what = resource === "water" ? "水" : resource === "food" ? "食料" : "いかだ";
    d.text("第" + round + "回", x(j), 197, 43, gold);
    d.text(day + "日目・" + what, x(j), 253, 37, cream, "center", "Heavy", cell - 14);
    for (const [i, id] of ids.entries()) {
      const row = group.find(vote => vote.from === id);
      const name = row ? ja(row.to) + (row.votes === 2 ? " ×2" : "") : "―";
      d.group(() => {
        d.g.globalAlpha *= c.items ? 1 : ease((t - j * .18) / .45);
        d.text(name, x(j), y(i), 42, row ? palette[actor(row.to)].color : "#7895a6", "center", "Heavy", cell - 17);
      });
    }
  }
}
