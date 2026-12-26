import { actionNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosAction as Action } from "../../../../packages/shared/src/games/hellapagos/types.js";
import { actionOrder, actionsSoFar, atSeat, decisionAt, phaseLabel, weather, type SeatInfo } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette, ballDelay, choiceDelay, fallTime, fps, resultFrame, revealAfter, runInfo } from "../script.js";
import { brief, gearLine, strip } from "./deck.js";
import { seatX } from "./stage.js";
import { actionPicture, aqua, edge, floor, header, label, navy, pale, panel, paper, pawn, plate, player, red, sun, tab, top, white } from "./skin.js";

function menu(d: Director, items: SeatInfo["actions"], y: number, choice?: Action, extra = 0) {
  const since = d.t - choiceDelay(d.c);
  for (const [i, option] of items.entries()) {
    const selected = choice === option.action, live = selected && since >= 0;
    const w = 445, h = 158;
    const x = 43 + i*463;
    const dy = y + (live ? -8*pop(since/.31) : 0);
    const color = live ? sun : option.ok ? paper : "#728399";
    plate(d,x,dy,w,h,color,20);
    if (live) d.rect(x-3,dy-3,w+6,h+6,"#00000000",20,sun,6);
    d.group(() => {
      d.rect(x+9,dy+9,144,h-18,navy,13);
      d.g.clip();
      actionPicture(d,option.action,x+9,dy+9,144,h-18);
      if (!option.ok) d.rect(x+9,dy+9,144,h-18,"#0c1927bb");
    });
    d.text(option.name,x+294,dy+50,46,edge,"center","Display",256);
    const value = option.ok || option.value === "山札なし" ? option.value : "指定対象外";
    d.text(value,x+295,dy+113,39,navy,"center","Heavy",259);
    if (live) {
      const word = choice === "chop" ? "追加 " + extra + " 本" : "選択";
      const width = choice === "chop" ? 169 : 100;
      d.rect(x+9,dy+95,width,54,edge,9);
      d.text(word,x+9+width/2,dy+121,33,sun,"center","Heavy",width-8);
    }
  }
}

type Turn = ReturnType<typeof decisionAt>;

// 数字（釣り）と色（伐採）を混同しない。玉が現れる前には結果を印字しない。
function balls(d: Director, values: number[], fish: boolean, since: number) {
  const w = Math.min(161,530/values.length);
  for (const [i,value] of values.entries()) {
    const t=since-i*ballDelay;
    if (t<0)continue;
    const x=779+(i-(values.length-1)/2)*w;
    const y=315-(t<fallTime?104*(1-(t/fallTime)**2):Math.abs(Math.sin((t-fallTime)*19))*22*Math.exp(-6*(t-fallTime)));
    const black=value===3, r=w*.433;
    d.circle(x,323,r,"#030b1c64");
    d.circle(x,y,r,black?edge:white,black?"#ffa18d":"#bcd7e5",6);
    d.circle(x-w*.18,y-w*.23,w*.067,black?"#969db2":"#fcda91");
    d.text(fish?value:black?"黒":"白",x,y+2,fish?w*.65:w*.46,black?white:navy,"center",fish?"Digits":"Heavy");
  }
}

