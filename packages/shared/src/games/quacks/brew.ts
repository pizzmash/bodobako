import { end, ordered, placements, count } from "./public.js";
import { gems, log, pass, points, returnSample, sample, take, use } from "./resources.js";
import { chipName, color, track, value } from "./table.js";
import type { Option, Placement, Prompt, Random, Seat, State, Stop } from "./types.js";

export function stop(s: State, p: Seat, reason: Stop) {
  const h = s.hidden[p.index];
  h.step = null;
  h.canReturn = false;
  if (p.retry === "available") release(s, p);
  p.stopped = reason;
  log(s, p, `${reason}　末尾 #${end(p)}・白 ${p.white}/${p.limit}${p.protected ? "（保護あり）" : ""}`);
}

export function ready(s: State, p: Seat) {
  const h = s.hidden[p.index];
  if (end(p) === 52) stop(s, p, "満杯");
  else if (!h.bag.length) stop(s, p, "袋切れ");
  else h.step = s.board.phase === "brew" ? "draw" : null;
}

function release(s: State, p: Seat) {
  p.retry = "passed";
  p.provisionalPoints = p.provisionalRubies = 0;
  s.hidden[p.index].checkpoint = null;
}

function afterLanding(s: State, p: Seat) {
  const h = s.hidden[p.index];
  const { 青, 黄 } = s.board.settings.books;
  const { chip, pos } = p.pot.at(-1)!;
  if (p.white > p.limit) {
    p.protected = h.wasShielded;
    stop(s, p, "バースト");
    return;
  }
  if (color(chip) === "黄") {
    if (黄 === 1 && p.pot.at(-2)?.chip.startsWith("白")) {
      h.step = "yellow";
      return;
    }
    if (黄 === 2) p.double = true;
    if (黄 === 3 && yellowLimit(p) > p.limit) {
      h.step = "limit";
      return;
    }
  }
  if (color(chip) === "青") {
    if (
      (青 === 1 && pos < 52 && h.bag.length) ||
      (青 === 2 && p.shield < value(chip)) ||
      (青 >= 3 && track[pos].ruby)
    ) {
      h.step = "blue";
      return;
    }
  }
  if (color(chip) === "白" && (p.bottle || h.freeReturn)) {
    h.canReturn = true;
    if (h.freeReturn || s.board.phase !== "brew" || pos === 52 || !h.bag.length) {
      h.step = "white";
      return;
    }
  }
  ready(s, p);
}

function yellowLimit(p: Seat) {
  return count(p, "黄") >= 3 ? 9 : 8;
}

export function land(s: State, p: Seat, placement: Placement, extra = false) {
  const { chip, pos, bonus } = placement;
  p.held = null;
  p.pot.push(placement);
  p.double = false;
  p.landed++;
  if (color(chip) === "白") p.white += value(chip);
  log(s, p, `${chipName(chip)} → #${pos}${bonus ? "（" + bonus + "）" : ""}${extra ? "・追加分は安全" : ""}`);
  if (extra) {
    p.extraSafe = p.white > p.limit;
    return;
  }
  if (p.retry === "available" && (p.landed === 5 || p.white > p.limit)) {
    s.hidden[p.index].step = "retry";
    return;
  }
  afterLanding(s, p);
}

function receive(s: State, p: Seat) {
  const chip = p.held!;
  if (color(chip) === "赤" && s.board.settings.books.赤 === 2) {
    p.red.push(chip);
    p.held = null;
    log(s, p, `${chip}を保留`);
    ready(s, p);
    return;
  }
  const positions = placements(s.board, p, chip);
  if (positions.length > 1) s.hidden[p.index].step = "place";
  else land(s, p, positions[0]);
}

export function draw(s: State, p: Seat, random: Random) {
  const h = s.hidden[p.index];
  h.canReturn = false;
  h.wasShielded = p.shield > 0;
  p.shield = Math.max(0, p.shield - 1);
  p.draws++;
  p.held = take(h.bag, random);
  receive(s, p);
}

function receiveBlueRuby(s: State, p: Seat) {
  const provisional = p.retry === "available";
  const received = gems(s, p, 1, provisional ? "青の本3（仮）" : "青の本3");
  if (provisional) p.provisionalRubies += received;
}

// 同じ合図の青3は操作順で在庫を取り合わない。先の席が完了するまでは受領だけ保留。
export function settleBlue(s: State) {
  for (const p of ordered(s.seats, s.board.first)) {
    const h = s.hidden[p.index];
    if (h.step) break;
    if (h.owesBlueRuby) {
      receiveBlueRuby(s, p);
      h.owesBlueRuby = false;
    }
  }
}

