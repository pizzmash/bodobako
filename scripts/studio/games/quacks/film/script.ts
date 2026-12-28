import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { q, game } from "../game.js";
import type { Match, Reply } from "../match.js";
import { moves, summarize, type Stats } from "../replay.js";
import type { Frame } from "./capture.js";

const scenes = [
  "title",
  "cast",
  "bag",
  "pot",
  "board",
  "dialog",
  "lesson",
  "white",
  "score",
  "die",
  "fortune",
  "book",
  "shop",
  "steps",
  "compare",
  "ledger",
  "bags",
  "race",
  "total",
  "result",
  "review",
  "credits",
] as const;
type Scene = (typeof scenes)[number];
export const tunes = ["market", "village", "risk", "none"] as const;
export const sounds = ["chip", "bag", "water", "burst", "die", "gem"] as const;
export type Figure = { art: string; label?: string; join?: string };
const tableViews = ["table", "duet", "openBoard", "tails", "rewards", "market", "order"] as const;
const views = ["spiral", "rounds", "demo", "demo4", "into", "pot", "spot", "walk", "pair", ...tableViews] as const;
const lenses = ["pour", "zoom", "start", "bottle", "next", "award", "dice"] as const;
export const symbols = [
  "bag",
  "brew",
  "stop",
  "star",
  "wallet",
  "basket",
  "gem",
  "drop",
  "rat",
  "full",
  "empty",
  "die",
  "burst",
  "question",
  "safe",
  "go",
  "coin0",
  "coin1",
  "coin2",
  "coin3",
  "turn",
  "flag",
  "up",
  "none",
  "once",
  "down",
  "gift",
  "eye",
  "skip",
  "double",
  "blank",
];
export interface Shot {
  scene: Scene;
  title: string;
  at: number; // 適用済みの手数。0は設定前
  round: number; // 0は導入。回収後は次回の開始効果を含めず当回の成績を表示
  seat?: number;
  text: string;
  quote?: number; // record.entries の添字。手番号と区別する
  reading?: string;
  chapter?: string;
  note?: string;
  detail?: string;
  key?: string;
  mark?: "last" | "judge" | "origin" | number;
  view?: (typeof views)[number];
  lens?: (typeof lenses)[number]; // 鍋を残し、右に何を拡大するか
  region?: "lamps" | "gains" | "score" | "steps" | "conversion" | "route" | "unlock";
  pair?: [number, number];
  rings?: number[]; // 鍋の注目位置。主役のマスと合わせて示す
  fact?: string; // 拡大表示につける説明
  offer?: q.Color; // 初回の買い物で説明する色
  figures?: Figure[];
  reveal?: number[]; // 発声に対する各図の登場時点
  tone?: "safe" | "danger";
  show?: "tail" | "judge" | "points" | "origin" | "white" | "sign" | "fate";
  atSound?: number;
  risk?: boolean;
  step?: "A" | "B" | "C" | "D" | "E" | "F";
  trail?: number[]; // 同じ席で途中の確定状態を送り、at で止める
  sequence?: number[]; // 同時公開後の全席の状態
  music?: (typeof tunes)[number];
  effect?: (typeof sounds)[number];
  pause?: number;
  lead?: number;
  speed?: number;
}
export interface Edit {
  cast: Record<string, { style: string; hint: string; voice: number; icon?: string }>;
  shots: Shot[];
}
export type Clip = Shot & {
  start: number;
  frames: number;
  lead: number;
  music: (typeof tunes)[number];
  audio: string;
  amplitude: number[];
};
export interface Production {
  m: Match;
  stats: Stats;
  edit: Edit;
}
export const values = (s: Shot) => [...(s.trail ?? s.sequence ?? []), s.at];

// 発話前の余白を含めた着地フレーム。連続ドローも絵と効果音で同じ時刻を参照する。
export function landings(c: Clip) {
  const count = values(c).length;
  return Array.from(
    { length: count },
    (_, i) => c.lead + Math.round(((i + (c.atSound ?? 0.56)) * c.amplitude.length) / count),
  );
}

