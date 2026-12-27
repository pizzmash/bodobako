import type { HellapagosKind } from "../../../../../packages/shared/src/games/hellapagos/cards.js";
import type { Decision } from "../match.js";
import type { Replay } from "../replay.js";
import type { Prop } from "./piece.js";

import { fps } from "../../../core/film/format.js";
export { fps };
export const votesPerSecond = 2.3;
export const ballDelay = .15;
export const fallTime = .38;
// 選択肢を読むための時間。絵と効果音は同じ起点にそろえる。
export const choiceDelay = (c: Shot) => c.chooseAt ?? .49;
export const revealAfter = (n: number) => n ? fallTime + ballDelay*(n-1) + .16 : .35;
export const muzzleTime = 19 / fps;
export const crystalDelay = 36 / fps;
export const actors = ["VEGA", "SIRIUS", "ALTAIR", "RIGEL", "SPICA"] as const;
export const pieces = ["RED", "BLUE", "YELLOW", "GREEN", "PURPLE"] as const;
export type Piece = typeof pieces[number];
export const isPiece = (id: string): id is Piece => pieces.includes(id as Piece);
export const colorTable = (ids: string[]) => ids.length === pieces.length && pieces.every(id => ids.includes(id));
export type Actor = typeof actors[number] | Piece;
export const palette: Record<Actor, { ja: string; color: string; dark: string }> = {
  VEGA: { ja: "ベガ", color: "#ff98b8", dark: "#ac274e" },
  SIRIUS: { ja: "シリウス", color: "#c39bff", dark: "#59269e" },
  ALTAIR: { ja: "アルタイル", color: "#ffab49", dark: "#c04913" },
  RIGEL: { ja: "リゲル", color: "#6bc3ff", dark: "#1453a0" },
  SPICA: { ja: "スピカ", color: "#79e4a4", dark: "#087351" },
  RED: { ja: "赤", color: "#ff5b56", dark: "#af2040" },
  BLUE: { ja: "青", color: "#54baff", dark: "#1a62c8" },
  YELLOW: { ja: "黄", color: "#ffda43", dark: "#ed8f13" },
  GREEN: { ja: "緑", color: "#56df97", dark: "#069060" },
  PURPLE: { ja: "紫", color: "#bb8bff", dark: "#7341b7" },
};
export const scenes = ["title", "cast", "profile", "rule", "day", "table", "duet", "aside", "action",
  "vote", "exit", "result", "stats", "trust", "interview", "ending", "credits", "hook", "board",
  "ledger", "history", "roll", "card", "harbor", "polls", "memento", "inventory", "supply", "shoot", "exchange",
  "armory", "compare", "roundup", "rescue", "spoils", "collision", "ammunition", "pledge", "recall"] as const;
export const illustrations = ["RIBBON", "KEY", "LEAVES"] as const;
export type Scene = typeof scenes[number];
export type Music = "island" | "huddle" | "duel" | "reckoning" | "tide" | "tension" | "sunset" | "surf" | "none";
export type Effect = "splash" | "wood" | "card" | "vote" | "bell" | "thud" | "wind" | "surf" | "toast" | "report" | "none";
export type Mood = NonNullable<Decision["emotion"]>;

