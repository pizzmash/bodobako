import { count, diceSeats, end, inStock, ordered } from "./public.js";
import { canAdvance, chipOption, gain, gems, log, pass, points, queueDrops, use } from "./resources.js";
import { color, dieFaces, seatLetter, track, upgraded, value, type Chip } from "./table.js";
import type { Option, Prompt, Random, Seat, State } from "./types.js";

export function startDice(s: State) {
  const b = s.board;
  b.phase = "dice";
  for (const p of s.seats) p.dicePos = end(p) + 1;
  const eligible = diceSeats(s.seats, b.first);
  for (const p of eligible) {
    s.queue.push({ kind: "roll", seat: p.index });
    if (b.card === 20) s.queue.push({ kind: "roll", seat: p.index });
  }
  if (!eligible.length) log(s, s.seats[b.first], "全員バーストのためダイスなし");
}

export function roll(s: State, p: Seat, random: Random) {
  const face = dieFaces[Math.floor(random() * 6)];
  if (s.board.phase === "dice") p.rolls.push(face);
  else p.fortuneRoll = face;
  const source = s.board.phase === "dice" ? `ダイス${p.rolls.length}回目` : "開始時のダイス";
  switch (face) {
    case "1点":
    case "2点":
      points(s, p, Number(face[0]), source);
      break;
    case "ルビー":
      gems(s, p, 1, source);
      break;
    case "橙1":
      gain(s, p, face, source);
      break;
    case "雫":
      log(s, p, source + "　雫1歩");
      queueDrops(s, p, 1, true);
      break;
  }
}

export function startColor(s: State, kind: "black" | "green" | "purple") {
  s.board.phase = kind;
  for (const p of ordered(s.seats, s.board.first)) {
    const seat = p.index;
    if (kind === "green" && s.board.settings.books.緑 !== 3) {
      for (let i = p.pot.length - 1; i >= Math.max(0, p.pot.length - 2); i--) {
        if (color(p.pot[i].chip) === "緑") s.queue.push({ seat, kind, index: i });
      }
    } else if (kind === "green") {
      if (count(p, "緑") && p.white === 7 && end(p) < 52) s.queue.push({ seat, kind, index: p.pot.length - 1 });
    } else if (count(p, kind === "black" ? "黒" : "紫")) s.queue.push({ seat, kind });
  }
}

function black(s: State, p: Seat) {
  const n = s.seats.length;
  const mine = count(p, "黒");
  const left = s.seats[(p.index + 1) % n];
  const right = s.seats[(p.index + n - 1) % n];
  const compare = (other: Seat) => `${seatLetter(other.index)}席 ${count(other, "黒")}枚`;
  const wins =
    n === 2 && mine > 0 && mine === count(left, "黒")
      ? 1
      : [left, right].filter((other) => mine > count(other, "黒")).length;
  return { wins, note: `自分 ${mine}枚・${compare(left)}${n > 2 ? "・" + compare(right) : ""}` };
}
export function blackPrompt(s: State, p: Seat): Prompt {
  const { wins, note } = black(s, p);
  const options = wins && (canAdvance(s, p) || (wins === 2 && s.board.rubies)) ? [use, pass] : [];
  return {
    kind: "black",
    title: "黒・ドクロガ",
    note: note + `。雫1歩${wins === 2 ? "とルビー1個" : ""}を得られます。`,
    options,
  };
}
export function resolveBlack(s: State, p: Seat) {
  const { wins, note } = black(s, p);
  log(s, p, "黒の比較　" + note);
  if (wins === 2) gems(s, p, 1, "黒");
  queueDrops(s, p, 1, true);
}

function greenSteps(p: Seat) {
  return p.pot.reduce((total, t) => total + (color(t.chip) === "緑" ? value(t.chip) : 0), 0);
}
export function greenPrompt(s: State, p: Seat, index: number): Prompt {
  const edition = s.board.settings.books.緑;
  const { chip, pos } = p.pot[index];
  const options: Option[] = [];
  let note = `末尾2枚のうち #${pos} の${chip}で、`;
  switch (edition) {
    case 1:
      note += "ルビー1個を得られます。";
      if (s.board.rubies) options.push(use);
      break;
    case 2: {
      const targets: Chip[] = value(chip) === 1 ? ["橙1"] : value(chip) === 2 ? ["青1", "赤1"] : ["黄1", "紫1"];
      note += "材料を1枚得られます。";
      options.push(...targets.filter((t) => inStock(s.board, t)).map((t) => chipOption(s, t)));
      break;
    }
    case 3:
      note = `白合計7。緑の合計${greenSteps(p)}歩だけ、末尾の${chip}を #${pos} → #${Math.min(52, pos + greenSteps(p))} へ移せます。ダイスの判定は変わりません。`;
      options.push(use);
      break;
    case 4:
      note += `ルビー1個を支払って雫を1歩進められます。所持${p.rubies}個。`;
      if (p.rubies && canAdvance(s, p)) options.push({ key: "use", label: "1個で進める" });
      break;
  }
  if (options.length) options.push(pass);
  return { kind: "green", title: `緑の本${edition}・十字グモ`, note, options };
}

