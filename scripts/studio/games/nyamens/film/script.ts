import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { colorTable, isPiece, pieceVoices, type Piece } from "../../../core/film/cast.js";
import { fps, rate } from "../../../core/film/format.js";
import { splitSubtitle } from "../../../core/film/subtitle.js";
import { prepareSpeech, type SpeechEngine } from "../../../core/film/voice.js";
import { game, valid, type Move, type State } from "../game.js";
import type { Reply } from "../match.js";
import type { Replay } from "../replay.js";
import { name } from "./art.js";
import { checkView, substitute, type ViewShot } from "./view.js";

export const scenes = ["title", "goal", "order", "seats", "pair", "close", "hand", "roll", "open",
  "board", "place", "queue", "event", "swap", "reserve", "risk", "case", "ballot", "roles", "result", "credits",
  "lesson", "lineup", "intent", "submit", "mix", "draw", "route", "impact", "suspects", "duo","choice","eventChoice",
  "spread", "history", "fork", "accusations"] as const;
export type Scene = typeof scenes[number];
export const effects = ["dice","lock","card","wood","thud","vote","bell","toast"] as const;
export type Effect = typeof effects[number];
export const songs = ["workshop","huddle","tide","duel","tension","reckoning","sunset","none"] as const;
export type Song = typeof songs[number];
export interface Shot extends ViewShot {
  scene: Scene;
  turn: number;              // 操作後の局面。0 が配札。引用はその回答直前を使う。
  text: string;              // | は声を切らずに字幕を送る場所。改行で明示改行。
  speaker?: Piece;
  source?: "publicSpeech" | "privateComment" | "review";
  answer?: number;
  position?: number;         // 解説や取材で過去の局面を指す場合のみ
  lead?: number;             // 音声までの秒数
  pause?: number;            // 発話後の間
  hold?: number;             // 最短の秒数
  chapter?: string;
  tag?: string;
  title?: string;
  detail?: string;
  focus?: Piece;
  partner?: Piece;
  address?: Piece[];         // 公開発言で名前を呼んだ相手。聞けるのは全員。
  together?: boolean;       // 同じ turn の別の発言も続けて聞かせる
  feature?: number;
  cards?: number[];
  event?: "okami" | "shirokuma" | "tuning";
  end?: number;              // 一続きの配置、または別の局面
  pace?: number;
  music?: Song;
  effect?: Effect;
  soundAt?: number;
  night?: boolean;
  reading?: string;
  paceVoice?: number;
  cutFrames?: number[];
  show?: "counts" | "face" | "exchange" | "owners" | "result" | "rule" | "blind";
  alternate?: Extract<Move, {type:"place-card"}>[];
  opened?: number;
  assume?: Piece | "none";   // 最後の１票を仮定して検算
}
export interface Cue { begin: number; end: number; lines: string[] }
export interface Clip extends Omit<Shot,"speaker" | "music" | "position" | "lead"> {
  speaker: Piece | "NARRATOR";
  to: Piece[];
  position: number;
  stage: string;
  mood: Reply["emotion"];
  start: number;
  frames: number;
  lead: number;
  voiceFrames: number;
  music: Song;
  audio: string;
  amplitude: number[];
  cues: Cue[];
  sounds: { effect: Effect; frame: number }[];
}