export interface Shot {
  scene: Scene;
  event: number;
  focus?: string;
  partner?: string;
  image?: typeof illustrations[number];
  title?: string;
  detail?: string;
  label?: string;
  items?: string[];
  page?: number;
  chapter?: string;
  source?: "publicSpeech" | "privateComment" | "review";
  together?: number;
  // 公開の席で誰に話しかけたか。空なら卓全体。話題の人とは区別する。
  to?: Piece[];
  // 同じ巡の公開発言から採用したもの。見せる順番は応答順を意味しない。
  simultaneous?: number[];
  topicCard?: HellapagosKind;
  // 発言者に限らず、話題になった札をその時点で持つ人。cue は０から数えた字幕。
  holdings?: { id: Piece; kind: HellapagosKind; cue?: number }[];
  prop?: Prop;
  // 実際の譲渡のイベント番号。銃弾の受け取りを発言と合わせて振り返る。
  received?: number[];
  pledges?: {event:number; text:string; to:Piece; spare:Piece[]}[];
  recall?: {share:number; thanks:number; found:number; shot:number};
  // ２人で１席を作ったときの、最初と最後の伐採。感想戦と当日の両方で使える。
  jointRaft?: [number, number];
  echo?: { event: number; text: string };
  statement?: { event: number; text: string; fact: "hand" | "vote" | "play" };
  resource?: "food" | "water" | "rafts";
  change?: { event: number; target: string; label: string; earlier?: number };
  reviewIndex?: number;
  text: string;
  breakAfter?: string;
  // 声は連続で使い、長い台詞のみ、収録音声の間で表示を切り替える。
  // after は文頭からの累積、frame は音声冒頭からのフレーム数。
  captionCuts?: { after: string; frame: number }[];
  // 最初の一言が終わるまで、選んだ行動の見出しを伏せる。
  delayTitle?: boolean;
  reading?: string;
  music?: Music;
  effect?: Effect;
  mood?: Mood;
  hold?: number;
  chooseAt?: number;
  openAt?: number;
  // 先に選ぶ場面や開票を見せ、結果を含む解説・字幕は同じ時刻に解禁する。
  narrateAt?: number | "result";
  prompt?: string;
  // 同日の連続した水汲みを１つの画面で追う。個別の手番と局面は保つ。
  run?: number[];
  flipAt?: number;
  highlights?: { id: string; kind: HellapagosKind; at: number }[];
  pause?: number;
  transition?: boolean;
  // 実際の記録から抽出するルール解説の主題。
  rule?: "goal" | "action" | "ration" | "storm" | "wood" | "ballot" | "personal" | "gun" | "custom" |
    "cost" | "minimum" | "shortfall" | "cards" | "simultaneous" | "lastChoice" | "gifts" |
    "escape" | "seats" | "deadline" | "jobs" | "pocket" | "firearm" | "portions" | "provisions" | "scarcity" | "stock" | "risk" | "armor" | "surplus" | "mill" | "costs" | "basket" | "origin" | "bridge" | "dirty" | "bottle";
}

export interface Clip extends Shot {
  speaker: Actor | "NARRATOR";
  second?: { speaker: Actor; audio: string };
  music: Music;
  audio: string;
  start: number;
  frames: number;
  lead: number;
  voiceFrames: number;
  amplitude: number[];
}

// 発声を含むフレームだけを焼き込みと SRT の両方に使う。終了フレームは含めない。
export function captionWindow(c: Clip) {
  if (!c.text || !c.voiceFrames) return;
  return { begin: c.lead, end: Math.min(c.frames, c.lead + c.voiceFrames) };
}

export function captionCues(c: Clip) {
  const window = captionWindow(c);
  if (!window) return [];
  if (!c.captionCuts?.length) return [{ ...window, lines: captionLines(c) }];
  const result = [];
  let offset = 0, begin = window.begin;
  for (const { after, frame } of [...c.captionCuts, { after: c.text, frame: c.voiceFrames }]) {
    const end = c.lead + frame;
    if (!Number.isInteger(frame) || !c.text.startsWith(after) || after.length <= offset ||
        end > window.end || end - begin < fps / 2)
      throw Error("声の区切りと字幕の範囲を確認してください " + c.event);
    const part = c.text.slice(offset, after.length).trim();
    if(!part) throw Error("空白だけの字幕は使えません " + c.event);
    result.push({ begin, end, lines: subtitleLines(part) });
    begin = end;
    offset = after.length;
  }
  return result;
}

export function actor(id: string) {
  // ダミー局面の固定名は試写でのみ使用。
  const mapped = actors[["A", "B", "C", "D", "E"].indexOf(id)] ?? id;
  if (!isPiece(mapped) && !actors.some(a => a === mapped)) throw Error("配役がありません " + id);
  return mapped as Actor;
}

export const ja = (id: string) => palette[actor(id)].ja;

// 映像・解説・試写ページが同じフレームを基準にする。小数の丸めで１コマ先行させない。
export function resultFrame(r: Replay, c: Shot) {
  const e=r.timeline[c.event];
  if(e?.move?.type!=="act" || (c.scene!=="action" && c.scene!=="roll"))
    throw Error("手番の結果を指定してください " + c.event);
  const n=r.positions[e.position].state.board.actionResult?.balls.length ?? 0;
  return Math.ceil((choiceDelay(c)+revealAfter(n))*fps - 1e-7);
}