export function resolveGreen(s: State, p: Seat, key: string) {
  switch (s.board.settings.books.緑) {
    case 1:
      gems(s, p, 1, "緑の本1");
      break;
    case 2:
      gain(s, p, key as Chip, "緑の本2");
      break;
    case 3: {
      const last = p.pot.at(-1)!;
      const old = last.pos;
      last.pos = Math.min(52, old + greenSteps(p));
      last.bonus += ` 緑で #${old} から移動`;
      log(s, p, `緑の本3　${last.chip}を #${old} → #${last.pos} へ`);
      break;
    }
    case 4:
      gems(s, p, -1, "緑の本4");
      queueDrops(s, p, 1, false);
      break;
  }
}

function purpleScore(p: Seat) {
  return p.pot.reduce((sum, t) => sum + (color(t.chip) === "紫" ? Math.floor(track[t.pos].coins / 10) : 0), 0);
}
const rewards = [
  ["1点", "1点・ルビー1個", "2点・雫1歩"],
  ["黒1・1点・ルビー1個", "緑1・青2・3点・雫1歩", "黄4・6点・ルビー1個・雫2歩"],
];
export function purplePrompt(s: State, p: Seat): Prompt {
  const edition = s.board.settings.books.紫;
  const n = count(p, "紫");
  const options: Option[] = [];
  if (edition === 4) {
    p.pot.forEach(({ chip, pos }, i) => {
      for (const stage of [1, 2, 3]) {
        if (stage > n || value(chip) !== (stage === 2 ? 2 : 1)) continue;
        const target = upgraded(chip, stage === 3);
        if (target && inStock(s.board, target))
          options.push({
            key: `${i}-${stage}`,
            label: `#${pos} の${chip} → ${target}`,
            chip: target,
            detail: `${stage}枚の段階・残${s.board.stock[target]}`,
          });
      }
    });
  } else if (edition === 3) {
    const score = purpleScore(p);
    if (score) options.push({ key: "use", label: `勝利点${score}を得る` });
  } else {
    rewards[edition - 1].slice(0, n).forEach((reward, i) =>
      options.push({
        key: String(i + 1),
        label: `紫${i + 1}枚${edition === 2 ? "を返納" : "の段階"}`,
        detail: reward,
      }),
    );
  }
  if (options.length) options.push(pass);
  const note = [
    "",
    "1段階だけ選べます。紫は残ります。",
    "外側の紫から返納します。品切れ・未解禁の材料は受け取れません。",
    "紫があるマスの評価10ごとに1点です。",
    "鍋の1枚だけを昇格。元の位置と今回の判定は変わりません。",
  ][edition];
  return { kind: "purple", title: `紫の本${edition}・幽霊の吐息`, note: `紫${n}枚。${note}`, options };
}

export function resolvePurple(s: State, p: Seat, key: string) {
  const n = Number(key);
  switch (s.board.settings.books.紫) {
    case 1:
      points(s, p, n === 3 ? 2 : 1, "紫の本1");
      if (n === 2) gems(s, p, 1, "紫の本1");
      if (n === 3) queueDrops(s, p, 1, true);
      break;
    case 2: {
      const returned = p.pot.filter((t) => t.chip === "紫1").slice(-n);
      for (const t of returned) t.returned = true;
      s.board.stock.紫1 += n;
      log(s, p, `紫の本2　紫${n}枚を返納`);
      const items: Chip[][] = [["黒1"], ["緑1", "青2"], ["黄4"]];
      for (const chip of items[n - 1]) gain(s, p, chip, "紫の本2");
      points(s, p, [1, 3, 6][n - 1], "紫の本2");
      if (n !== 2) gems(s, p, 1, "紫の本2");
      queueDrops(s, p, n - 1, true);
      break;
    }
    case 3:
      points(s, p, purpleScore(p), "紫の本3");
      break;
    case 4: {
      const [index, stage] = key.split("-").map(Number);
      const old = p.pot[index];
      old.returned = true;
      s.board.stock[old.chip]++;
      gain(s, p, upgraded(old.chip, stage === 3)!, `紫の本4　#${old.pos} の${old.chip}を返納`);
      break;
    }
  }
}