export const shown = (t: string) => t.replace(/[|\n]/g,"");
const quoteKey = (t: string) => shown(t).normalize("NFKC").replace(/[\s、。！？!?・…「」『』.,]/gu, "");
export function resolveShot(r: Replay, s: Shot) {
  assert(scenes.includes(s.scene) && r.positions[s.turn] && typeof s.text === "string", "場面・turn・字幕を確認してください");
  const row = r.rounds[s.turn-1];
  const reply = row?.replies.find(p => p.id === s.speaker);
  assert(!!s.speaker === !!s.source, "話者と出典は両方指定してください");
  if (s.source) {
    assert(reply && s.speaker && isPiece(s.speaker), "その時点に話者の回答がありません");
    const raw = s.source === "review" ? reply.review?.[s.answer!] : reply[s.source];
    assert(raw && quoteKey(s.text) && quoteKey(raw).includes(quoteKey(s.text)), "原文と異なる引用 " + s.turn + " " + s.text);
  }
  const position = s.position ?? (s.source ? s.turn-1 : s.turn);
  assert(r.positions[position] && position <= s.turn && (!s.source || position < s.turn), "未来の局面を先出しできません");
  if (s.focus) assert(isPiece(s.focus));
  if (s.partner) assert(isPiece(s.partner) && s.partner !== (s.focus ?? s.speaker));
  if (s.address) assert(s.source==="publicSpeech" && s.address.length && s.address.every(id=>
    isPiece(id) && id!==s.speaker && shown(s.text).includes(name(id))), "発言中の呼びかけ先を確認してください");
  if (s.together) assert(s.source==="publicSpeech" && row.replies.filter(p=>p.publicSpeech).length>=2);
  if (s.scene==="pair") assert(s.partner || s.address?.[0] || reply?.to?.[0]);
  const before = r.positions[s.turn-1], state = r.positions[position];
  if (s.scene==="queue") assert(state.phase==="draw-cards" && state.eventQueue.length);
  if (s.scene==="reserve") {
    const left=remaining(state);
    assert(left.length && left.length<=15 && (s.feature===undefined || left.includes(s.feature)));
  }
  if (s.scene==="risk") assert(s.feature && state.revealedCards?.includes(s.feature));
  if (s.show==="exchange") {
    assert(s.scene==="case" && s.cards?.length===2);
    const owners=s.cards.map(n=>r.ids.find(id=>state.hands[id].includes(n)));
    assert(owners[0] && owners[1] && owners[0]!==owners[1]);
    let at=s.turn-1;
    for (const [i,n] of s.cards.entries()) {
      while(at>=0 && r.rounds[at].stage==="talk")at--;
      const step=r.rounds[at]?.steps[0];
      assert(step?.move.type==="tuning-swap" && step.playerId===owners[i] &&
        r.positions[at].track[step.move.trackChoice].at(-1)===n);
      at--;
    }
  }
  if (s.scene === "hand") {
    const id = s.focus ?? s.speaker!;
    assert(state.hands[id] && (s.feature === undefined || state.hands[id].includes(s.feature)), "指定の手札はその時点で持っていません");
  }
  if (s.scene === "roll") assert(row.steps[0]?.move.type === "roll-dice" && position === s.turn);
  if (s.scene === "open") assert(position===s.turn && ["confirm-submission","shirokuma-target"].includes(row.steps[0]?.move.type) && state.revealedCards);
  if (s.scene==="board"&&s.target) {
    assert(s.feature&&state.revealedCards?.includes(s.feature)&&s.title,"提案する公開札と見出しを指定してください");
    assert(!s.source||s.source==="publicSpeech"&&(!s.focus||s.focus===s.speaker));
  }else if (["open","board","swap"].includes(s.scene) && s.speaker)
    assert(s.speaker === state.playerOrder[state.repairDutyIndex], "修理台に出す話者は当番です");
  if (s.scene === "swap") assert(row.steps[0]?.move.type === "tuning-swap" && position === s.turn);
  if (s.scene === "place") {
    assert(position === s.turn && !s.source && (s.end ?? s.turn) >= s.turn);
    for (let i=s.turn;i<=(s.end ?? s.turn);i++) assert(r.rounds[i-1]?.steps[0]?.move.type === "place-card");
  }
  if(s.scene==="choice"){
    const result=variant(before,s);
    assert(result.phase!=="repair","別案の配置が終わっていません");
  }else if (s.alternate) {
    assert(s.scene === "case" && s.alternate.length);
    assert((s.end??s.turn)>=s.turn);
    for (let i=s.turn;i<=(s.end??s.turn);i++) assert(r.rounds[i-1]?.steps[0]?.move.type==="place-card");
    trial(before, s.alternate);
  }
  if (s.assume) {
    assert(s.scene==="ballot" && row.stage==="vote" && s.opened===5 && position===s.turn);
    trialVote(r,s.turn,s.assume);
  }
  if (s.scene === "ballot" && s.show !== "rule") {
    assert(state.votes && Object.keys(state.votes).length === 5);
    assert(Number.isInteger(s.opened) && s.opened! >= 0 && s.opened! <= 5);
  }
  if (s.scene === "roles" || s.scene === "result") assert(state.phase === "finished");
  if (s.scene === "event") {
    const v = state;
    const key = v.phase === "event-tuning" ? "tuning" : v.phase === "event-shirokuma" ? "shirokuma" : v.okamiActive ? "okami" : v.drawnCard;
    assert(s.event && s.event === key, "イベントが記録と異なります");
  }
  if (s.show === "owners") assert(position===s.turn && state.revealedCards && s.scene === "case" &&
    row.steps[0]?.move.type==="confirm-submission");
  if (s.cards) assert(s.cards.every(n => Number.isInteger(n) && n>0 && n<=30));
  checkView(r,s,state);
  return { position, reply, stage: row?.stage ?? "start" };
}

