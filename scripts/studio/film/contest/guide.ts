import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { hellapagosCards, hellapagosKinds } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import { actionNames, living, supplyNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import { actionsSoFar, atSeat, cardName, dailyTurns, decisionAt, modeNames, phaseLabel, weather } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import { Paint } from "../paint.js";
import { piece } from "../piece.js";
import { colorTable, display, fps, isPiece, ja, palette, type Clip } from "../script.js";
import { player } from "./skin.js";

function face(id: string) {
  const p = new Paint();
  piece(p,player(id),74,144,138,{face:.2});
  const small = createCanvas(148,148);
  small.getContext("2d").drawImage(p.canvas,0,0);
  return small.toBuffer("image/png");
}

export function guideData(replay: Replay, clips: Clip[]) {
  const { ids, positions, timeline } = replay;
  if (!colorTable(ids)) throw Error("色駒の5人卓を指定してください");
  const steps = timeline.flatMap((e,event) => !event || e.move ? [{...e,event}] : []);
  const rows = positions.map(({ state }, p) => {
    const b = state.board, e = steps[p];
    if (p !== e.position) throw Error("局面番号が合いません " + p);
    const a = e.move?.type === "act" ? decisionAt(replay,e.event) : undefined;
    const outcome = a ? ja(a.id) + "の" + actionNames[a.action] + "　" + a.outcome : "";
    const message = e.messages.map(display).join("　");
    return {
      day:b.day, event:e.event, phase:phaseLabel(b), weather:weather(b), lead:ids[b.leader], pending:b.interrupt ?
        ids[b.interrupt.target] : b.phase === "act" || b.phase === "rest" ? ids[b.turns[0]] : undefined,
      supply:[b.water,b.food,b.wood,b.rafts], living:living(b).length, need:b.need && supplyNames[b.need],
      voyage:b.voyage, forced:b.forced && actionNames[b.forced],
      message:outcome || message || (!p ? "初期配札" : e.move?.type === "vote" ? "投票を受け付けました" : "進行"),
      logs:message, seats:ids.map(id=>atSeat(replay,p,id)),
    };
  });
  const cues = clips.map(c => {
    const e = timeline[c.event];
    const before = (c.scene === "action" || c.scene === "roll") && e.move?.type === "act";
    const who = c.focus ?? (c.statement && timeline[c.statement.event]?.id) ?? e.id;
    return { time:c.start/fps, still:Math.min(c.frames/2,c.transition ? 13 : 6)/fps,
      p:e.position-(before?1:0), event:c.event, who:isPiece(who??"") ? who : undefined,
      flip:c.flipAt===undefined?undefined:c.start/fps+c.flipAt,
      highlights:c.highlights?.map(({id,kind,at})=>({id,kind,time:c.start/fps+at})),
      chapter:c.chapter, before };
  });
  const days = dailyTurns(replay).map(day => ({
    day:day.day, p:timeline[day.start].position, dawn:timeline[day.dawn].position, end:timeline[day.end].position,
    cue:cues.findIndex((_,i)=>clips[i].scene === "day" && clips[i].event === day.start),
    report:actionsSoFar(replay,day.end).map(({id,pick,status})=>({
      id, status, action:pick?.action, event:pick?.event, extra:pick?.action==="chop" ? pick.extra : undefined,
    })),
    turns:day.turns.map(list=>list.map(event=>({
      p:timeline[event].position-1, event, cue:cues.findIndex(c=>c.event===event && c.before),
    }))),
  }));
  const dictionary = Object.fromEntries(hellapagosKinds.map((k,i)=>[k,{...hellapagosCards[k],short:cardName(k),i}]));
  return { ids, rows, cues, days, dictionary, modes:modeNames, actions:actionNames };
}

// このページは全員の手札を含む。投稿用の書き出し対象にはしない。
export function writeGuide(replay: Replay, clips: Clip[], folder: string) {
  const data = guideData(replay,clips);
  mkdirSync(folder+"/faces",{recursive:true,mode:0o700});
  const cast = Object.fromEntries(data.ids.map(id=>{
    const png=face(id);
    writeFileSync(folder+"/faces/"+id+".png",png,{mode:0o600});
    return [id,{ ...palette[player(id)], face:"data:image/png;base64,"+png.toString("base64") }];
  }));
  const sheet = readFileSync("packages/client/public/hellapagos/items.webp").toString("base64");
  const payload = JSON.stringify({...data,cast}).replaceAll("<","\\u003c");
  const template = readFileSync("scripts/studio/film/contest/guide.html","utf8");
  const page = template.replace("ITEM_SHEET",()=>sheet).replace("GUIDE_DATA",()=>payload);
  writeFileSync(folder+"/guide.html",page,{mode:0o600});
}
