import { inStock, ordered } from "./public.js";
import { chipOption, gain, gems, log, points, queueDrops, returnSample, sample, canAdvance } from "./resources.js";
import { chipName, chips, fortuneLabel, tails, upgraded, value, type Chip } from "./table.js";
import type { Option, Prompt, Random, Seat, State } from "./types.js";

export function tailCount(s: State, p: Seat, leader: number) {
  if (s.board.round === 1) return 0;
  return tails(p.score, leader) * (s.board.card === 12 ? 2 : 1);
}

export function openFortune(s: State, random: Random) {
  const b = s.board;
  b.phase = "fortune";
  b.card = s.deck.pop()!;
  const order = ordered(s.seats, b.first);
  log(s, order[0], fortuneLabel(b.card) + "を公開");
  // 対象を全員の授受より先に固定する。F14 の換算後に起点用の本数を別途数え直す。
  const least = Math.min(...order.map((p) => p.rubies));
  const low = Math.min(...order.map((p) => p.score));
  const leader = Math.max(...order.map((p) => p.score));
  for (const p of order) {
    const seat = p.index;
    switch (b.card) {
      case 2:
        s.queue.push({ kind: "drop", seat, count: 1, optional: false });
        break;
      case 3:
        if (p.rubies === least) gems(s, p, 1, "施し");
        break;
      case 4:
        b.phase = "compare";
        sample(s, p, 5, random);
        break;
      case 8:
        s.queue.push({ kind: "roll", seat });
        break;
      case 10:
        if (p.score === low) gain(s, p, "緑1", "初心者の援助");
        break;
      case 11:
        p.limit = 9;
        break;
      case 14:
        p.tails = tailCount(s, p, leader);
        s.queue.push({ kind: "fortune", seat });
        break;
      case 1:
      case 5:
      case 6:
      case 9:
      case 13:
        s.queue.push({ kind: "fortune", seat });
        break;
    }
  }
}

export function compareSamples(s: State) {
  const sums = s.hidden.map((h) => h.candidates.reduce((n, chip) => n + value(chip), 0));
  const min = Math.min(...sums);
  for (const p of ordered(s.seats, s.board.first)) {
    returnSample(s, p, -1);
    const source = `少なさの妙　合計${sums[p.index]}`;
    if (sums[p.index] === min) gain(s, p, "青2", source);
    else gems(s, p, 1, source);
  }
}

export function rewardOptions(s: State, v: number) {
  return chips.filter((t) => value(t) === v && inStock(s.board, t)).map((t) => chipOption(s, t));
}

export function fortunePrompt(s: State, p: Seat): Prompt {
  const b = s.board;
  const h = s.hidden[p.index];
  const title = fortuneLabel(b.card);
  const options: Option[] = [];
  let note = "";
  switch (b.card) {
    case 1:
      note = "雫を合計2歩進めるか、紫1を袋へ入れます。";
      if (canAdvance(s, p)) options.push({ key: "drops", label: "雫2歩" });
      if (inStock(b, "紫1")) options.push(chipOption(s, "紫1"));
      break;
    case 5:
      note = "黒1・好きな値2・ルビー3個のうち、どれか1つを得ます。";
      if (inStock(b, "黒1")) options.push(chipOption(s, "黒1"));
      options.push(...rewardOptions(s, 2));
      if (b.rubies) options.push({ key: "rubies", label: "ルビー3個", detail: `受け取り${Math.min(b.rubies, 3)}個` });
      break;
    case 6:
      if (p.rubies) options.push(...rewardOptions(s, 1).filter((o) => o.key !== "黒1" && o.key !== "紫1"));
      note = "ルビー1個を払い、値1を1枚得られます。";
      if (options.length) options.push({ key: "pass", label: "交換しない" });
      break;
    case 9:
      note = "自分だけが見られる材料です。現物1枚を同じ色の次の値に昇格できます。";
      h.candidates.forEach((chip, i) => {
        const to = upgraded(chip);
        if (to && inStock(b, to))
          options.push({
            key: String(i),
            chip,
            label: `${chipName(chip)} → ${to}`,
            detail: `候補${i + 1}・残${b.stock[to]}`,
          });
      });
      if (options.length) options.push({ key: "pass", label: "昇格しない" });
      break;
    case 13:
      note = "除外した白はこの対戦中、袋に戻りません。";
      options.push({ key: "points", label: "勝利点4" });
      if (h.bag.includes("白1")) options.push({ key: "remove", label: "白1を除外", chip: "白1" });
      break;
    case 14:
      note = `加点前のしっぽは${p.tails}本です。全員の選択後に起点を計算し直します。`;
      options.push(...rewardOptions(s, 4), { key: "points", label: `勝利点${p.tails}` });
      break;
  }
  return { kind: "fortune", title, note, options };
}

export function resolveFortune(s: State, p: Seat, key: string) {
  const source = fortuneLabel(s.board.card);
  switch (s.board.card) {
    case 1:
      if (key === "drops") {
        queueDrops(s, p, 2, false);
        return;
      }
      break;
    case 5:
      if (key === "rubies") {
        gems(s, p, 3, source);
        return;
      }
      break;
    case 6:
      if (key === "pass") {
        log(s, p, "物々交換を見送り");
        return;
      }
      gems(s, p, -1, source);
      break;
    case 9: {
      const chip = returnSample(s, p, Number(key));
      if (chip) {
        s.board.stock[chip]++;
        gain(s, p, upgraded(chip)!, `好機到来　${chip}を返納し昇格`);
      } else if (key === "pass") log(s, p, "昇格を見送り");
      else gain(s, p, "緑1", "好機到来　昇格候補なし");
      return;
    }
    case 13:
      if (key === "remove") {
        const bag = s.hidden[p.index].bag;
        bag.splice(bag.indexOf("白1"), 1);
        log(s, p, "今のうちに　白1を除外");
      } else points(s, p, 4, source);
      return;
    case 14:
      if (key === "points") {
        points(s, p, p.tails, source);
        return;
      }
      break;
  }
  gain(s, p, key as Chip, source);
}

export function startRats(s: State) {
  s.board.phase = "rats";
  const leader = Math.max(...s.seats.map((p) => p.score));
  for (const p of ordered(s.seats, s.board.first)) {
    p.tails = tailCount(s, p, leader);
    if (s.board.card === 7 && p.tails) s.queue.push({ kind: "tails", seat: p.index });
  }
}