// 直前に鍋へ置かれた1枚をたどる。別の席がその間に操作していても、戻した白を飛ばさない。
export function previousMove(m: Match, seat: number, at: number) {
  const state = m.positions[at];
  const current = state.seats[seat];
  const last = current.pot.at(-1);
  if (!last) throw Error("材料がまだありません");
  for (let i = at - 1; i >= 0; i--) {
    const old = m.positions[i];
    if (old.board.round !== state.board.round) break;
    const p = old.seats[seat];
    const token = p.pot.at(-1);
    if (token?.pos === last.pos && token.chip === last.chip) continue;
    if (
      p.pot.length + 1 !== current.pot.length ||
      !isDeepStrictEqual(p.pot, current.pot.slice(0, -1)) ||
      q.end(p) >= last.pos ||
      p.origin !== current.origin ||
      !["brew", "signal", "resolve"].includes(old.board.phase)
    )
      break;
    return i;
  }
  throw Error("着地直前の鍋を確認してください " + at);
}

// 点差そのものではなく、先頭へ進む途中で越える境目を返す。50点を越えても数え直す。
export function ratMarks(score: number, leader: number) {
  const marks: number[] = [];
  for (let n = score; n < leader; n++) {
    if (q.tails(n, n + 1)) marks.push(n);
  }
  if (marks.length !== q.tails(score, leader)) throw Error("しっぽの本数を確認してください");
  return marks;
}
export function inShop(b: q.Board, p: q.Seat, selected: q.Chip[] = []) {
  return q.chips
    .filter((k) => q.inStock(b, k))
    .map((chip) => ({
      chip,
      price: q.price(b.settings.books, chip),
      reason: q.purchaseBlock(b, p, selected, chip),
    }))
    .sort((a, b) => a.price - b.price);
}

// 得点表や鍋を説明中も見せる。購入・選択は本体の材料とデータだけで組み立てる。
export function framesFor(p: Production, s: Shot): Frame[] {
  if (s.view === "duet") return s.pair!.map((seat) => ({ at: s.at, seat }));
  if (s.view === "openBoard" || s.view === "tails" || s.view === "rewards") return [{ at: s.at, board: true }];
  if (s.view === "table") {
    const seat = s.seat!;
    if (s.lens === "pour")
      return values(s).flatMap((at) => [
        { at: previousMove(p.m, seat, at), seat },
        { at, seat },
      ]);
    return [{ at: s.at, seat }];
  }
  if (s.view !== "pot" && s.view !== "spot" && s.view !== "spiral") return [];
  return [{ at: s.at, seat: s.seat! }];
}