function status(d: Director,pick: Turn,ready:boolean,since:number){
  const {before,after,action,outcome,extra,result,snake,card}=pick;
  const fish=action==="fish", chop=action==="chop";
  const call=(title:string,line:string,color:string,center=false)=>{
    const x=center?1175:1073,w=center?1240:774;
    d.text(title,x,241,center?81:79,color,center?"center":"left","Display",w);
    d.text(line,x,349,49,pale,center?"center":"left","Heavy",w);
  };
  if(since<0){
    const living=before.seats.filter(s=>!s.death).length;
    const gap=living-before.food;
    const deficit=gap>0?"今夜の食料　あと"+gap+"人分":before.water<living?"今夜の水　あと"+(living-before.water)+"人分":
      "今夜の水と食料は足りている";
    const forced=before.forced?"指定された行動は"+actionNames[before.forced]:"４つの行動から１つ選ぶ";
    const title=before.forced?forced:d.c.detail || deficit;
    call(title,before.forced?"振り子の効果でほかの行動は選べない":forced,
      before.forced || gap>0 || before.water<living ? sun:white,true);
    return;
  }
  if(result.balls.length)balls(d,result.balls,fish,since);
  if(card){
    d.group(()=>{
      d.g.translate(782,277);
      const age=since-revealAfter(0);
      const open=.07+.93*ease(Math.abs(age)/.17);
      d.g.scale(open,1);
      plate(d,-116,-122,232,244,ready?paper:panel);
      if(ready)d.item(card.kind,0,0,204);
      else{
        d.rect(-104,-110,208,220,"#193455",18,aqua,4);
        if(open>.3)d.text("？",0,0,116,sun,"center","Display");
      }
    });
  }
  if(!ready){
    call(actionNames[action],chop?"追加"+extra+"本に挑戦":fish?"玉の数字が釣果に":card?"自分の手札に１枚":"今日は雨量 "+weather(before).rain,white,!card&&!result.balls.length);
    return;
  }
  if(card){
    const hint=card.kind==="shell"?"使用日、投票では選ばれない":
      card.kind==="pills"?"最大３人から１枚ずつ奪う":brief(card.kind);
    return call(card.name+" を入手",hint,sun);
  }
  if(fish)return call(result.gain+"匹 釣れた","食料　"+before.food+" → "+after.food,sun);
  if(chop){
    const text=result.built?"いかだ　"+before.rafts+" → "+after.rafts+" 人分":"木材　"+before.wood+" → "+after.wood+" 本";
    if(snake)return call("黒玉！　毒ヘビ","解毒剤がなければマヒ","#ff8678");
    return call("木を "+(after.wood-before.wood+result.built*6)+" 本入手",text,sun,!result.balls.length);
  }
  d.item("bottle",757,272,202);
  call(outcome,"水　"+before.water+" → "+after.water,sun);
}

// 人の並びを保ったまま水汲みだけを連続再生。各人の選択肢と手札はその手番で復元。
function water(d:Director,pick:Turn,ready:boolean){
  const {c,replay}=d;
  const info=runInfo(replay,c)!;
  const start=replay.positions[info.start].state.board.water;
  const b=ready?pick.after:pick.before;
  const completed=c.run!.slice(0,info.index+Number(ready)).map(event=>replay.timeline[event].id);
  d.rect(0,top,W,318,"#06172ad1");
  for(const [i,id] of replay.ids.entries()){
    const now=id===pick.id,done=completed.includes(id);
    const x=seatX(replay.ids,id), color=palette[player(id)].color;
    const out=!!b.seats[i].death;
    if(now)d.rect(x-172,131,344,290,color+"2c",23,color,6);
    d.group(()=>{
      if(!done&&!now)d.g.globalAlpha=.58;
      pawn(d,id,x,335,now?194:158,(2-i)*.22,{out,signal:now&&ready});
    });
    if(done)d.item("bottle",x+99,219,89);
    if(now)label(d,id,x-121,375,242,62,"の手番");
    else d.text(ja(id),x,375,44,color,"center","Display");
  }
  d.text(start===b.water?"水　開始 "+start:"水　"+start+" → "+b.water,79,537,66,aqua,"left","Display",365);
}