// 山札が空なら、両列・箱・焼却済み・公開中を除いた数字が残りの手札。持ち主を推測しない。
export function remaining(state: State) {
  assert(!state.drawPile.length,"山札が残っています");
  const used=new Set([...state.track.up,...state.track.down,state.track.recycleBox,...state.burnedCards,
    ...(state.revealedCards??[])]);
  const left=Array.from({length:30},(_,i)=>i+1).filter(n=>!used.has(n));
  assert.deepEqual(left,Object.values(state.hands).flat().sort((a,b)=>a-b));
  return left;
}

export function trialVote(r: Replay, turn: number, last: Piece|"none") {
  let state=r.positions[turn-1];
  for (const id of r.ids) {
    const target=id===r.ids.at(-1) ? last : r.positions[turn].votes![id];
    const move=valid(state,id,{type:"vote",target});
    assert(move && move.type==="vote","この投票はできません");
    state=game.applyMove(state,move,id);
  }
  assert(state.phase==="finished");
  return state;
}

// 「もし」は同じ局面の公開札だけで再実行。乱数の再抽選を伴う手には使わない。
export function trial(state: State, list: NonNullable<Shot["alternate"]>) {
  for (const move of list) {
    const id = state.playerOrder[state.repairDutyIndex];
    assert(move.type === "place-card" && valid(state, id, move), "実行できない別案です");
    state = game.applyMove(state, move, id);
  }
  return state;
}

export function variant(before: State, cut: Pick<Shot,"scene"|"feature"|"focus"|"alternate"|"replacement">) {
  assert(cut.alternate);
  const state=cut.scene==="choice" ? substitute(before,cut.feature!,cut.replacement!,cut.focus) : before;
  return trial(state,cut.alternate);
}