export function known(m: Match, seat: number, at: number) {
  const pos = m.positions[at],
    p = pos.seats[seat],
    h = pos.hidden[seat];
  const prompt = game.getPlayerView(pos, p.id).prompt;
  if (
    !prompt ||
    !["draw", "signal"].includes(prompt.kind) ||
    !h.bag.length ||
    h.candidates.length ||
    p.stopped ||
    p.held
  )
    throw Error("通常の1枚を選べる局面を指定してください " + at);
  // 編集時のみ。並び、次の引き、未公開の候補は出さず、白の現物を数える。
  const danger = h.bag.filter((c) => q.color(c) === "白" && q.value(c) + p.white > p.limit);
  if (h.bag.length !== p.bagSize) throw Error("残数が一致しません");
  return { bad: danger.length, n: p.bagSize, white: [...new Set(danger)].sort() };
}
export function validate({ m, stats, edit }: Production) {
  const entries = m.record.entries;
  if (!isDeepStrictEqual(m.state.board.settings, q.defaults) || m.table.ids.length !== 4 || stats.length !== 9)
    throw Error("基本面・セット1・通常進行の4人卓を指定してください");
  const profiles = m.table.ids.map((id) => edit.cast[id]);
  if (
    profiles.some(
      (e) =>
        !e?.style ||
        !e.hint ||
        (e.icon !== undefined && !symbols.includes(e.icon) && !q.isChip(e.icon)) ||
        !Number.isInteger(e.voice) ||
        e.voice < 10000 ||
        e.voice > 10008 ||
        e.voice === 10001,
    ) ||
    new Set(profiles.map((e) => e.voice)).size !== 4
  )
    throw Error("4人の戦略・紹介と別々の声を指定してください。男声1は解説です");
  if (!edit.shots?.length) throw Error("空の台本です");
  for (const [i, s] of edit.shots.entries()) {
    const fail = (why: string): never => {
      throw Error(`カット${i + 1}・${s.title}　${why}`);
    };
    const v = m.positions[s.at],
      player = v?.seats[s.seat ?? 0];
    if (
      !v ||
      !player ||
      !scenes.includes(s.scene) ||
      !s.title ||
      !Number.isInteger(s.round) ||
      s.round < 0 ||
      s.round > 9
    )
      fail("局面・回・席・場面名を確認してください");
    if (!s.text?.trim() || s.text.length > 60 || /[\r\n]/.test(s.text)) fail("字幕は60文字以内の1行に分けてください");
    if ((s.scene === "cast" || s.scene === "review") && s.seat === undefined) fail("紹介する人を指定してください");
    if (s.view && !views.includes(s.view)) fail("図の種類を確認してください");
    if (s.view === "into" && (!s.figures || !s.figures.length || !q.isChip(s.figures[0].art)))
      fail("袋に入れる材料を先頭に指定してください");
    if (s.view === "pair" && (!s.risk || s.round !== 1)) fail("初回の残りを図示するには危険度を指定してください");
    if (s.scene === "pot" && s.seat === undefined && (s.risk || !s.figures)) fail("鍋の本人を指定してください");
    if (
      s.figures &&
      (s.figures.length < 1 ||
        s.figures.length > 4 ||
        s.figures.some(
          ({ art, label, join }) =>
            (!q.isChip(art) && !symbols.includes(art) && !/^[+−]?\d{1,3}$/.test(art)) ||
            (label?.length ?? 0) > 15 ||
            (join?.length ?? 0) > 3,
        ))
    )
      fail("図解は4要素まで。絵と見出しを確認してください");
    if (
      s.reveal &&
      (!s.figures ||
        s.reveal.length !== s.figures.length ||
        s.reveal.some((f, j) => !Number.isFinite(f) || f < 0 || f > 0.85 || (j > 0 && s.reveal![j - 1] > f)))
    )
      fail("図の登場順を確認してください");
    if (s.atSound !== undefined && (!s.effect || !Number.isFinite(s.atSound) || s.atSound < 0 || s.atSound > 0.9))
      fail("効果音の位置を確認してください");
    if (
      (s.view === "pot" || s.view === "spot" || s.view === "walk" || s.view === "spiral") &&
      (s.scene !== "pot" || s.seat === undefined)
    )
      fail("鍋の本人と表示方法を確認してください");
    if (s.fact !== undefined && (!s.fact.trim() || s.fact.split("|").length > 2 || s.fact.length > 44))
      fail("補足の長さを確認してください");
    if (s.lens && (s.view !== "table" || !lenses.includes(s.lens))) fail("鍋の見せ方を確認してください");
    if (s.view === "table") {
      if (s.seat === undefined) fail("注目する席を指定してください");
      if (s.lens === "pour") {
        if (s.risk || s.figures || s.sequence || (s.atSound ?? 0.56) < 0.16)
          fail("着地と次の判断は分けて表示してください");
        for (const at of values(s)) previousMove(m, s.seat!, at);
      }
      if (
        s.lens === "next" &&
        (s.mark !== q.result(player).pos + 1 || !q.track[s.mark] || (s.show === "sign" && !q.track[s.mark].ruby))
      )
        fail("次の判定マスを確認してください");
      if (s.lens === "award" && s.mark !== undefined && s.mark !== "judge") fail("今回の判定マスを指定してください");
      if (s.lens === "award" && s.show === "sign" && !q.result(player).ruby) fail("ルビー印がありません");
      if (
        s.lens === "start" &&
        (s.mark !== "origin" || player.tails <= 0 || player.origin !== Math.min(52, player.drop + player.tails))
      )
        fail("ネズミの起点を確認してください");
      if (s.lens === "dice" && s.scene !== "die") fail("実際の出目を指定してください");
      if (s.figures && !s.risk && s.figures.length > 3) fail("鍋の横に出す絵は3点までです");
      if (s.trail && s.lens !== "pour") fail("連続した着地の見せ方を確認してください");
      if (s.rings?.some((n) => !Number.isInteger(n) || !q.track[n])) fail("強調するマスを確認してください");
    }
    if (s.rings && s.view !== "table") fail("鍋の強調位置を確認してください");
    if (s.pair && s.view !== "duet") fail("2席の比較に指定してください");
    if (s.offer && s.view !== "market") fail("値段表に表示する色を指定してください");
    if (
      s.view === "duet" &&
      (!s.pair || s.pair.length !== 2 || s.pair[0] === s.pair[1] || s.pair.some((i) => !v.seats[i]))
    )
      fail("比べる2席を指定してください");
    if (
      s.region &&
      (s.view !== "openBoard" ||
        !["lamps", "gains", "score", "steps", "conversion", "route", "unlock"].includes(s.region))
    )
      fail("得点表の表示範囲を確認してください");
    if (s.region === "unlock" && (![2, 3, 6].includes(s.round) || !s.fact)) fail("ランプの下の材料を確認してください");
    if (s.region === "gains" && (s.seat === undefined || !player.score)) fail("加点された人を指定してください");
    if (s.view === "tails" || s.region === "route") {
      const leader = Math.max(...v.seats.map((p) => p.score));
      if (s.seat === undefined || s.round < 2 || leader <= player.score) fail("得点表で追う人を指定してください");
      if (!ratMarks(player.score, leader).length) fail("先頭までのしっぽがありません");
    }
    if (s.view === "rewards" && !s.step && s.scene !== "compare") fail("A〜Fの順を確認してください");
    if (s.view === "market" || s.view === "order") {
      if (s.seat === undefined || s.round === 9 || game.getPlayerView(v, player.id).prompt?.kind !== "buy")
        fail("買い物の直前を指定してください");
      if (s.view === "order" && s.scene !== "shop") fail("実際の購入品を指定してください");
      if (
        s.offer &&
        (s.view !== "market" ||
          !s.fact ||
          !inShop(v.board, player).some((c) => q.color(c.chip) === s.offer && q.value(c.chip) === 1))
      )
        fail("並んでいない色は紹介できません");
    }
    if ((s.view === "pot" || s.view === "spot" || s.view === "spiral") && (s.figures || s.risk || s.trail))
      fail("鍋と補足を並べるには table を指定してください");
    if ((s.music && !tunes.includes(s.music)) || (s.effect && !sounds.includes(s.effect)))
      fail("音源を確認してください");
    if (typeof s.mark === "number" && (!Number.isInteger(s.mark) || !q.track[s.mark])) fail("存在しないマスです");
    if (s.step && !/^[A-F]$/.test(s.step)) fail("報酬の段階を確認してください");
    if (s.speed !== undefined && !(s.speed >= 0.8 && s.speed <= 1.3)) fail("話速を確認してください");
    if (s.quote !== undefined) {
      const e: Reply = entries[s.quote];
      if (
        !e ||
        s.seat === undefined ||
        e.id !== player.id ||
        !e.say.includes(s.text) ||
        e.seen !== s.at ||
        e.stage === "ready"
      )
        fail("発言は本人の当時の言葉と視点に限定してください");
    }
    if (s.risk) {
      if (s.scene !== "pot" || s.trail) fail("危険度は選択直前の一つの鍋に表示します");
      known(m, player.index, s.at);
      if (s.figures) {
        // 図では公開済みの情報から数えた残りを比較する。抽選順は使わない。
        const icons = s.figures.map((f) => f.art).sort();
        if (!isDeepStrictEqual(icons, [...v.hidden[player.index].bag].sort())) fail("残りの材料が袋の内訳と違います");
      }
    }
    if (s.scene === "dialog" && s.key) {
      const e = moves(m).find((e) => e.seen === s.at && e.id === player.id);
      if (e?.action !== s.key) fail("本人が選んだ選択肢だけを強調できます");
    }
    if (s.scene === "ledger" || s.scene === "bags" || s.scene === "race" || s.scene === "total") {
      if (!s.round || s.at !== stats[s.round - 1].closing) fail("回の集計位置が違います");
    } else if (s.round && v.board.round !== s.round) fail("回と局面が違います");
    if (["total", "review", "credits", "result"].includes(s.scene) && v.board.phase !== "finished")
      fail("終局前に結末を表示できません");
    if (s.scene === "book" && !q.market.some((c) => c === s.key && q.unlock(c) <= v.board.round))
      fail("本が未解禁です");
    if (s.scene === "die" && ![...player.rolls, player.fortuneRoll].some((face) => face === s.key))
      fail("この席の出目ではありません");
    if (s.scene === "shop") {
      const e = moves(m).find((e) => e.seen === s.at && e.id === player.id);
      if (e?.move?.type !== "buy" || (s.key && s.key !== e.move.items.join(" ")))
        fail("この時に注文した品だけ選択できます");
    }
    if ((s.sequence && s.scene !== "compare") || (s.trail && s.scene !== "pot"))
      fail("途中経過の表示方法を確認してください");
    for (const [j, at] of values(s).entries()) {
      const pos = m.positions[at];
      if (!pos || (j && at <= values(s)[j - 1]) || pos.board.round !== v.board.round)
        fail("途中経過は同じ回の順番どおりにしてください");
      const revealed = (n: number) => m.positions[n].board.signal - (m.positions[n].board.phase === "signal" ? 1 : 0);
      if (
        s.sequence &&
        (pos.board.round !== 9 || revealed(at) < 1 || (j && revealed(at) <= revealed(values(s)[j - 1])))
      )
        fail("最終回の合図が進んでいません");
    }
  }
}
export function loadProduction(m: Match, dir: string) {
  const p = { m, stats: summarize(m), edit: JSON.parse(readFileSync(dir + "/edit.json", "utf8")) as Edit };
  validate(p);
  return p;
}