function resolveBlue(s: State, p: Seat, random: Random) {
  const h = s.hidden[p.index];
  const n = value(p.pot.at(-1)!.chip);
  switch (s.board.settings.books.青) {
    case 1:
      sample(s, p, n, random);
      h.step = "pickBlue";
      return;
    case 2:
      p.shield = n;
      log(s, p, `青の本2　次の${n}枚を保護`);
      break;
    case 3:
      if (s.board.phase === "resolve") h.owesBlueRuby = true;
      else receiveBlueRuby(s, p);
      break;
    case 4:
      if (p.retry === "available") p.provisionalPoints += n;
      points(s, p, n, p.retry === "available" ? "青の本4（仮）" : "青の本4");
  }
  ready(s, p);
}

function returnWhite(s: State, p: Seat, how: "bottle" | "free" | "yellow") {
  const [placed] = p.pot.splice(how === "yellow" ? -2 : -1, 1);
  if (how === "bottle") p.bottle = false;
  p.white -= value(placed.chip);
  s.hidden[p.index].bag.push(placed.chip);
  const name = { bottle: "薬ビン", free: "無料", yellow: "黄の本1" }[how];
  log(s, p, `${name}で #${placed.pos} の${placed.chip}を袋へ戻す（白合計${p.white}）`);
}

export function brewAction(s: State, p: Seat, key: string, random: Random) {
  const h = s.hidden[p.index];
  switch (h.step) {
    case "draw":
      if (key === "draw") {
        draw(s, p, random);
        return;
      }
      if (key === "stop") {
        stop(s, p, "ストップ");
        return;
      }
      break;
    case "place":
      land(s, p, placements(s.board, p, p.held!).find((t) => t.pos === Number(key))!);
      return;
    case "retry": {
      if (key === "keep") {
        release(s, p);
        log(s, p, "二度目の機会　このまま続行");
        afterLanding(s, p);
        return;
      }
      const before = h.checkpoint!;
      s.board.rubies += p.provisionalRubies;
      log(s, p, `調合をやり直し（仮の${p.provisionalPoints}点・ルビー${p.provisionalRubies}個を取消）`);
      Object.assign(p, before.seat);
      h.bag = before.bag;
      p.retry = "used";
      h.checkpoint = null;
      h.canReturn = h.wasShielded = false;
      break;
    }
    case "yellow":
      if (key === "use") returnWhite(s, p, "yellow");
      else log(s, p, "黄の本1　直前の白を残す");
      break;
    case "limit":
      if (key === "use") {
        p.limit = yellowLimit(p);
        log(s, p, `黄の本3　白の上限を${p.limit}に変更`);
      } else log(s, p, "黄の本3　上限を変更しない");
      break;
    case "blue":
      if (key === "use") {
        resolveBlue(s, p, random);
        return;
      }
      log(s, p, `青の本${s.board.settings.books.青}を見送り`);
      break;
    case "pickBlue": {
      const chip = returnSample(s, p, Number(key));
      if (chip) {
        p.held = chip;
        receive(s, p);
        return;
      }
      log(s, p, "青の候補をすべて袋へ戻す");
      break;
    }
  }
  if (h.canReturn) {
    if (key === "free" || key === "bottle") returnWhite(s, p, key);
    else if (key === "keep") log(s, p, `#${end(p)} の${p.pot.at(-1)!.chip}を残す`);
    h.canReturn = h.freeReturn = false;
  }
  ready(s, p);
}

const bottle = { key: "bottle", label: "薬ビン" };
export function drawOptions(s: State, p: Seat): Option[] {
  const opts = [{ key: "draw", label: "引く" }];
  if (s.hidden[p.index].canReturn && p.bottle) opts.push(bottle);
  if (p.draws > 0 || s.board.round === 9) opts.push({ key: "stop", label: "ストップ" });
  return opts;
}

export function placePrompt(s: State, p: Seat, extra: boolean): Prompt {
  const chip = p.held!;
  return {
    kind: extra ? "placeExtra" : "place",
    title: chipName(chip) + "の置き先",
    note: `末尾 #${end(p)} から進みます。印刷値は${value(chip)}のままです。`,
    options: placements(s.board, p, chip, extra).map(({ pos, steps, bonus }) => ({
      key: String(pos),
      label: `${bonus || "通常"} ${steps}歩 → #${pos}`,
      pos,
      chip,
      detail: `判定 #${pos + 1}　評価${track[pos + 1].coins}・${track[pos + 1].vp}点${track[pos + 1].ruby ? "・ルビー印" : ""}`,
    })),
  };
}