export function runInfo(r: Replay,c: Shot) {
  const list=c.run;
  if(!list)return;
  const start=r.timeline[list[0]], end=r.timeline[list.at(-1)!];
  const index=list.indexOf(c.event);
  const events=r.timeline.slice(list[0],list.at(-1)!+1).flatMap((e,i)=>e.move?.type==="act"?[i+list[0]]:[]);
  if(c.scene!=="action" || index<0 || list.length<2 || list.length!==events.length ||
      list.some((event,i)=>{
        const e=r.timeline[event];
        return event!==events[i] || e?.move?.type!=="act" || e.move.action!=="water" ||
          r.positions[e.position].state.board.day!==r.positions[start.position].state.board.day;
      }) || new Set(list.map(i=>r.timeline[i].id)).size!==list.length ||
      r.timeline.slice(list[0],list.at(-1)!+1).some(e=>e.move && e.move.type!=="act" &&
        r.positions[e.position-1].state.board.water!==r.positions[e.position].state.board.water))
    throw Error("同じ日に連続した水汲みを指定してください " + c.event);
  return {index,start:start.position-1,end:end.position};
}

export function gifts(r:Replay,c:Shot){
  const e=r.timeline[c.event];
  return c.received?.map(event=>{
    const gift=r.timeline[event],move=gift?.move;
    if(!gift?.id || !e?.id || move?.type!=="give" || r.ids[move.target]!==e.id ||
      c.source!=="publicSpeech" || gift.position>e.position || event>c.event || !c.to?.includes(gift.id as Piece) ||
      move.keys.length!==1 || new Set(c.received).size!==c.received?.length)
      throw Error("発言者が受け取った１枚を指定してください "+event);
    const from=r.ids.indexOf(gift.id);
    const card=r.positions[gift.position-1].state.hands[from].find(k=>k.key===move.keys[0]);
    if(!card || !r.positions[gift.position].state.hands[move.target].some(k=>k.serial===card.serial))
      throw Error("譲渡された札の移動を追えません "+event);
    return {from:gift.id,to:e.id,kind:card.kind};
  });
}
const names = new RegExp("\\b(" + [...actors, ...pieces].join("|") + ")\\b", "g");
export const display = (s: string) => s.replace(names, id => ja(id));

// 水晶玉の持ち主は通常の開票の後に投票する。前の票を再開票しない。
export function lastVoter(r: Replay, event: number) {
  const e = r.timeline[event];
  if (e?.move?.type !== "vote") return;
  const pre = r.positions[e.position-1].state.board;
  const b = r.positions[e.position].state.board;
  if (pre.phase !== "crystal" || !pre.ballot || pre.ballot.crystal === null || !b.ballot) return;
  const id = pre.ballot.crystal;
  if (r.ids[id] !== e.id || pre.round !== b.round || pre.ballot.revealed[id] !== undefined ||
      b.ballot.submitted.at(-1) !== id || b.ballot.revealed[id] !== e.move.target)
    throw Error("水晶玉の投票と開票記録が異なります " + event);
  return id;
}

// 見出しで扱う1回の変化と、全期間を通じた初回・直近の値を混同しない。
export function trustChange(replay: Replay, shot: Shot) {
  if (!shot.change) return;
  const { event, target, label, earlier } = shot.change;
  const e = replay.timeline[event];
  const after = e?.reply?.trust?.[target];
  if (shot.scene !== "history" || !shot.focus || e?.id !== shot.focus ||
      event > shot.event || !label.trim() || after === undefined)
    throw Error("本人が申告した信頼度を指定してください " + event);
  const before = replay.timeline[event - 1]?.trust[shot.focus]?.[target];
  if (before === undefined || before === after) throw Error("変化の前後を確認できません " + event);
  const point={ label, target, turn: e.turn, before, after };
  if(earlier===undefined)return point;
  const old=replay.timeline[earlier];
  const value=old?.reply?.trust?.[target];
  if(earlier>=event-1||old?.id!==shot.focus||value===undefined)
    throw Error("同じ人が過去につけた点数を指定してください "+earlier);
  return {...point,earlier:{value,day:replay.positions[old.position].state.board.day}};
}