export function turn(d: Director) {
  const {c,replay,t}=d;
  const pick=decisionAt(replay,c.event);
  const {before,after,id,seat,result,action,extra,outcome,snake,card}=pick;
  const accent=palette[player(id)].color;
  const since=t-choiceDelay(c);
  const ready=t>=resultFrame(replay,c)/fps;
  header(d,ready?after:before,"手番",ready?before:undefined);
  d.rect(0,top,W,floor-top,"#07172bda");
  if(c.run)water(d,pick,ready);
  else{
    d.shape([0,top,510,top,452,611,0,611],accent+"35");
    const lift=ready?Math.sin(Math.PI*ease((since-revealAfter(result.balls.length))/.43)):0;
    const hit=ready&&snake;
    pawn(d,id,235,475-21*lift,336,.68,{signal:ready&&!snake,
      tilt:hit?-.17:0,mood:hit?"surprised":ready&&result.built?"happy":undefined});
    label(d,id,64,544,340,87,"の手番");
    status(d,pick,ready,since);
  }
  const hand=ready&&card?atSeat(replay,d.e.position,id):seat;
  d.rect(492,433,1369,3,"#6389a780");
  d.text(ja(id)+"の手札　"+hand.cards.length+"枚",508,475,41,white,"left","Heavy",560);
  if(hand.gear.length)d.text(gearLine(hand),1855,476,39,aqua,"right","Heavy",791);
  strip(d,hand,509,558,1357,111,false,ready?card?.kind:undefined);
  menu(d,seat.actions,655,action,extra);
  return ready?ja(id)+"の"+actionNames[action]+"　"+outcome:
    before.forced?"いま選べるのは"+actionNames[before.forced]+"だけ":ja(id)+"が選べる行動";
}

export function day(d: Director) {
  const { b, e, c } = d;
  const { sky, name, rain } = weather(b);
  const title = sky === "storm" ? "嵐　最後の１日" : c.title ?? name;
  const leader = b.seats[b.leader].id;
  const danger = sky === "storm";
  const stripe = danger ? "#ff7861" : sun;
  d.shade(0,0,W,floor,["#051830c7","#04142346","#00142b64","#03172fb3"]);
  d.rect(0,0,W,130,navy);
  d.text(c.label ?? "ヘルパゴス",63,65,49,white,"left","Display",405);
  d.text("リーダー",521,65,40,pale,"left");
  label(d,leader,725,66,149,65);
  d.text("雨量 "+(rain ?? "？"),985,65,49,aqua,"left");
  d.text(danger ? "今日が出航期限" : "水汲み１回で水が増える量",1846,65,39,white,"right","Heavy",565);
  const enter = ease(d.t/.54);
  d.ribbon(41 - 250*(1-enter),209,690,180,stripe);
  d.text(b.day+"日目",378 - 250*(1-enter),289,128,edge,"center","Display",563);
  d.text(title,790,288,109,white,"left","Display",1040,17,edge);
  d.text(c.detail ?? (danger ? "配給のあと、出航できない人は敗北" :
    "行動順　時計回りで１人ずつ"),83,454,43,white,"left","Heavy",1724,9,edge);
  for (const [i,p] of b.seats.entries()) {
    const color = palette[player(p.id)].color;
    const stat = atSeat(d.replay,e.position,p.id);
    const x = seatX(d.replay.ids,p.id);
    const dy = 790 + (1-pop((d.t-.065*i)/.52))*87;
    const inactive = !!(p.death || p.recoverDay);
    pawn(d,p.id,x,dy-61,209,(2-i)*.28,{out:!!p.death});
    const hand = stat.cards.length;
    const action = p.death ? "脱落" : p.recoverDay ? "マヒ・休み" : (b.turns.indexOf(i)+1)+"番　"+hand+"枚";
    plate(d,x-150,dy-68,300,75,inactive ? pale : color,18);
    d.text(ja(p.id),x-103,dy-32,42,navy,"center","Display");
    d.rect(x-57,dy-52,3,43,navy+"66");
    d.text(action,x+44,dy-31,35,edge,"center","Heavy",184);
  }
  return "天候と行動順";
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
    const item = r === "water" ? "bottle" : r === "food" ? "sandwich" : "rafts";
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
  return "在庫と必要数";
}
