import { brewPrompt, drawOptions } from "./brew.js";
import { purchaseBlock, redPlan, result } from "./public.js";
import { bookColors, chipName, isChip, phases, type Settings } from "./table.js";
import { taskPrompt } from "./tasks.js";
import type { Move, Prompt, Seat, State, Ticket, View } from "./types.js";

function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}
function integer(x: unknown): x is number {
  return Number.isSafeInteger(x) && (x as number) >= 0;
}
function settings(x: unknown): x is Settings {
  if (
    !object(x) ||
    Object.keys(x).length !== 4 ||
    !integer(x.first) ||
    typeof x.tubes !== "boolean" ||
    typeof x.simultaneous !== "boolean"
  )
    return false;
  const books = x.books;
  return (
    object(books) &&
    Object.keys(books).length === 5 &&
    bookColors.every((c) => integer(books[c]) && books[c] >= 1 && books[c] <= 4)
  );
}

function isMove(raw: unknown): raw is Move {
  if (
    !object(raw) ||
    typeof raw.matchId !== "string" ||
    !raw.matchId ||
    !integer(raw.round) ||
    typeof raw.phase !== "string" ||
    !Object.hasOwn(phases, raw.phase) ||
    !integer(raw.signal) ||
    !integer(raw.decision)
  )
    return false;
  const size = Object.keys(raw).length;
  switch (raw.type) {
    case "start":
      if (size !== 7 || !settings(raw.settings)) return false;
      break;
    case "choose":
      if (size !== 7 || typeof raw.choice !== "string" || !raw.choice || raw.choice.length > 20) return false;
      break;
    case "reds":
      if (
        size !== 8 ||
        typeof raw.double !== "boolean" ||
        !Array.isArray(raw.indices) ||
        raw.indices.length > 30 ||
        !raw.indices.every(integer)
      )
        return false;
      break;
    case "buy":
      if (size !== 7 || !Array.isArray(raw.items) || raw.items.length > 2 || !raw.items.every(isChip)) return false;
      break;
    default:
      return false;
  }
  return true;
}

export function parseMove(raw: unknown): Move | null {
  return isMove(raw) ? raw : null;
}

function ticket(s: State, p: Seat): Ticket {
  const { matchId, round, phase, signal } = s.board;
  return { matchId, round, phase, signal, decision: s.hidden[p.index].decision };
}

function prompt(s: State, p: Seat): Prompt | null {
  if (!p.active) return null;
  switch (s.board.phase) {
    case "setup":
      return { kind: "setup", title: "設定", note: "", options: [] };
    case "compare":
      return {
        kind: "compare",
        title: "少なさの妙",
        note: "全員の確認後に合計だけを公開します。最少の全員は青2、ほかの席はルビー1個を得ます。",
        options: [{ key: "ready", label: "合計を公開する" }],
      };
    case "brew":
    case "resolve":
      return brewPrompt(s, p);
    case "signal":
      return { kind: "signal", title: `合図 ${s.board.signal}`, note: "全員が選ぶと公開", options: drawOptions(s, p) };
    case "reds":
      return { kind: "reds", title: "保留した赤", note: "使う順番に選びます。使わない赤は脇に残ります。", options: [] };
    case "rights": {
      const { vp, coins } = result(p);
      return {
        kind: "rights",
        title: "バーストの選択",
        note:
          "全員が確定するまで非公開です。" +
          (s.board.round === 9 ? "どちらを選んでもルビー2個ごとに1点を得ます。" : "どちらを選んでもルビーは使えます。"),
        options: [
          { key: "D", label: `勝利点 ${vp}` },
          { key: "E", label: s.board.round === 9 ? `換算 ${Math.floor(coins / 5)}点` : `購入 ${coins}` },
        ],
      };
    }
    default:
      return taskPrompt(s, s.queue[0]);
  }
}

export function moveError(s: State, m: Move, playerId: string): string | null {
  const p = s.seats.find((seat) => seat.id === playerId);
  const invalid = "その操作はできません";
  if (!p) return invalid;
  if (s.board.phase === "finished") return "対戦は終了しました";
  const t = ticket(s, p);
  if (m.matchId !== t.matchId || m.round !== t.round || m.phase !== t.phase || m.signal !== t.signal)
    return "局面が変わりました";
  if (m.decision !== t.decision) return m.decision === t.decision - 1 ? "すでに確定しました" : "局面が変わりました";
  const current = prompt(s, p);
  if (!current) return invalid;
  switch (m.type) {
    case "start":
      return current.kind === "setup" && m.settings.first < s.seats.length ? null : invalid;
    case "choose":
      return current.options.some((o) => o.key === m.choice) ? null : invalid;
    case "reds":
      return current.kind === "reds" && redPlan(p, m) ? null : invalid;
    case "buy":
      if (current.kind !== "buy") return invalid;
      for (const [i, chip] of m.items.entries()) {
        const reason = purchaseBlock(s.board, p, m.items.slice(0, i), chip);
        if (reason) return `注文を確認してください（${chipName(chip)}・${reason}）`;
      }
      return null;
  }
}

export function getPlayerView(s: State, playerId: string): View {
  const p = s.seats.find((seat) => seat.id === playerId);
  const h = p && s.hidden[p.index];
  // 公開データには袋・山・再開用の控え・他人の入力や一時抽出を一切含めない。
  return {
    board: s.board,
    seats: s.seats,
    ticket: p?.active ? ticket(s, p) : null,
    prompt: p ? prompt(s, p) : null,
    candidates: p?.active && h ? h.candidates : [],
    submitted: h?.submitted ?? null,
  };
}