export function raftBuilders(replay: Replay, shot: Shot) {
  if (!shot.jointRaft) return;
  const [start, end] = shot.jointRaft;
  const actions = [replay.timeline[start], replay.timeline[end]];
  const speaker = replay.timeline[shot.event]?.id;
  if (shot.scene !== "duet" || shot.source !== "publicSpeech" || !(start < end && end <= shot.event) ||
      actions.some(a => !a?.id || a.move?.type !== "act" || a.move.action !== "chop") ||
      actions[0].id === actions[1].id || !actions.some(a=>a.id === speaker))
    throw Error("一緒に木を切った２人の記録を指定してください");
  const boards = actions.map(a => replay.positions[a.position].state.board);
  const previous = actions.map(a => replay.positions[a.position-1].state.board);
  const ids = replay.ids.filter(id => actions.some(a => a.id === id));
  if (ids.length !== 2 || shot.to?.some(id=>!ids.includes(id)) ||
      boards.some((b,i) => b.actionResult?.action !== "chop" ||
        replay.ids[b.actionResult.actor] !== actions[i].id ||
        previous[i].wood + b.actionResult.gain !== b.wood + 6*i) ||
      boards[0].day !== boards[1].day || previous[0].wood !== 0 || boards[1].wood !== 0 ||
      boards[0].wood <= 0 || previous[1].wood !== boards[0].wood ||
      boards[0].rafts !== previous[0].rafts || previous[1].rafts !== boards[0].rafts ||
      boards[1].rafts !== boards[0].rafts + 1)
    throw Error("２人でいかだの１席を完成させた記録がありません");
  return { ids, day: boards[1].day, seats: boards[1].rafts };
}

