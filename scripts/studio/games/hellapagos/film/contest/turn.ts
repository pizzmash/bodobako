import { actionNames } from "../../../../../../packages/shared/src/games/hellapagos/common.js";
import { actionOrder, actionsSoFar, decisionAt, phaseLabel, weather } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette, ballDelay, choiceDelay, fallTime, fps, resultFrame, revealAfter, runInfo } from "../script.js";
import { seatX } from "./stage.js";
import { sceneBase, aqua, edge, floor, header, label, navy, pale, panel, paper, pawn, plate, player, red, sun, tab, top, white } from "./skin.js";


type Turn = ReturnType<typeof decisionAt>;

// 釣りは数字、森では色。判定が終わるまでは選んだ行動だけを見せる。
function balls(d: Director, values: number[], fish: boolean, since: number) {
  const w = Math.min(233,855/values.length);
  for (const [i,value] of values.entries()) {
    const t=since-i*ballDelay;
    if (t<0)continue;
    const x=1264+(i-(values.length-1)/2)*w;
    const y=388-(t<fallTime?69*(1-(t/fallTime)**2):Math.abs(Math.sin((t-fallTime)*19))*22*Math.exp(-6*(t-fallTime)));
    const black=value===3, r=w*.426;
    d.circle(x,403,r,"#030b1c64");
    d.circle(x,y,r,black?edge:white,black?"#ffa18d":"#bcd7e5",7);
    d.circle(x-w*.18,y-w*.23,w*.067,black?"#969db2":"#fcda91");
    if(fish)d.text(value,x,y+2,w*.65,black?white:navy,"center","Digits");
  }
}

function water(d:Director,pick:Turn,ready:boolean){
  const {c,replay}=d;
  const info=runInfo(replay,c)!;
  const start=replay.positions[info.start].state.board.water;
  const b=ready?pick.after:pick.before;
  const completed=c.run!.slice(0,info.index+Number(ready)).map(event=>replay.timeline[event]);
  d.text("水汲み",639,207,94,white,"center","Display",322,11,edge);
  d.text(start,924,207,148,pale,"center","Digits",178,12,edge);
  if(completed.length){
    d.text("→",1102,207,92,aqua,"center","Heavy",127,12,edge);
    d.text(b.water,1294,207,158,aqua,"center","Digits",228,15,edge);
  }
  for(const [i,id] of replay.ids.entries()){
    const now=id===pick.id,done=completed.find(e=>e.id===id);
    const x=seatX(replay.ids,id);
    const out=!!b.seats[i].death;
    d.group(()=>{
      if(!done&&!now)d.g.globalAlpha=.58;
      pawn(d,id,x,658,now?340:297,(2-i)*.22,{out,signal:now&&ready});
      if(done){
        const gain=replay.positions[done.position].state.board.actionResult!.gain;
        d.rect(x+32,542,154,84,edge,35);
        d.text("＋"+gain,x+109,585,65,aqua,"center","Display",142);
      }
      label(d,id,x-89,724,178,74,"",out);
    });
  }
}

function find(d:Director,pick:Turn,ready:boolean,since:number) {
  const card=pick.card!;
  d.group(()=>{
    const flip=since-revealAfter(0);
    d.g.translate(1264,469);
    const width=.07+.93*ease(Math.abs(flip)/.17);
    d.g.scale(width,1);
    plate(d,-188,-229,376,458,ready?paper:panel,24);
    if(ready){
      d.item(card.kind,0,-51,279);
      if(width>.62)d.text(card.name,0,145,69,navy,"center","Display",337);
    } else {
      d.rect(-169,-210,338,420,"#193455",19,aqua,5);
      if(width>.54)d.text("？",0,0,163,sun,"center","Display");
    }
  });
}

export function turn(d: Director) {
  const {c,replay,t}=d;
  const pick=decisionAt(replay,c.event);
  const {before,id,result,action,extra,snake,card}=pick;
  const since=t-choiceDelay(c);
  const ready=t>=resultFrame(replay,c)/fps;
  sceneBase(d);
  if(c.run)return water(d,pick,ready);
  const lift=ready?Math.sin(Math.PI*ease((since-revealAfter(result.balls.length))/.43)):0;
  const hit=ready&&snake;
  pawn(d,id,514,658-21*lift,525,.68,{signal:ready&&!snake,
    tilt:hit?-.17:0,mood:hit?"surprised":ready&&result.built?"happy":undefined});
  label(d,id,392,726,244,88);
  const fish=action==="fish",chop=action==="chop";
  const made=ready && chop && !snake && result.built>0;
  const title=ready && card && c.title ? c.title : made ? "木　"+before.wood+"＋"+result.gain+"＝"+(before.wood+result.gain)+"本" :
    actionNames[action]+(chop&&extra?"　玉を"+extra+"個引く":"");
  d.text(title,1264,166,74,white,"center","Display",951,12,edge);
  if(card)return find(d,pick,ready,since);
  if(result.balls.length)balls(d,result.balls,fish,since);
  else d.item(chop?"wood":"water",1264,375,248);
  if(!ready)return;
  // 黒玉を引いた時点では治療するか未決。基本分の木は中断を解決したあとに見せる。
  const text=fish?result.gain+"匹":chop?snake?"毒ヘビ！　追加なし":made?"いかだ ＋"+result.built:"木 ＋"+result.gain:"水 ＋"+result.gain;
  d.text(text,1264,629-17*lift,113,snake?red:sun,"center","Display",969,18,edge);
}

