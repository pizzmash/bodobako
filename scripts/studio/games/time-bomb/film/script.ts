import assert from "node:assert/strict";
import { colorTable, isPiece, piecePalette, type Piece } from "../../../core/film/cast.js";
import { fps } from "../../../core/film/format.js";
import { timedCues } from "../../../core/film/subtitle.js";
import { prepareSpeech, type SpeechEngine } from "../../../core/film/voice.js";
import type { Reply } from "../match.js";
import type { Replay } from "../replay.js";
import { recipe, shown } from "./speech.js";

export const scenes = ["title","how","example","match","claims","police","bomber","lineup","cards","silent","pass","talk","choice","cut",
  "deal","evidence","secret","doubt","result","roles","credits"] as const;
export const examples = ["deck","hand","offer","choose","hit","pass","reply","miss","return","five","redeal","rounds"] as const;
export const music = ["ticktock","pressure","fuse","gambit","duel","reckoning","sunset","none"] as const;
export const hit = { card: .265, wood: .034, bell: .027, thud: .263, vote: .154, snip: .233, signal: .015, toast: .08 };
export type Effect = keyof typeof hit;
export type Song = typeof music[number];
export interface Shot {
  scene: typeof scenes[number];
  example?: typeof examples[number];
  turn: number;
  text: string;
  speaker?: Piece;
  source?: "publicSpeech" | "privateComment" | "review";
  answer?: number;
  focus?: Piece;
  address?: Piece;
  declared?: number[];  // 当該ラウンドでの同時申告。席順。「0」は申告なしを意味しない。
  visible?: number;
  partner?: Piece;
  title?: string;
  detail?: string;
  tag?: string;
  chapter?: string;
  position?: number;
  hide?: boolean;
  teaser?: boolean;
  relay?: boolean;
  flashback?: boolean;
  point?: number;
  music?: Song;
  effect?: Effect;
  speed?: number;
  reading?: string;
  hold?: number;
  lead?: number;
  pause?: number;
  suspense?: number;
  cutFrames?: number[];
}
export interface Clip extends Omit<Shot,"speaker"|"music"|"lead"|"position"> {
  gameNo?: 1 | 2; // 連戦のときだけ、台本の区切りから付ける。turn と position は各試合内の番号。
  speaker: Piece | "NARRATOR";
  position: number;
  to?: Piece;
  stage: string;
  mood: Reply["emotion"];
  start: number;
  frames: number;
  lead: number;
  voiceFrames: number;
  music: Song;
  audio: string;
  amplitude: number[];
  cues: ReturnType<typeof timedCues>;
  sounds: { effect: Effect; frame: number }[];
}