// 別の卓の手番号は流用しない。盤面と価格を先に当て、本人の判断と説明は編集者が選ぶ。
function roundExamples(m: Match, { round, brew, closing }: Stats[number], withRat: boolean) {
  const examples: Shot[] = [];
  const seats = m.positions[brew].seats,
    leader = Math.max(...seats.map((p) => p.score));
  if (withRat && round > 1) {
    const runner = seats.find(
      (p) => p.score > 0 && p.tails > 0 && p.tails === q.tails(p.score, leader) && p.origin === p.drop + p.tails,
    );
    if (runner) {
      const who = { seat: runner.index, at: brew, round };
      examples.push(
        {
          ...who,
          scene: "score",
          view: "openBoard",
          region: "route",
          title: "得点表で先頭までを見よう",
          text: "追い上げを助けてくれるのが、ネズミです。",
        },
        {
          ...who,
          scene: "score",
          view: "tails",
          title: "しっぽを数えよう",
          text: `自分の${runner.score}点から、先頭の${leader}点までの間に、しっぽが${runner.tails}本あります。`,
        },
        {
          ...who,
          scene: "pot",
          view: "table",
          lens: "start",
          mark: "origin",
          title: "今回だけ、ネズミから出発",
          text: `雫から${runner.tails}歩先にネズミを置いて、今回だけここから始めます。`,
        },
      );
    }
  }
  for (let at = brew + 1; at < closing; at++) {
    const prev = m.positions[at - 1],
      now = m.positions[at];
    if (!["brew", "signal", "resolve"].includes(prev.board.phase)) continue;
    const player = now.seats.find(
      (p, i) => p.pot.length === 1 && !prev.seats[i].pot.length && p.origin === prev.seats[i].origin,
    );
    if (!player) continue;
    const token = player.pot[0],
      chip = q.chipName(token.chip);
    examples.push({
      at,
      round,
      seat: player.index,
      scene: "pot",
      view: "table",
      lens: "pour",
      title: chip + "の置き方",
      text: `${chip}で、出発点から${token.pos - player.origin}歩進みました。`,
    });
    break;
  }
  if (round === 1) {
    const order = moves(m).find((e) => e.move?.round === round && e.move.type === "buy" && e.move.items.length);
    if (order?.move?.type === "buy") {
      const at = order.seen,
        seat = m.table.ids.indexOf(order.id),
        who = { at, round, seat };
      const state = m.positions[at],
        budget = q.result(state.seats[seat]).coins;
      const cost = q.cost(state.board, order.move.items);
      examples.push(
        {
          ...who,
          scene: "pot",
          view: "table",
          lens: "award",
          mark: "judge",
          show: "judge",
          title: "買い物の予算",
          text: `判定マスの大きい数字を見ましょう。予算は${budget}です。`,
        },
        {
          ...who,
          scene: "lesson",
          view: "market",
          title: "今の予算で買える材料",
          text: "材料の中の数字は歩数です。右側に値段を書きました。",
        },
        {
          ...who,
          scene: "shop",
          view: "order",
          key: order.move.items.join(" "),
          title: "初めての買い物",
          text: `今回の買い物は合計${cost}です。余った予算は次の回に持ち越せません。`,
        },
      );
    }
  }
  return examples;
}