export function pickPrompt(s: State, p: Seat, extra: boolean): Prompt {
  const h = s.hidden[p.index];
  return {
    kind: extra ? "pickExtra" : "pickBlue",
    title: "1枚まで選べます",
    note:
      `白合計 ${p.white} / ${p.limit}　末尾 #${end(p)}　${h.candidates.length}枚を確認中。\n` +
      (extra
        ? "追加分は安全。白が上限を超えてもバーストしません。この1枚の即時効果はありません。"
        : "選んだ白でもバーストします。選ばなかった材料は先に袋へ戻ります。"),
    options: [
      ...h.candidates.map((chip, index) => {
        const white = p.white + value(chip);
        const detail =
          color(chip) === "白"
            ? `白 ${white}${!extra && white > p.limit ? "・超過" : ""}`
            : !extra && s.board.settings.books.赤 === 2 && color(chip) === "赤"
              ? "保留"
              : placements(s.board, p, chip, extra)
                  .map((t) => "#" + t.pos)
                  .join(" / ");
        return { key: String(index), label: chipName(chip), chip, detail };
      }),
      { key: "pass", label: "すべて袋に戻す" },
    ],
  };
}

export function brewPrompt(s: State, p: Seat): Prompt {
  const h = s.hidden[p.index];
  const kind = h.step!;
  const last = p.pot.at(-1)!;
  const keep = { key: "keep", label: "そのまま" };
  switch (kind) {
    case "draw":
      return { kind, title: "調合", note: "", options: drawOptions(s, p) };
    case "place":
      return placePrompt(s, p, false);
    case "pickBlue":
      return pickPrompt(s, p, false);
    case "retry":
      return {
        kind,
        title: "調合をやり直す？",
        note: `${p.landed}枚目・白 ${p.white} / ${p.limit}。今回だけ、仮の${p.provisionalPoints}点とルビー${p.provisionalRubies}個を取り消して調合開始時へ戻れます。薬ビンは${h.checkpoint!.seat.bottle ? "満杯" : "空"}に戻ります。`,
        options: [
          { key: "restart", label: "やり直す" },
          { key: "keep", label: p.white > p.limit ? "このままバースト" : "このまま" },
        ],
      };
    case "white": {
      const forced = end(p) === 52 || !h.bag.length;
      const options = [{ key: "keep", label: forced ? "白を残して止める" : "白を残す" }];
      if (h.freeReturn) options.push({ key: "free", label: "無料で戻す" });
      if (p.bottle) options.push(bottle);
      return {
        kind,
        title: `${last.chip}を袋に戻しますか`,
        note:
          (h.freeReturn ? "最初の白だけ無料です。" : "") +
          `戻すと白合計 ${p.white} → ${p.white - value(last.chip)}。残せば${forced ? "ここで停止します。" : "この白は戻せません。"}`,
        options,
      };
    }
    case "yellow": {
      const prev = p.pot.at(-2)!;
      return {
        kind,
        title: "直前の白を戻す",
        note: `#${prev.pos} の${prev.chip}を戻すと白合計 ${p.white} → ${p.white - value(prev.chip)}。黄は #${last.pos} のままです。`,
        options: [{ key: "use", label: "白を戻す" }, keep],
      };
    }
    case "limit":
      return {
        kind,
        title: "黄の本3",
        note: `白の上限を ${p.limit} → ${yellowLimit(p)} にできます。`,
        options: [{ key: "use", label: "上限を上げる" }, keep],
      };
    case "blue": {
      const n = value(last.chip);
      const edition = s.board.settings.books.青;
      if (edition === 1)
        return {
          kind,
          title: `あと${Math.min(n, h.bag.length)}枚を確認`,
          note: "青の本1　候補は自分だけが見られます。1枚まで鍋に追加できます。",
          options: [{ key: "use", label: "確認する" }, pass],
        };
      const notes = [
        "",
        "",
        `この後の${n}枚はバーストしても勝利点と購入の両方が有効です。`,
        "印に着地。ルビー1個を得ます。",
        `印に着地。勝利点${n}を得ます。`,
      ];
      return { kind, title: `青の本${edition}`, note: notes[edition], options: [use, pass] };
    }
  }
}