const normalized = (text: string) => shown(text).normalize("NFKC").replace(/[\s、。！？!?・…「」『』.,]/gu, "");
export function resolveShot(r: Replay, s: Shot) {
  assert(!("gameNo" in s), "試合番号は台本の区切りから設定します");
  assert(scenes.includes(s.scene) && r.positions[s.turn] && typeof s.text === "string", "場面・turn・字幕を確認してください");
  assert(!!s.speaker === !!s.source, "話者と出典を両方指定してください");
  if (s.scene === "example" || s.scene === "match") {
    assert(s.turn === 0 && !s.speaker && !s.teaser && !s.flashback, "説明図は実戦の引用と分けてください");
    if (s.scene === "example") assert(s.example && examples.includes(s.example), "遊び方の図を指定してください");
  }
  if (s.scene !== "example") assert(!s.example, "実戦に説明用の図を重ねられません");
  const round = r.rounds[s.turn-1];
  const reply = round?.replies.find(p => p.id === s.speaker);
  if (s.source) {
    assert(s.speaker && isPiece(s.speaker) && reply, "その局面での回答がありません");
    const original = s.source === "review" ? reply.review?.[s.answer!] : reply[s.source];
    assert(original && normalized(s.text) && normalized(original).includes(normalized(s.text)),
      "引用と記録が異なります #" + s.turn + " " + s.speaker + " " + s.text);
  }
  for (const id of [s.focus, s.partner]) if (id) assert(isPiece(id) && r.ids.includes(id));
  if (s.address) assert(s.source==="publicSpeech" && s.address!==s.speaker && isPiece(s.address) &&
    shown(s.text).includes(piecePalette[s.address].ja) && (!reply?.to || reply.to===s.address), "呼びかけ先を確認してください");
  if (s.scene === "claims") {
    const initial = round.stage === "respond" ? r.rounds[s.turn-2] : round;
    assert(initial.stage==="talk" && initial.replies.length===5 && s.declared?.length===5);
    for (const [i,count] of s.declared.entries()) {
      const text=initial.replies[i].publicSpeech?.normalize("NFKC").replaceAll("ゼロ","0")??"";
      const seat=r.positions[s.turn-(initial===round?1:2)].seats[i];
      const hand=seat.wires.filter(w=>!w.cut).length;
      // 「５枚ともし〜ん」は解除０枚の申告。手札の実際の中身を使って補わない。
      const blank=["全部し","全てし",hand+"枚ともし"].some(prefix=>
        ["〜","~","ー"].some(mark=>text.includes(prefix+mark+"ん")));
      assert(initial.replies[i].id===seat.id && Number.isInteger(count) && count>=0 && count<=hand &&
        (blank ? count===0 : text.includes(String(count))),
        "申告した枚数と発言を照合してください "+initial.replies[i].id);
    }
    assert(!s.visible || (Number.isInteger(s.visible) && s.visible>=1 && s.visible<=5));
  }
  if (s.partner) assert(s.partner !== (s.focus ?? s.speaker), "相手の席が同じです");
  const pre = s.source || s.scene === "choice";
  const position = s.position ?? s.turn - (pre ? 1 : 0);
  assert(r.positions[position] && position <= s.turn - (pre ? 1 : 0), "未来の局面は表示できません");
  const b = r.positions[position].board;
  if (s.scene === "choice" || s.scene === "cut" || s.scene === "pass") {
    assert(round?.step?.move.type === "cut", "切断が記録された回答番号を指定してください");
    const c = r.positions[s.turn].board.history.at(-1)!;
    if (s.scene === "choice") assert(position === s.turn-1 && (!s.speaker || s.speaker === c.cutterId));
    else assert(!s.source && position === s.turn && !s.teaser, "判定は切断後の記録だけを使ってください");
    if (s.scene === "pass") assert(!b.outcome && b.cutterId === c.targetId);
  }
  if (s.scene === "deal") assert(b.cutsThisRound === 0 && !b.outcome);
  if (s.scene === "secret") assert(s.focus ?? s.speaker, "内訳を示す席を指定してください");
  if (s.scene === "roles" || s.scene === "result") assert(b.outcome, "終局前の正体公開です");
  if (s.scene === "talk" || s.scene === "cards") assert(s.focus ?? s.speaker);
  if (s.scene === "evidence") assert(s.focus && s.partner);
  if (s.relay) assert(s.scene === "evidence" && !s.detail, "ニッパーの往復図には説明文を重ねません");
  if (s.scene === "doubt") assert(s.focus);
  if (s.point !== undefined) assert(s.point >= 0 && s.point < s.text.split("|").length);
  if (s.reading !== undefined) assert(!!s.text === !!s.reading.trim());
  return { position, reply, stage: round?.stage ?? "start" };
}

export const snipFrame = (s: Pick<Shot,"suspense">) => Math.round((s.suspense ?? .72) * fps);
export const revealFrame = (s: Pick<Shot,"suspense">) => snipFrame(s) + 10;

// ラウンド最後の切断では、決着を見せる間は旧ラウンド。配り直しから新ラウンド。
export function displayedRound(r: Replay, c: Pick<Clip,"scene"|"turn"|"position">) {
  return r.positions[c.scene === "cut" ? c.turn-1 : c.position].board.round;
}

export function handNumber(r: Replay, c: Pick<Clip,"scene"|"turn">) {
  if(c.scene !== "choice" && c.scene !== "cut") return;
  return r.positions[c.turn-1].board.cutsThisRound + 1;
}

