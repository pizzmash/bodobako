import { parseAction } from "../../game.js";
import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { ease, W } from "../paint.js";
import { fps, ja, palette } from "../script.js";
import { aqua, edge, floor, header, label, pale, pawn, player, red, sun, tab, top, white } from "./skin.js";

// 同じ局面で提出された譲渡と発砲。発言だけから譲渡の意図を推定しない。
export function attemptedReturn(r: Replay, event: number) {
  const e = r.timeline[event];
  if (e?.move?.type !== "use" || e.move.mode !== "shoot") throw Error("発砲を指定してください");
  const after = r.positions[e.position].state;
  const before = r.positions[e.position - 1].state;
  const q = after.board.interrupt;
  if (q?.type !== "shot" || before.board.leader !== q.by || e.id !== r.ids[q.by])
    throw Error("リーダーによる発砲ではありません");
  const from = r.ids[q.target], to = r.ids[q.by];
  const same = r.timeline.slice(0, event).find(m =>
    m.turn === e.turn && m.position === e.position - 1 && m.id === from && m.reply?.action);
  const command = same?.reply?.action;
  const give = command && parseAction(before, from, command);
  if (!give || give.type !== "give" || give.target !== q.by || give.keys.length !== 1 ||
      !before.hands[q.target].some(c => c.kind === "bullet" && c.key === give.keys[0]) ||
      !after.hands[q.target].some(c => c.kind === "bullet" && c.key === give.keys[0]) ||
      parseAction(after, from, command!) || r.timeline.some(m => m.turn === e.turn && m.id === from && m.move))
    throw Error("同じ巡に出された未実行の弾の譲渡がありません");
  return { from, to, turn:e.turn };
}

// 移動のたびに手札キーが変わる。収録後に消費された実物を追い、確定済みの結果だけを返す。
export function bulletHistory(r: Replay, event: number) {
  if (!r.timeline[event]) throw Error("弾の履歴を確認する局面がありません");
  const events = r.timeline.slice(0, event + 1);
  return events.flatMap((e, index) => {
    if (e.move?.type !== "use" || e.move.mode !== "shoot" || !e.id) return [];
    const current = r.positions[e.position].state;
    const firing = current.board.interrupt;
    if (firing?.type !== "shot" || e.id !== r.ids[firing.by]) throw Error("射手が一致しません");
    const after = current.hands[firing.by];
    const bullets = r.positions[e.position - 1].state.hands[firing.by].filter(c =>
      c.kind === "bullet" && !after.some(k => k.serial === c.serial));
    if (bullets.length !== 1) throw Error("消費した弾が特定できません");
    const route: string[] = [];
    let obtained = 0;
    for (let p = 0; p < e.position; p++) {
      const { hands, board } = r.positions[p].state;
      const owner = hands.findIndex(h => h.some(k => k.serial === bullets[0].serial && k.kind === "bullet"));
      if (owner === -1) continue;
      if (!route.length) obtained = p ? board.day : 0;
      if (route.at(-1) !== r.ids[owner]) route.push(r.ids[owner]);
    }
    const next = events.slice(index + 1).find(v => v.move);
    const target = r.ids[firing.target];
    if (next && next.id !== target) throw Error("射撃への応答者が一致しません");
    const result = next?.move?.type === "takeHit" ? "脱落" :
      next?.move?.type === "use" && next.move.mode === "block" ? "防御" : "判定前";
    return [{ event:index, route, obtained, target, result }];
  });
}