export function speechText(t: string) {
  return shown(t).normalize("NFKC")
    .replaceAll("AI","エーアイ").replaceAll("ボド箱","ボドばこ").replaceAll("ニャー面","ニャーメン")
    .replace(/黄(?![色金昏緑土])/g,"きいろ").replaceAll("手札","てふだ").replaceAll("山札","やまふだ")
    .replaceAll("出目","でめ").replaceAll("は無投票","は、無投票").replaceAll("無投票","むとうひょう").replaceAll("当番","とうばん")
    .replace(/空(?=[な、。！？]|$)/g,"から").replaceAll("下って","したって")
    .replaceAll("通り下","どおり、した").replaceAll("通り箱","どおり、はこ")
    .replaceAll("いける人","いけるひと").replaceAll("全部上に","ぜんぶ、うえに")
    .replaceAll("札","ふだ").replaceAll("昇順","しょうじゅん").replaceAll("降順","こうじゅん")
    .replaceAll("上列","うえの列").replaceAll("下列","したの列").replaceAll("一手","いって")
    .replaceAll("一票","いっぴょう").replaceAll("二票","にひょう").replaceAll("三票","さんびょう")
    .replace(/(\d+)票/g,(_,n:string) => (["れいひょう","いっぴょう","にひょう","さんびょう","よんひょう","ごひょう"][+n] ?? n+"ひょう"))
    .replace(/[「」『』]/g,"").replace(/…+/g,"、").replace(/→/g,"から").replace(/~/g,"から");
}
export function recipe(s: Shot, mood?: Reply["emotion"]) {
  const v = pieceVoices[s.speaker ?? "NARRATOR"];
  const aside = s.source === "privateComment";
  const up = mood === "surprised" || mood === "happy" || mood === "angry";
  return { text: s.reading || speechText(s.text), speaker: v.style,
    speedScale: +(v.speed * (s.paceVoice ?? (aside ? .96 : 1))).toFixed(4),
    pitchScale: v.pitch + (aside ? -.018 : up ? .014 : 0),
    intonationScale: v.tone * (aside ? .93 : up ? 1.08 : 1),
    prePhonemeLength:.06, postPhonemeLength:.09, volumeScale:1, outputSamplingRate:rate, outputStereo:false };
}
export const stepLength = (s: Pick<Shot,"pace">) => Math.round((s.pace ?? .96)*fps);
export const flipFrame = 15, rollFrame = 29, swapFrame = 24;
export const contact = (n: number) => Math.round(n * .64);
export function timings(s: Shot) {
  const sounds: Clip["sounds"] = [];
  const add = (effect: Effect, frame: number) => sounds.push({ effect,frame });
  let min = 0, lead = 3;
  if (s.scene === "roll") { add("dice", 6); lead = rollFrame+2; min = rollFrame+25; }
  if (s.scene === "open") { add("card", flipFrame); lead = flipFrame+4; min = flipFrame+34; }
  if (s.scene === "swap") { add("lock", swapFrame); lead=swapFrame+3; min=swapFrame+30; }
  if (s.scene === "draw") { add("card", 17); lead=21; min=55; }
  if (s.scene === "mix") { add("card", 12); min=59; }
  if (s.scene === "place") {
    const steps = (s.end??s.turn)-s.turn+1, n=stepLength(s);
    assert(n>=18);
    for(let i=0;i<steps;i++)add("lock",i*n+contact(n));
    lead = contact(n)+2; min=n*steps+8;
  }
  if (s.scene === "ballot" && s.opened && s.show!=="result") { add("vote",flipFrame); lead = flipFrame+3; min = 40; }
  if (s.scene === "roles" && s.show !== "result") { add("thud",flipFrame); lead=flipFrame+5; min=58; }
  if (s.effect) add(s.effect,Math.round((s.soundAt??.18)*fps));
  if (s.source === "privateComment" && !s.effect) { add("bell",2); lead=10; }
  if (s.lead!==undefined) lead=Math.round(s.lead*fps);
  if (s.text && (s.scene==="roll" || s.scene==="swap" || s.scene==="open" || s.scene==="roles" ||
     (s.scene==="ballot" && s.opened && s.show!=="result")))
    assert(lead >= (s.scene==="roll" ? rollFrame : s.scene==="swap" ? swapFrame : flipFrame), "結果を先出ししています");
  return { lead, min, sounds };
}