export function day(d: Director) {
  const { b, c } = d;
  const { sky, name, rain } = weather(b);
  const danger=sky==="storm";
  const title=danger?"嵐が来た":c.title??name+"　雨量 "+rain;
  sceneBase(d);
  const enter=ease(d.t/.45);
  d.text(title,960,203+36*(1-enter),113,white,"center","Display",1355,19,edge);
  for (const [i,p] of b.seats.entries()) {
    const x=seatX(d.replay.ids,p.id);
    const dy=650+(1-pop((d.t-.052*i)/.45))*53;
    const inactive=!!(p.death||p.recoverDay);
    const first=b.turns[0]===i;
    pawn(d,p.id,x,dy,first?359:292,(2-i)*.28,{out:!!p.death,signal:first});
    const action=p.death?"脱落":p.recoverDay?"休み":b.turns.indexOf(i)+1+"番";
    label(d,p.id,x-132,719,264,76," "+action,inactive);
  }
}

export function roundup(d: Director) {
  const rows=actionsSoFar(d.replay,d.c.event);
  header(d,d.b,"行動一覧");
  d.rect(0,top,W,floor-top,"#03172bf2");
  d.text(d.c.title??"今日、何を選んだ？",66,188,58,white,"left","Display",875);
  tab(d,997,189,271,58,"選択した手",sun);
  d.text("各自の手番直前の選択肢",1839,188,38,pale,"right","Heavy",520);
  const x=(i:number)=>410+267*i;
  d.text("行動順",163,278,41,aqua);
  actionOrder.forEach((a,i)=>d.text(actionNames[a],x(i),278,43,white));
  d.text("行動の結果",1605,278,41,aqua);
  const spacing=497/rows.length;
  rows.forEach(({id,pick,status},j)=>{
    const y=318+(j+.5)*spacing;
    const hue=palette[player(id)].color;
    d.rect(57,y-spacing*.46,1808,spacing*.92,j%2?"#142942":"#102036",13);
    const h=Math.min(87,spacing-9);
    pawn(d,id,119,y+h*.44,h,.48,{mute:true,out:!pick&&status.includes("脱落")});
    d.text(ja(id),211,y,45,hue,"center","Display");
    if (!pick) {
      d.text(status,1058,y,39,pale);
      return;
    }
    for (const [i,act] of pick.seat.actions.entries()) {
      const chosen=act.action===pick.action;
      const mark=chosen&&d.t>=.18+j*.071;
      if(mark)d.rect(x(i)-124,y-h*.41,248,h*.82,sun,12);
      const value=!act.ok?"不可":act.value;
      d.text(value,x(i),y,39,mark?navy:act.ok?white:"#788b9f","center","Heavy",224);
    }
    const delay=41*(1-ease((d.t-.21-j*.071)/.36));
    d.text(status,1605+delay,y,44,pick.snake?red:aqua,"center","Heavy",459);
  });
}

export function supplyCheck(d: Director) {
  const { b, c, e } = d;
  header(d,b,c.label ?? phaseLabel(b));
  d.rect(0,top,W,floor-top,"#031529ce");
  const players = b.seats.filter(p=>!p.death).length;
  const voyage = b.voyage;
  d.text(c.title ?? (voyage ? "いま、何人が出航できる？" : "全員に配れる？"),77,198,67,white,"left","Display",1740);
  const resources = voyage ? ["water","food","rafts"] as const : ["water","food"] as const;
  const reserved = d.replay.positions[e.position].views[""].reserved;
  const width = 1770/resources.length;
  const t=d.t*fps/c.frames;
  resources.forEach((r,i) => {
    const have = b[r], secured = r === "rafts" ? 0 : b.secured[r].length;
    const held = r === "rafts" || !voyage ? 0 : reserved[r];
    const need = players - secured;
    const diff = have+held-need;
    const paid = !voyage && b.need === "food" && r === "water";
    const x = 75 + i*width, mid = x+(width-22)/2;
    const item = r === "water" ? "water" : r === "food" ? "food" : "rafts";
    const title = r === "water" ? "水" : r === "food" ? "食料" : "いかだ";
    const focus=ease((t-i*.49/resources.length)/.09)*(1-ease((t-(i+1)*.49/resources.length-.12)/.14));
    const reveal=ease((t-.49-.12*i)/.15);
    plate(d,x,288,width-22,386,panel,25);
    if(focus)d.rect(x,288,width-22,386,"#0000",25,sun,7*focus);
    d.item(item,mid-79,368,104);
    d.text(title,mid+9,366,54,white,"left","Display",210);
    d.text(paid ? "残り "+have : have+(held?"＋"+held+"予約":"")+(voyage?" / ":" − ")+need,
      mid,484,91,white,"center","Heavy",width-80);
    d.group(()=>{
      d.g.globalAlpha=reveal;
      tab(d,x+31,595+16*(1-reveal),width-84,93,paid ? "配給済み" : diff<0 ? Math.abs(diff)+"人分　不足" :
        diff===0 ? "ぴったり" : diff+"　余る",diff<0 && !paid ? red : aqua);
    });
  });
  d.text(c.detail ?? (voyage ? "配給とは別に、３種類を１人分ずつ用意" :
    b.need === "food" ? "水の配給は完了。次は食料を１人に１つずつ" : "みんなの在庫から、生存人数ぶんを引く"),
    W/2,753,46,sun,"center","Heavy",1740);
}
