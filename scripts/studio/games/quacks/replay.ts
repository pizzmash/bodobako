import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { game, q, type State } from "./game.js";
import { verify, type Match, type RecordFile, type Reply } from "./match.js";

export function readMatch(name: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error("収録名を確認してください");
  return completeMatch(JSON.parse(readFileSync(`.studio/${name}/record.json`, "utf8")));
}
export function completeMatch(record: RecordFile) {
  const m = verify(record);
  if (m.stage !== "done" || m.state.board.history.length !== 9) throw Error("全9回と感想戦の完了が必要です");
  return m;
}
export const moves = (m: Match) => m.record.entries.filter((r) => r.stage === "play");
export const entriesAt = (s: State, before: State) => s.board.events.slice(before.board.events.length);

function chipAt(text: string) {
  const c = text.replaceAll("オレンジ", "橙");
  const chip = q.chips.find((k) => c.endsWith(k));
  if (!chip) throw Error("材料名の照合に失敗しました");
  return chip;
}

export function bagText(bag: q.Chip[]) {
  return q.chips
    .flatMap((c) => {
      const n = bag.filter((t) => t === c).length;
      return n ? [c + (n === 1 ? "" : "×" + n)] : [];
    })
    .join(" ");
}

function sameBag(a: q.Chip[], b: q.Chip[]) {
  return isDeepStrictEqual([...a].sort(), [...b].sort());
}

// セット1・基本面では持ち越す赤や試験管報酬はない。公開された増減と購入から
// 各回の回収後の袋を復元。次回の幸運カードの変化を当回に含めない。
export function summarize(m: Match) {
  const b = m.state.board;
  const bags = m.table.ids.map(() => [...q.startBag]);
  const positions = m.positions;
  return b.history.map((rec) => {
    const { round, card, seats } = rec;
    const closing = positions.findIndex((s) => s.board.history.length >= round);
    const start = positions.findIndex((s) => s.board.round === round);
    const brew = positions.findIndex((s) => s.board.round === round && ["brew", "signal"].includes(s.board.phase));
    const events = b.events.filter(([r]) => r === round);
    const players = seats.map((p, i) => {
      const bag = bags[i];
      const steps = events.filter((e) => e[2] === i);
      function remove(chip: q.Chip) {
        const j = bag.indexOf(chip);
        if (j < 0) throw Error("存在しない材料を返納");
        bag.splice(j, 1);
      }
      for (const [, , , text] of steps) {
        if (text.endsWith("白1を追加")) bag.push("白1");
        if (text.endsWith("白1を除外")) remove("白1");
        if (text.includes("を返納し昇格")) remove(chipAt(text.split("を返納")[0]));
        if (text.endsWith("を獲得")) bag.push(chipAt(text.slice(0, -3)));
      }
      bag.push(...p.order);
      // 回をまたぐ瞬間の袋と照合。次回の自動配布・一時抽出だけを考慮する。
      const at = positions[closing];
      const h = at.hidden[i];
      const chips = [...h.bag, ...h.candidates];
      if (round === 9) chips.push(...p.pot.map((t) => t.chip));
      const expected = [...bag];
      for (const [r, , seat, text] of at.board.events) {
        if (r !== round + 1 || i !== seat) continue;
        if (text.endsWith("白1を追加")) expected.push("白1");
        if (text.endsWith("を獲得")) expected.push(chipAt(text.slice(0, -3)));
      }
      if (!sameBag(chips, expected)) throw Error(`${round}回${q.seatLetter(i)}の回収が一致しません`);
      const total = steps.reduce((sum, [, , , text]) => sum + Number(text.match(/勝利点＋(\d+)$/)?.[1] ?? 0), 0);
      if (p.score - p.startScore !== total) throw Error("勝利点の履歴と合計が不一致");
      const rank =
        round === 9
          ? q.rankings(seats).find((r) => r.seat.index === i)!.rank
          : 1 + seats.filter((s) => s.score > p.score).length;
      return {
        id: p.id,
        rank,
        gain: total,
        bag: [...bag],
        order: p.order,
        score: p.score,
        tail: q.end(p),
        d: p.d,
        e: p.e,
        f: p.f,
        bonus: total - p.d - p.e - p.f,
        stopped: p.stopped,
        drop: p.drop,
        tails: p.tails,
        rubies: p.rubies,
        rights: p.rights,
      };
    });
    return { round, card, start, brew, closing, players };
  });
}
export type Stats = ReturnType<typeof summarize>;