// 「|」で指定した文節間の休止を読み上げ WAV から探す。手動位置は有声先頭からのフレーム数。
export function makeCues(s: Shot, lead: number, amp: number[]) {
  if (!s.text) return [];
  const parts=s.text.split("|");
  const mass=(t:string)=>[...t].reduce((n,c)=>n+(/[0-9一-龠]/u.test(c)?1.65:1),0);
  let used=0, begin=0;
  const total=mass(shown(s.text));
  if (s.cutFrames) assert.equal(s.cutFrames.length,parts.length-1);
  return parts.map((part,i) => {
    used+=mass(shown(part));
    let end=amp.length;
    if (i<parts.length-1) {
      const expected=Math.round(used/total*amp.length);
      if (s.cutFrames) end=s.cutFrames[i];
      else {
        let best=Infinity;
        for(let k=Math.max(expected-18,begin+20);k<=Math.min(amp.length-20,expected+18);k++){
          const cost=amp[k]+amp[k-1]+amp[k+1]+Math.abs(k-expected)*.043;
          if(cost<best){best=cost;end=k;}
        }
      }
    }
    assert(end>begin && end<=amp.length && (end-begin>=15 || parts.length===1),"字幕の区切りを確認してください "+s.turn);
    const lines=part.includes("\n") ? part.split("\n") : splitSubtitle(part,22);
    assert(lines.length<=2 && lines.every(x=>x.trim() && x.length<33), "字幕を短く区切ってください "+part);
    const cue={begin:lead+begin,end:lead+end,lines};
    begin=end;
    return cue;
  });
}

export async function timeline(r: Replay, edit: Shot[], engine: SpeechEngine, cache = ".studio/voice") {
  assert(colorTable(r.ids) && edit.length);
  const clips: Clip[]=[];
  let start=0;
  for (const [i,s] of edit.entries()) {
    const { position, reply, stage } = resolveShot(r,s);
    const { lead, min, sounds } = timings(s);
    const mood = reply?.emotion;
    const { audio, amplitude } = await prepareSpeech(engine,cache,recipe(s,mood));
    const frames=Math.max(min,Math.round((s.hold??0)*fps),
      lead + amplitude.length + Math.round((s.pause ?? (s.source ? .23 : .32))*fps));
    const music: Song = s.music ?? clips.at(-1)?.music ?? "workshop";
    assert(songs.includes(music) && frames>0 && Number.isInteger(frames) && lead>=0 && frames>=lead+amplitude.length);
    assert(sounds.every(a=>effects.includes(a.effect) && a.frame>=0 && a.frame<frames));
    clips.push({ ...s, position, speaker:s.speaker??"NARRATOR", to:(s.source==="publicSpeech" ? s.address??reply?.to??[] : []) as Piece[],
      stage, start, frames, lead, voiceFrames:amplitude.length, music, mood, audio, amplitude, sounds, cues:makeCues(s,lead,amplitude) });
    start+=frames;
    if ((i+1)%15===0)console.log(i+1,"/",edit.length,(start/fps).toFixed(1)+" 秒");
  }
  return clips;
}

export function scope(c: Clip) {
  if (c.speaker==="NARRATOR") return "解説";
  if (c.source==="privateComment") return "本人の本音";
  if (c.source==="review") return "開示前の取材";
  if (c.stage==="salon") return "感想戦";
  return "→ "+(c.to.map(name).join("・") || "全員");
}
export const stamp = (f: number) => new Date(Math.round(f*1000/fps)).toISOString().slice(11,23).replace(".",",");
export function subtitles(clips: Clip[]) {
  return clips.flatMap(c=>c.cues.map(cue=>{
    const speaker=c.speaker==="NARRATOR" ? "解説" : name(c.speaker)+" "+scope(c);
    return stamp(c.start+cue.begin)+" --> "+stamp(c.start+cue.end)+"\n【"+speaker+"】"+cue.lines.join("\n");
  })).map((body,i)=>(i+1)+"\n"+body+"\n").join("\n");
}
export function readings(clips: Clip[]) {
  return ["カット\tturn\t開始時刻\t話者\t出典\t字幕\t合成用の読み\t合成結果",
    ...clips.flatMap((c,i)=>c.audio ? [[i,c.turn,stamp(c.start+c.lead),c.speaker,c.source??"解説",shown(c.text),
      c.reading??speechText(c.text), readFileSync(c.audio+".kana","utf8")].join("\t")] : [])].join("\n")+"\n";
}