export function sourceText(replay: Replay, shot: Shot) {
  const e = replay.timeline[shot.event];
  if (!e) throw Error(`イベント #${shot.event} がありません`);
  if (!scenes.includes(shot.scene)) throw Error("画面名が不正です " + shot.scene);
  if (shot.captionCuts && (!colorTable(replay.ids) || !shot.text || shot.breakAfter || !shot.captionCuts.length))
    throw Error("字幕の切り替えは色駒の発声に指定し、固定改行と併用しないでください " + shot.event);
  if (shot.delayTitle && (!shot.title || shot.scene!=="duet" || !shot.captionCuts?.length))
    throw Error("会話の見出しと字幕の切り替えを指定してください " + shot.event);
  if (shot.scene === "hook" && shot.topicCard === "bullet" && !shot.prop) {
    const holder = shot.to?.[0];
    if (shot.source !== "publicSpeech" || !holder || shot.to?.length !== 1 || shot.together !== undefined ||
        !shot.text.includes("弾") || !replay.positions[e.position].state.hands[replay.ids.indexOf(holder)]?.some(k=>k.kind==="bullet"))
      throw Error("弾を求めた相手とその時点の手札を確認してください " + shot.event);
  }
  if (shot.prop) {
    const state=replay.positions[e.position].state;
    if (!["hook","duet"].includes(shot.scene) || shot.source!=="publicSpeech" || !e.id || !isPiece(e.id) ||
        !(shot.prop==="rod" ? shot.text.includes("釣") :
          shot.prop==="pistol" && state.hands[replay.ids.indexOf(e.id)].some(k=>k.kind==="gun")))
      throw Error("予告の小道具と引用を確認してください "+shot.event);
  }
  if (shot.to || shot.simultaneous) {
    const to = shot.to;
    if (shot.source !== "publicSpeech" || !colorTable(replay.ids) || !to ||
        new Set(to).size !== to.length || to.some(id=>!replay.ids.includes(id) || id===e.id ||
          id===replay.timeline[shot.together ?? -1]?.id) ||
        shot.partner && shot.together===undefined && (to.length!==1 || to[0]!==shot.partner))
      throw Error("公開発言の宛先を確認してください " + shot.event);
    const group = shot.simultaneous;
    if (group && (group.length<2 || !group.includes(shot.event) ||
        new Set(group.map(i=>replay.timeline[i]?.id)).size !== group.length ||
        group.some(i=>{
          const other=replay.timeline[i];
          return other?.turn!==e.turn || other.stage!==e.stage || !other.reply?.publicSpeech;
        }))) throw Error("同時の発言は同じ巡の別々の人を指定してください " + shot.event);
  }
  if (shot.chooseAt !== undefined && (!colorTable(replay.ids) ||
      (shot.scene !== "roll" && shot.scene !== "action") || e.move?.type !== "act" ||
      !Number.isFinite(shot.chooseAt) || shot.chooseAt < .15))
    throw Error("手番の選択時刻を確認してください " + shot.event);
  if(shot.narrateAt!==undefined){
    if(shot.source || !colorTable(replay.ids) || shot.effect==="report" ||
        shot.narrateAt!=="result" && (!Number.isFinite(shot.narrateAt)||shot.narrateAt<0))
      throw Error("解説の開始時刻を確認してください "+shot.event);
    if(shot.narrateAt==="result")resultFrame(replay,shot);
  }
  if(shot.run)runInfo(replay,shot);
  if(shot.openAt!==undefined && (!Number.isFinite(shot.openAt)||shot.openAt<0||
      !colorTable(replay.ids)||shot.scene!=="vote"||shot.label!=="一斉開票"||e.move?.type!=="vote"||
      lastVoter(replay,shot.event)!==undefined))throw Error("最初の開票の開始時刻を確認してください "+shot.event);
  if(shot.received)gifts(replay,shot);
  if((shot.scene==="pledge")!==!!shot.pledges || (shot.scene==="recall")!==!!shot.recall)
    throw Error("回想の出典を指定してください "+shot.event);
  if(shot.pledges){
    if(shot.pledges.length!==2||new Set(shot.pledges.map(a=>a.to)).size!==2 || !shot.focus||
        shot.pledges.some(({event,text,to,spare})=>{
          const speech=replay.timeline[event];
          return event>shot.event||speech?.id!==shot.focus||!text||!speech.reply?.publicSpeech?.includes(text)||
            !speech.reply.publicSpeech.includes(ja(to))||spare.length!==2||new Set(spare).size!==spare.length||
            spare.some(id=>!replay.ids.includes(id)||id===shot.focus||!text.includes(ja(id)));
        }))throw Error("同じ人が口にした２つの約束を指定してください "+shot.event);
  }
  if (shot.flipAt !== undefined && (!colorTable(replay.ids) || shot.scene !== "exchange" ||
      e.move?.type !== "give" || e.move.keys.length !== 1 || !Number.isFinite(shot.flipAt) || shot.flipAt < .3))
    throw Error("１枚の譲渡で札を開く時刻を確認してください " + shot.event);
  if (shot.highlights) {
    let last=-1;
    for (const {id,kind,at} of shot.highlights) {
      const hand=replay.positions[e.position].state.hands[replay.ids.indexOf(id)];
      // すでに持っている同種の札は最初から表向きに並べられる。裏から開く演出は１枚ずつ。
      const faceUp=shot.page===1 && at===0;
      const copies=shot.page===1 ? shot.highlights.filter(h=>h.id===id && h.kind===kind).length : 1;
      const available=hand?.filter(c=>c.kind===kind).length ?? 0;
      if (shot.scene!=="inventory" || !colorTable(replay.ids) || copies>available || !Number.isFinite(at) ||
          at<0 || at<last || (at===last && !faceUp)) throw Error("強調する手札と順序を確認してください " + shot.event);
      last=at;
    }
  }
  if (shot.scene === "inventory" && shot.page === 2) {
    const mark = shot.highlights?.[0];
    const seat = mark ? replay.ids.indexOf(mark.id) : -1;
    const hand = replay.positions[e.position].state.hands[seat];
    const dealt = replay.positions[0].state.hands[seat];
    if (shot.highlights?.length !== 1 || hand?.length !== 4 ||
        !hand.every((card,i)=>card.serial === dealt[i]?.serial && card.kind === dealt[i].kind))
      throw Error("最初に配られた４枚と注目する１枚を確認してください " + shot.event);
  }
  if (shot.scene === "inventory" && shot.page === 3) {
    const marks=shot.highlights;
    const hand=marks?.length && replay.positions[e.position].state.hands[replay.ids.indexOf(marks[0].id)];
    if (!hand || hand.length>8 || !marks?.every(m=>m.id===marks[0].id))
      throw Error("手元を映す人と手札を確認してください " + shot.event);
  }
  if (shot.holdings) {
    const cards=shot.holdings;
    // 手札の出番まで見出しを先に置ける。同時に表示する指定は受け付けない。
    const usesTitle=shot.title && (shot.delayTitle ? cards.some(k=>k.cue) : !cards[0]?.cue);
    if (shot.scene!=="duet" || !colorTable(replay.ids) || usesTitle || shot.topicCard || shot.prop ||
        !cards.length || cards.some(({id,kind,cue=0},i)=>{
          const hand=replay.positions[e.position].state.hands[replay.ids.indexOf(id)];
          const beat=cards.filter(k=>(k.cue??0)===cue);
          return !hand?.some(k=>k.kind===kind) || !Number.isInteger(cue) || cue<0 || cue>(shot.captionCuts?.length??0) ||
            (i>0 && (cards[i-1].cue??0)>cue) || beat.filter(k=>k.id===id && k.kind===kind).length>1 ||
            beat.length>3 || (beat.length===3 && !beat.every(k=>k.id===id));
        })) throw Error("会話で映す手札の持ち主と表示時刻を確認してください " + shot.event);
  }
  if (shot.scene==="trust" && shot.partner && (!shot.focus || e.trust[shot.focus]?.[shot.partner]===undefined))
    throw Error("強調する２人の信頼度の申告がありません " + shot.event);
  if ((shot.scene === "compare") !== !!shot.statement) throw Error("発言を対比する画面を指定してください " + shot.event);
  if (shot.change) trustChange(replay, shot);
  if (shot.jointRaft) raftBuilders(replay, shot);
  if (shot.scene === "memento") {
    if (!shot.image || !illustrations.includes(shot.image) || shot.source !== "publicSpeech")
      throw Error("挿絵には実際の公開発言と対応する画像を指定してください " + shot.event);
  } else if (shot.image !== undefined) throw Error("挿絵の指定先を確認してください " + shot.event);
  if ((shot.scene === "ledger" || shot.scene === "polls") && !replay.positions[e.position].state.board.outcome)
    throw Error("最終集計は終局後に表示してください");
  if ((shot.source === "privateComment") !== (shot.scene === "aside") ||
      (shot.source === "review") !== (shot.scene === "interview"))
    throw Error(`公開範囲と画面が一致しません #${shot.event}`);
  if (colorTable(replay.ids) && shot.source==="review" && shot.reviewIndex===1 && shot.partner &&
      (!replay.ids.includes(shot.partner) || e.id===shot.partner || !shot.text.startsWith(ja(shot.partner))))
    throw Error("信じた相手の名前から始まる回答を指定してください " + shot.event);
  if (shot.echo) {
    const other = replay.timeline[shot.echo.event];
    if (shot.scene !== "aside" || !shot.echo.text || shot.echo.event > shot.event ||
        other?.id !== e.id || !other?.reply?.publicSpeech?.includes(shot.echo.text))
      throw Error("本人の公開発言と一致しません " + shot.event);
  }
  if (shot.together !== undefined) {
    const other = replay.timeline[shot.together];
    if (shot.source !== "publicSpeech" || shot.scene !== "duet" || shot.partner !== other?.id ||
        !other?.id || other.id === e.id || other.turn !== e.turn || other.position !== e.position ||
        other.stage !== e.stage || !other.reply?.publicSpeech?.includes(shot.text))
      throw Error("同じ巡の二人の公開発言と一致しません " + shot.event);
  }
  if (!shot.source) return;
  const text = shot.source === "review" ? e.reply?.review?.[shot.reviewIndex ?? 0] : e.reply?.[shot.source];
  if (!text || !e.id || !shot.text || !text.includes(shot.text) || (shot.focus && shot.focus !== e.id))
    throw Error(`イベント #${shot.event} と引用が一致しません ${shot.text}`);
  return actor(e.id);
}