export function visible(m: Match, id: string) {
  const data: { position: number; round: number; phase: string; events: string[]; mine?: string }[] = [];
  const editor = id === "*";
  for (const e of moves(m)) {
    const before = m.positions[e.position - 1],
      after = m.positions[e.position];
    const events = entriesAt(after, before).map(
      ([r, phase, i, msg]) => `第${r}回 ${q.phases[phase]} ${q.seatLetter(i)}　${msg}`,
    );
    const own = editor || id === e.id;
    if (!own && !events.length) continue;
    data.push({
      position: e.position,
      round: before.board.round || 1,
      phase: q.phases[before.board.phase],
      events,
      ...(own ? { mine: `${m.record.cast[e.id].name}・${e.action}　${e.say}` } : {}),
    });
  }
  return data;
}
const escapeHTML = (t: string) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const reflection = (p: Reply, name: string) => `<p><b>${escapeHTML(name)}</b>　${escapeHTML(p.say)}</p>`;

export function writeReplay(m: Match, folder: string) {
  const stats = summarize(m);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const save = (path: string, text: string) => writeFileSync(folder + "/" + path, text, { mode: 0o600 });
  const { cast, entries } = m.record;
  const sheets = ["*", "", ...m.table.ids];
  const name = (id: string) => (id === "*" ? "編集者" : id ? cast[id].name : "公開記録");
  for (const id of sheets) {
    const data = visible(m, id);
    const rounds = stats.map(({ round, players, card }) => {
      const rows = players
        .map(
          (s, i) =>
            `<tr><td>${q.seatLetter(i)}　${escapeHTML(cast[s.id].name)}</td><td>${s.rank}位</td><td>${s.score}点 (+${s.gain})</td><td>${s.stopped} #${s.tail}</td><td>${round === 9 ? `D${s.d} E${s.e} F${s.f}` : s.order.join(" ") || "なし"}</td></tr>`,
        )
        .join("");
      const events = data
        .filter((row) => row.round === round)
        .map(
          (row) =>
            `<li id="m${row.position}"><b>手${row.position}　${row.phase}</b>${row.mine ? `<aside>${escapeHTML(row.mine)}</aside>` : ""}${row.events.map((t) => `<div>${escapeHTML(t)}</div>`).join("")}</li>`,
        )
        .join("");
      return `<section id="r${round}"><h2>第${round}回　${q.fortuneNames[card]}</h2><details><summary>進行を見る</summary><ol>${events}</ol></details><div class="scores"><table>${rows}</table></div></section>`;
    });
    const review = entries
      .filter((e) => (id === "*" || id === e.id) && (e.stage === "interview" || e.stage === "salon"))
      .map((e) => reflection(e, (e.stage === "interview" ? "個別取材　" : "感想戦　") + cast[e.id].name))
      .join("");
    save(
      (id === "*" ? "editor" : id || "spectator") + ".html",
      `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>クアックサルバー　${escapeHTML(name(id))}</title>
<style>body{max-width:960px;margin:auto;padding:20px;background:#fff3d7;color:#37251d;font:16px/1.75 sans-serif}li{padding:8px;border-bottom:1px solid #b99669}aside{color:#075e51}h2{color:#753415}summary{cursor:pointer}a{color:#055b50}td{padding:2px 12px;white-space:nowrap}table{border-left:5px solid #bf8721;background:#fff9eb}.scores{overflow:auto}</style><h1>クアックサルバー　${escapeHTML(name(id))}</h1>
<p>第1〜8回の順位は同点を同順位として表示。第9回の同点は末尾の位置で比較します。${id ? "緑色は本人が選択時に残したコメントです。" : ""}</p>
<nav>${stats.map((s) => `<a href="#r${s.round}">第${s.round}回</a>`).join("　")}</nav>${rounds.join("")}${review}</html>`,
    );
  }
  save("stats.json", JSON.stringify(stats, null, 2));
  save(
    "decisions.json",
    JSON.stringify(
      moves(m).map((e) => ({
        move: e.position,
        seen: e.seen,
        id: e.id,
        action: e.action,
        say: e.say,
        events: entriesAt(m.positions[e.position], m.positions[e.position - 1]),
      })),
    ),
  );
  return {
    game: m.record.game,
    rounds: stats.length,
    moves: m.positions.length - 1,
    result: game.getResult!(m.state),
    folder,
  };
}
