import { land, pickPrompt, placePrompt } from "./brew.js";
import { blackPrompt, greenPrompt, purplePrompt, resolveBlack, resolveGreen, resolvePurple, roll } from "./effects.js";
import { fortunePrompt, resolveFortune, rewardOptions } from "./fortune.js";
import { cost, diceSeats, ordered, placements, purchaseBlock, result, tubePreview } from "./public.js";
import { advanceDrop, gain, gems, log, queueDrops, returnSample, sample } from "./resources.js";
import { chipName, chips, phases, seatLetter, type Chip } from "./table.js";
import type { Command, Option, Prompt, Random, Seat, State, Task } from "./types.js";

function dropOptions(s: State, p: Seat, payment: number): Option[] {
  const options: Option[] = [];
  if (p.drop < 52) options.push({ key: "pot", label: "鍋の雫", detail: `#${p.drop} → #${p.drop + 1}` });
  if (s.board.settings.tubes && p.tube < 12)
    options.push({
      key: "tube",
      label: "試験管の雫",
      detail: `${p.tube} → ${p.tube + 1}　${tubePreview(s.board, p, payment)}`,
    });
  return options;
}

export function taskPrompt(s: State, t: Task): Prompt | null {
  const p = s.seats[t.seat];
  const h = s.hidden[t.seat];
  const b = s.board;
  const kind = t.kind;
  switch (kind) {
    case "fortune":
      return fortunePrompt(s, p);
    case "tails": {
      const max = Math.min(3, p.tails, b.rubies);
      if (!max) return null;
      const options = Array.from({ length: max }, (_, i) => ({
        key: String(i + 1),
        label: `${i + 1}本 → ルビー${i + 1}個`,
        detail: `残り${p.tails - i - 1}本`,
      }));
      return {
        kind,
        title: "しっぽの交換",
        note: `しっぽは${p.tails}本。交換した分だけ起点が手前になります。`,
        options: [...options, { key: "pass", label: "交換しない" }],
      };
    }
    case "neighbor":
      return {
        kind,
        title: "隣の失敗",
        note: "右隣がバーストしました。値2の材料を1枚選びます。",
        options: rewardOptions(s, 2),
      };
    case "extra": {
      const n = Math.min(5, h.bag.length);
      if (!n) return null;
      return {
        kind,
        title: "強力な材料",
        note: "見たい枚数を決めてください。見た後に増やせません。1枚まで安全に追加できます。",
        options: [
          ...Array.from({ length: n }, (_, i) => ({ key: String(i + 1), label: `${i + 1}枚を見る` })),
          { key: "pass", label: "見ない" },
        ],
      };
    }
    case "pickExtra":
      return pickPrompt(s, p, true);
    case "placeExtra":
      return placePrompt(s, p, true);
    case "roll": {
      const fortune = b.phase === "fortune";
      const n = !fortune && b.card === 20 ? 2 : 1;
      const eligible = fortune ? ordered(s.seats, b.first) : diceSeats(s.seats, b.first);
      const names = eligible.map((other) => seatLetter(other.index) + "席").join(" → ");
      return {
        kind,
        title: fortune ? "幸運のダイス" : "ボーナスダイス",
        note:
          (fortune ? "全員が1回ずつ振ります。" : `最遠の判定 #${p.dicePos}。`) +
          `　${names} の順です。\n${seatLetter(p.index)}席　${p.rolls.length + 1} / ${n}回目`,
        options: [{ key: "roll", label: "ダイスを振る" }],
      };
    }
    case "drop": {
      const options = dropOptions(s, p, 0);
      if (options.length && t.optional) options.push({ key: "pass", label: "進めない" });
      return {
        kind,
        title: "雫を進める",
        note: `残り${t.count}歩。1歩ずつ選びます。ルビーの追加支払いはありません。`,
        options,
      };
    }
    case "black":
      return blackPrompt(s, p);
    case "green":
      return greenPrompt(s, p, t.index);
    case "purple":
      return purplePrompt(s, p);
    case "buy":
      return chips.some((chip) => !purchaseBlock(b, p, [], chip))
        ? { kind, title: "材料の購入", note: `予算${result(p).coins}・違う色で2枚まで`, options: [] }
        : null;
    case "spend": {
      if (p.rubies < 2) return null;
      const options = dropOptions(s, p, 2);
      if (!p.bottle) options.push({ key: "refill", label: "薬ビンを満たす", detail: "空 → 満杯" });
      if (!options.length) return null;
      options.push({ key: "end", label: "終了" });
      return {
        kind,
        title: "ルビーの使用",
        note: `所持${p.rubies}個。1回につき2個を支払います。残りは次の回へ持ち越せます。`,
        options,
      };
    }
  }
}