export function draft(m: Match, dir: string) {
  if (existsSync(dir + "/edit.json")) throw Error("既存の台本は上書きしません");
  const cast = Object.fromEntries(
    m.table.ids.map((id, i) => [
      id,
      { style: "方針を記入", hint: m.record.cast[id].profile, voice: [10007, 10004, 10002, 10000][i] },
    ]),
  );
  const shots: Shot[] = [
    {
      scene: "title",
      title: "クアックサルバー",
      round: 0,
      at: 0,
      chapter: "どんなゲーム？　まずは1回の流れ",
      text: "クアックサルバー。袋から材料を引いて、薬を作るゲームです。",
    },
    {
      scene: "lesson",
      at: 1,
      round: 0,
      view: "openBoard",
      region: "lamps",
      title: "勝利点を集めよう",
      text: "薬作りは全部で9回。合計の勝利点がいちばん多い人が優勝です。",
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "毎回やることは、この3つ",
      text: "自分の袋から材料を引く。点をもらう。新しい材料を買う。",
      figures: [
        { art: "bag", label: "引く" },
        { art: "star", label: "点をもらう", join: "→" },
        { art: "basket", label: "買う", join: "→" },
      ],
      reveal: [0, 0.4, 0.64],
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "数字の分だけ進む",
      text: "引いた材料の数字が、鍋を進む歩数です。たとえば、2なら2歩。",
      view: "demo",
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "強い材料を袋へ",
      text: "先まで進むほど、次の回から使える強い材料を買いやすくなります。",
      view: "into",
      figures: [{ art: "緑4" }],
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "白の合計は7まで安全",
      text: "ただし、白い材料の数字を足して、7までは安全です。6に1を足して7。",
      figures: [
        { art: "6", label: "いまの白" },
        { art: "白1", join: "＋" },
        { art: "7", join: "＝", label: "セーフ" },
      ],
      tone: "safe",
      reveal: [0, 0.56, 0.73],
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "8以上でバースト！",
      text: "6に白の2を足すと8です。これでバーストです。",
      figures: [
        { art: "6", label: "いまの白" },
        { art: "白2", join: "＋" },
        { art: "8", join: "＝", label: "バースト" },
      ],
      tone: "danger",
      reveal: [0, 0.14, 0.38],
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "安全に止めれば両方",
      text: "自分でストップすれば、点と買い物の両方をもらえます。",
      figures: [
        { art: "star", label: "勝利点" },
        { art: "wallet", label: "買い物", join: "と" },
      ],
      tone: "safe",
    },
    {
      scene: "lesson",
      at: 0,
      round: 0,
      title: "バーストしたら片方だけ",
      text: "バーストしたら、点を取るか、買い物をするか、どちらかを選びます。",
      figures: [
        { art: "star", label: "勝利点" },
        { art: "wallet", label: "買い物", join: "か" },
      ],
      tone: "danger",
    },
    ...m.table.ids.map((id, seat): Shot => ({
      scene: "cast",
      seat,
      at: 0,
      round: 0,
      title: cast[id].style,
      text: m.record.cast[id].name + "の作戦を紹介します。",
    })),
    {
      scene: "bag",
      at: 1,
      round: 1,
      title: "最初は全員、同じ9枚",
      text: "最初に配られる材料です。白が7枚、色つきが2枚です。",
    },
  ];
  for (const stats of summarize(m)) {
    const { round, start, card, closing } = stats;
    const title = q.fortuneNames[card];
    shots.push(
      {
        round,
        scene: "fortune",
        title,
        chapter: `第${round}回　${title}`,
        at: start,
        text: `第${round}回。今回の幸運カードは、${title}です。`,
      },
      ...roundExamples(m, stats, !shots.some((s) => s.view === "tails")),
      { round, scene: "ledger", title: "勝利点の変化", at: closing, text: `第${round}回の成績です。` },
      { round, scene: "bags", title: "袋の中身", at: closing, text: "袋の中身を見てみましょう。" },
    );
  }
  const at = m.positions.length - 1;
  shots.push(
    { scene: "result", title: "最終順位", round: 9, chapter: "勝負を分けた判断", at, text: "最終順位です。" },
    {
      scene: "credits",
      title: "クレジット",
      round: 9,
      at,
      text: "最後までご覧いただき、ありがとうございました。",
      pause: 3,
    },
  );
  writeFileSync(dir + "/edit.json", JSON.stringify({ cast, shots }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
}