// １枚目で同時に提出した２人、２枚目では解決順と結果を見せる。
export function collision(d: Director) {
  const { from, to, turn } = attemptedReturn(d.replay, d.c.event);
  const second = d.c.page === 1;
  header(d, d.b, "同時入力");
  d.rect(0,top,W,floor-top,"#05172bec");
  d.text(second ? "先に処理されたのは、どっち？" : "同じ局面で２人が選んだ手", 76,202,66,white,"left","Display",1361);
  tab(d,1530,202,319,71,"第"+turn+"巡",second ? sun : aqua);
  const people = [to,from];
  for (const [i,id] of people.entries()) {
    const x = 68+i*923;
    const tone = palette[player(id)];
    const turnOn = second && d.t >= .18 + i*.86;
    const y = 293 + 28*(1-ease((d.t-(second?0:i*.11))/.33));
    d.rect(x,y,860,394,tone.dark+"64",29,turnOn ? i ? red : sun : tone.color,6);
    pawn(d,id,x+162,y+267,236,.81,{mute:true});
    label(d,id,x+73,y+320,182,76);
    const heading = i ? "弾丸を１枚" : "リーダー";
    d.text(heading,x+493,y+80,44,tone.color,"left","Heavy",349);
    d.item(i ? "bullet" : "gun",x+404,y+122,157);
    d.text(ja(people[1-i])+(i ? "に渡す" : "を撃つ"),x+490,y+166,73,white,"left","Display",339,6,edge);
    const text = !second ? "操作を提出" : turnOn ? i ? "保留　譲渡できず" : "先に発砲" : "処理待ち";
    tab(d,x+344,y+300,473,99,text,turnOn ? i ? red : sun : pale,.58);
  }
  d.text(second ? "リーダーから席順に処理。被弾中は譲渡できない" : "同じ巡に提出した手の一部。相手の操作は見えない",
    W/2,772,48,second ? sun : aqua,"center","Heavy",1758);
}

export function ammunition(d: Director) {
  const all = bulletHistory(d.replay,d.c.event);
  if (!all.length) throw Error("まだ誰も発砲していません");
  const last = d.c.page === 1;
  const rows = all.slice(-3);
  const quiz = !!d.c.prompt;
  header(d,d.b,"弾の履歴");
  d.rect(0,top,W,floor-top,"#071328eb");
  d.text(d.c.title ?? "誰の弾で、誰が撃たれた？",70,197,66,white,"left","Display",1287);
  d.text(all.length > 3 ? "直近の３発" : "消費した弾を追跡",1834,204,41,aqua,"right","Heavy",501);
  const xs = [165,424,943,1476,1730];
  ["順番","入手した日","持ち主の移り変わり","標的","結果"].forEach((s,i) => d.text(s,xs[i],296,38,pale));
  rows.forEach(({route,target,result,obtained},i) => {
    const y = 392+i*148;
    const hidden=quiz&&i===rows.length-1;
    const reveal=!last&&quiz ? (i===0 ? .27 : .64)*d.c.frames/fps : .17+i*.45;
    const active = last ? i===rows.length-1 : !hidden && (!quiz||i===(d.t<.57*d.c.frames/fps?0:1));
    const line = last||d.t>=reveal;
    d.rect(65,y-65,1788,130,active ? "#453c28" : "#132942",16,active&&line ? sun : "#283951",4);
    d.text((all.length-rows.length+i+1)+"発目",xs[0],y,46,active ? sun : white);
    if(hidden){
      d.text("？",xs[1],y,67,sun);
      d.text(d.c.prompt!,xs[2],y,49,last?sun:pale,"center","Heavy",715);
    }else{
      d.text(obtained ? obtained+"日目" : "初期手札",xs[1],y,48,white,"center","Heavy",222);
      const stages=route.length > 3 ? [route[0],"",route.at(-1)!] : route;
      stages.forEach((id,j) => {
        const x = xs[2]+(j-(stages.length-1)/2)*243;
        if (j) d.text("→",x-121,y,56,aqua);
        if (!id) d.text("…",x,y,61,white);
        else label(d,id,x-84,y,168,80);
      });
    }
    const dx = 43*(1-ease((d.t-(last||hidden?0:reveal))/.31));
    label(d,target,xs[3]-84+dx,y,168,80);
    if (line||hidden) tab(d,xs[4]-93,y,186,85,result,result==="脱落" ? red : aqua,.62);
  });
  d.text(quiz&&last ? "この弾を手に入れた、あのときの行動は？" :
    last ? "入手した日から、実際に撃った人まで" : "持ち主の欄は、右端が射手",W/2,799,36,sun);
}