/** 列の先頭だけを処理する。雫など派生した判断は残りの席より前に差し込む。 */
export function resolveTask(s: State, command: Command, random: Random) {
  const task = s.queue.shift()!;
  const p = s.seats[task.seat];
  const b = s.board;
  if (command.type === "buy") {
    p.shoppingDone = true;
    p.order = command.items;
    for (const chip of p.order) b.stock[chip]--;
    const paid = cost(b, p.order);
    log(
      s,
      p,
      `${p.order.length ? p.order.map(chipName).join("・") + "を購入" : "購入しない"}　${paid}使用・残り${result(p).coins - paid}`,
    );
    return;
  }
  if (command.type !== "choose") return;
  const key = command.choice;
  if (key === "pass" && task.kind !== "fortune" && task.kind !== "pickExtra" && task.kind !== "drop") {
    log(s, p, phases[b.phase] + "を見送り");
    return;
  }
  switch (task.kind) {
    case "fortune":
      resolveFortune(s, p, key);
      break;
    case "tails":
      p.tails -= Number(key);
      gems(s, p, Number(key), `しっぽ${key}本と交換`);
      break;
    case "neighbor":
      gain(s, p, key as Chip, "隣の失敗");
      break;
    case "extra":
      sample(s, p, Number(key), random);
      s.queue.unshift({ kind: "pickExtra", seat: p.index });
      break;
    case "pickExtra": {
      const chip = returnSample(s, p, Number(key));
      if (chip) {
        p.held = chip;
        s.queue.unshift({ kind: "placeExtra", seat: p.index });
      } else log(s, p, "追加せずすべて袋へ戻す");
      break;
    }
    case "placeExtra":
      land(s, p, placements(b, p, p.held!, true).find((t) => t.pos === Number(key))!, true);
      break;
    case "roll":
      roll(s, p, random);
      break;
    case "drop":
      if (key === "pass") log(s, p, "雫1歩を見送り");
      else advanceDrop(s, p, key === "tube");
      queueDrops(s, p, task.count - 1, task.optional);
      break;
    case "black":
      resolveBlack(s, p);
      break;
    case "green":
      resolveGreen(s, p, key);
      break;
    case "purple":
      resolvePurple(s, p, key);
      break;
    case "spend":
      if (key === "end") {
        log(s, p, `ルビー${p.rubies}個を持ち越し`);
        break;
      }
      gems(s, p, -2, key === "refill" ? "薬ビンを補充" : "雫を前進");
      if (key === "refill") p.bottle = true;
      else advanceDrop(s, p, key === "tube");
      s.queue.unshift(task);
      break;
  }
}

export function processTasks(s: State, random: Random) {
  while (s.queue.length) {
    const t = s.queue[0];
    const p = s.seats[t.seat];
    if (t.kind === "fortune" && s.board.card === 9 && !s.hidden[t.seat].candidates.length) sample(s, p, 4, random);
    const prompt = taskPrompt(s, t);
    if (prompt && (t.kind === "buy" || t.kind === "roll" || prompt.options.length > 1)) return true;
    if (prompt?.options.length === 1) {
      resolveTask(s, { type: "choose", choice: prompt.options[0].key }, random);
      continue;
    }
    s.queue.shift();
    if (t.kind === "fortune" && s.board.card === 9) resolveFortune(s, p, "none");
    else if (t.kind === "buy") {
      p.shoppingDone = true;
      log(s, p, "購入できる品なし");
    } else if (t.kind === "drop") log(s, p, "雫は終点");
    else if (t.kind === "neighbor" || t.kind === "fortune" || t.kind === "green") {
      log(s, p, phases[s.board.phase] + "　受領できる報酬なし（在庫・条件を確認）");
    }
  }
  return false;
}
