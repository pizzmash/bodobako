import { actionNames, active, storm, weatherName } from "./common.js";
import { add, equipped, note, paralyze, phase, receive, shuffle, wood } from "./state.js";
import type { HellapagosAction, HellapagosState } from "./types.js";

export function nextTurn(s: HellapagosState) {
  const b = s.board;
  b.actionResult = null;
  s.drawnKey = null;
  b.turns = b.turns.filter((i) => active(b, i));
  b.extra = false;
  b.forced = null;
  if (b.turns.length) phase(b, "act");
  else {
    b.seats.forEach((p, i) => {
      if (!p.death && p.recoverDay === b.day) {
        p.recoverDay = null;
        note(b, i, "マヒから回復");
      }
    });
    phase(b, "camp");
  }
}

export function revealWeather(s: HellapagosState) {
  const b = s.board;
  const sky = s.weather.shift()!;
  b.skies.push(sky);
  b.turns = b.seats.map((_, i) => (i + b.leader) % b.seats.length);
  note(b, b.leader, weatherName(sky) + (storm(b) ? "が来た！ 今日が出航の期限" : "・雨量 " + sky));
  nextTurn(s);
}

function afterAction(s: HellapagosState) {
  const b = s.board;
  if (!active(b, b.turns[0])) nextTurn(s);
  else if (b.extra) {
    b.extra = false;
    phase(b, "act");
  } else phase(b, "rest");
}

export function resolveSnake(s: HellapagosState, treated: boolean) {
  const b = s.board;
  if (b.interrupt?.type !== "snake") return;
  const { target, safe } = b.interrupt;
  b.interrupt = null;
  if (treated) note(b, target, "解毒成功・今回の木材は0本");
  else {
    wood(b, target, safe);
    paralyze(s, target);
  }
  afterAction(s);
}

export function act(
  s: HellapagosState,
  i: number,
  action: HellapagosAction,
  extra: number,
  random = Math.random,
) {
  const b = s.board;
  b.forced = null;
  s.drawnKey = null;
  const count = action === "fish" ? (equipped(s, i, "rod") ? 2 : 1) : extra;
  const balls = count ? shuffle([1, 1, 1, 2, 2, 3], random).slice(0, count) : [];
  const result = { actor: i, action, balls, gain: 0, built: 0 };
  b.actionResult = result;
  switch (action) {
    case "fish": {
      note(b, i, "釣り・" + balls.map((n) => (n === 3 ? "黒" : "白") + n + "匹").join("、"));
      result.gain = add(
        b,
        i,
        "food",
        balls.reduce((sum, n) => sum + n, 0),
      );
      break;
    }
    case "water": {
      const rain = storm(b) ? 2 : Number(b.skies.at(-1));
      note(b, i, actionNames.water + "・雨量 " + rain);
      result.gain = add(b, i, "water", rain * (equipped(s, i, "flask") ? 2 : 1));
      break;
    }
    case "chop": {
      const safe = equipped(s, i, "axe") ? 2 : 1;
      if (balls.includes(3)) {
        b.interrupt = { type: "snake", target: i, safe, offeredBy: null };
        b.step++;
        note(b, i, "追加" + extra + "本の伐採で黒玉！ 毒ヘビに遭遇");
        return;
      }
      note(b, i, extra ? "伐採成功・白玉" + extra + "個" : "安全に伐採");
      result.gain = safe + extra;
      result.built = wood(b, i, result.gain);
      break;
    }
    case "search":
      receive(s, i, s.deck.shift()!);
      result.gain = 1;
      s.drawnKey = s.hands[i].at(-1)!.key;
      note(b, i, "船あさり・手札に1枚追加");
      break;
  }
  afterAction(s);
}