export function subtitleLines(raw: string, maxUnits = 23) {
  const line = display(raw);
  const units = (s: string) => [...s].reduce((n, c) => n + (/[a-z0-9A-Z.,!? ]/.test(c) ? 0.55 : 1), 0);
  if (units(line) <= maxUnits) return [line];
  const glyphs = [...line];
  let best = Infinity, split = 0;
  for (let i = 1; i < glyphs.length; i++) {
    const a = glyphs.slice(0, i).join(""), b = glyphs.slice(i).join("");
    const cost = Math.abs(units(a) - units(b)) - (/[。！？、」]/.test(glyphs[i - 1]) ? 8 :
      /[がをにではとものらてよねた]/.test(glyphs[i - 1]) ? 3 : 0) +
      (/^[ぁぃぅぇぉゃゅょっ、。！？ー…」』）]/.test(b) || /[「『（っ]$/.test(a) ? 50 : 0) +
      (/(?:し|い|だっ|き|み|り|え|れ|かっ|てい|って|まし)$/.test(a) && /^(?:た|て|ない|たい|ます|る|った)/.test(b) ? 12 : 0) +
      (/[0-9０-９]$/.test(a) && /^[0-9０-９本枚人個回日票匹点]/.test(b) ? 17 : 0) +
      (/[一-龠]$/.test(a) && /^[一-龠]/.test(b) ? 5 : 0);
    if (cost < best) { best = cost; split = i; }
  }
  return [glyphs.slice(0, split).join(""), glyphs.slice(split).join("")];
}

export function captionLines(shot: Pick<Shot, "text" | "breakAfter">) {
  if (!shot.breakAfter) return subtitleLines(shot.text);
  if (!shot.text.startsWith(shot.breakAfter) || shot.text === shot.breakAfter)
    throw Error("改行前の文字列を確認してください " + shot.breakAfter);
  return [display(shot.breakAfter), display(shot.text.slice(shot.breakAfter.length))];
}
