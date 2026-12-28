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
const views = ["spiral", "rounds", "demo", "demo4", "into", "pot", "spot", "walk", "pair"] as const;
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
// 動画に取り込む実画面は鍋だけ。買い物と選択肢は記録と図解から構成する。
export function framesFor(_p: Production, s: Shot): Frame[] {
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
    if (framesFor({ m, stats, edit }, s).length && (s.figures || s.risk || s.trail))
      fail("実際の鍋と、図解や連続した手は別のカットにしてください");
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

// 別の収録では章と時点を再生成し、本人の言葉や解説は必ず編集者が選ぶ。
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
      at: 0,
      round: 0,
      title: "勝利点を集めよう",
      text: "薬作りは全部で9回。合計の勝利点がいちばん多い人が優勝です。",
      figures: [{ art: "star", label: "勝利点" }],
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
    ...m.table.ids.map(
      (id, seat): Shot => ({
        scene: "cast",
        seat,
        at: 0,
        round: 0,
        title: cast[id].style,
        text: m.record.cast[id].name + "の作戦を紹介します。",
      }),
    ),
    {
      scene: "bag",
      at: 1,
      round: 1,
      title: "最初は全員、同じ9枚",
      text: "最初に配られる材料です。白が7枚、色つきが2枚です。",
    },
  ];
  for (const { round, start, card, closing } of summarize(m)) {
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