export function timing(r: Replay, s: Shot) {
  const sounds: Clip["sounds"] = [];
  const fx = (effect: Effect, frame: number) => sounds.push({ effect, frame });
  let lead = 3, min = 0;
  if (s.scene === "how") {
    const snip = s.suspense === undefined ? 52 : snipFrame(s);
    assert(snip >= 36, "説明のニッパーがカードに届くまで待ってください");
    fx("snip", snip);
    min = snip + 22;
  }
  if (s.scene === "example") {
    if (s.example === "hit" || s.example === "miss") {
      assert(snipFrame(s) >= 12);
      fx("snip",snipFrame(s));
      if(s.example === "hit") fx("signal",revealFrame(s)+1);
      min = revealFrame(s)+32;
      lead = revealFrame(s)+6;
    }
    if (s.example === "pass" || s.example === "return") { fx("wood",27); min=41; }
    if (s.example === "redeal") { fx("card",12); min=48; }
  }
  if (s.scene === "cut") {
    const card = r.positions[s.turn].board.history.at(-1)!.wire;
    const reveal = revealFrame(s);
    assert(snipFrame(s) >= 12, "切るまでの時間が短すぎます");
    fx("snip", snipFrame(s));
    if (card !== "silent") fx(card === "defuse" ? "signal" : "thud", reveal + 1);
    min = reveal + (card === "silent" ? 31 : 42);
    lead = reveal + 8;
  }
  if (s.scene === "pass") { fx("wood", 23); min = 41; }
  if (s.scene === "deal") { fx("card", 11); min = 45; }
  if (s.scene === "roles" && !s.hide) { fx("card", 12); min = 60; lead = 16; }
  if (s.source === "privateComment") lead = 7;
  if (s.effect) fx(s.effect, 6);
  if (s.lead !== undefined) lead = Math.round(s.lead * fps);
  if ((s.scene === "cut" || s.example === "hit" || s.example === "miss") && s.text)
    assert(lead >= revealFrame(s), "切断結果を先に読んでいます");
  return { lead, min, sounds };
}

export async function timeline(r: Replay, edit: Shot[], engine: SpeechEngine, cache = ".studio/voice") {
  assert(colorTable(r.ids) && edit.length);
  const clips: Clip[] = [];
  let start = 0;
  for (const [i,s] of edit.entries()) {
    const { position, reply, stage } = resolveShot(r,s);
    const { lead, min, sounds } = timing(r,s);
    const mood = reply?.emotion;
    const { audio, amplitude } = await prepareSpeech(engine, cache, recipe(s,mood));
    const frames = Math.max(min, Math.round((s.hold ?? 0)*fps),
      lead + amplitude.length + Math.round((s.pause ?? (s.source ? .22 : .29))*fps));
    const song = s.music ?? clips.at(-1)?.music ?? "ticktock";
    assert(music.includes(song) && Number.isInteger(frames) && frames > 0 && lead >= 0 && frames >= lead + amplitude.length);
    assert(sounds.every(a => Object.hasOwn(hit, a.effect) && a.frame >= 0 && a.frame < frames));
    const cues = timedCues(s.text, lead, amplitude, s.cutFrames);
    clips.push({ ...s, position, stage, speaker: s.speaker ?? "NARRATOR",
      to: s.source === "publicSpeech" ? s.address ?? reply?.to as Piece | undefined : undefined,
      start, frames, lead, mood, voiceFrames: amplitude.length, music: song, audio, amplitude, sounds, cues });
    start += frames;
    if ((i+1)%15 === 0) console.log(i+1, "/", edit.length, (start/fps).toFixed(1), "秒");
  }
  return clips;
}

// 本編では切断結果を記録順に一度ずつ開く。特定の人物の回想と予告は別に検査。
export function coverage(r: Replay, edit: Shot[]) {
  let opened = 0, outcome = false, revealed = false;
  const quotes = new Set<string>();
  const cuts: number[] = [];
  for (const [i,s] of edit.entries()) {
    const { position } = resolveShot(r,s);
    if (s.teaser) {
      assert(!opened && !outcome && !["roles","result","secret","cut"].includes(s.scene));
      continue;
    }
    if (s.scene === "cut" && !s.flashback) {
      assert.equal(s.turn, r.cuts[opened++], "切断の順序が違います #" + i);
      cuts.push(i);
    }
    assert(r.positions[position].board.history.length <= opened, "未公開の結果が含まれています #" + i);
    if (s.scene === "result") {
      assert.equal(opened, r.cuts.length);
      outcome = true;
    }
    if (s.scene === "roles" && !s.hide) {
      assert(outcome, "勝敗の前に正体を公開しています");
      revealed = true;
    }
    if (s.source === "publicSpeech" && r.rounds[s.turn-1].stage !== "salon") quotes.add(s.speaker!);
    if (r.rounds[s.turn-1]?.stage === "salon" || s.source === "review") assert(revealed, "正体公開前に感想戦を始めています");
  }
  assert.equal(opened, r.cuts.length, "省略した切断があります");
  assert(outcome && revealed && r.ids.every(id => quotes.has(id)), "5席の発言と勝敗・正体発表を確認してください");
  return { cuts, speakers: [...quotes], outcome, revealed };
}
