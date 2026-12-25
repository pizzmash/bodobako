import { actionNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosAction as Action } from "../../../../packages/shared/src/games/hellapagos/types.js";
import { actionOrder, actionsSoFar, atSeat, decisionAt, phaseLabel, weather, type SeatInfo } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette, ballDelay, choiceDelay, fallTime, revealAfter } from "../script.js";
import { deck, heading } from "./deck.js";
import { actionPicture, aqua, edge, floor, header, label, navy, pale, panel, paper, pawn, plate, player, red, sun, tab, top, white } from "./skin.js";

function menu(d: Director, items: SeatInfo["actions"], y: number, choice?: Action, extra = 0) {
  const since = d.t - (choiceDelay(d.c)-.15);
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

function balls(d: Director, values: number[], fish: boolean, since: number) {
  const w = Math.min(84,380/values.length);
  for (const [i,value] of values.entries()) {
    const t = since-i*ballDelay;
    if (t < 0) continue;
    const x = 277 + (i-(values.length-1)/2)*w;
    const y = 504 - (t < fallTime ? 75*(1-(t/fallTime)**2) : Math.abs(Math.sin((t-fallTime)*19))*15*Math.exp(-7*(t-fallTime)));
    const black = value === 3;
    d.circle(x,y,w*.426,black ? edge : white,black ? "#ffad83" : navy,4);
    d.circle(x-w*.18,y-w*.23,w*.067,black ? "#969db2" : "#f9de9e");
    d.text(fish ? value : black ? "黒" : "白",x,y+1,fish ? w*.65 : w*.458,black ? white : navy,"center",fish ? "Digits" : "Heavy");
  }
}

export function turn(d: Director) {
  const pick = decisionAt(d.replay,d.c.event);
  const { before, after, id, seat, result, action, extra, outcome, snake, card } = pick;
  const accent = palette[player(id)].color;
  const since = d.t - choiceDelay(d.c);
  const reveal = revealAfter(result.balls.length);
  const ready = since >= reveal;
  header(d,ready ? after : before,"手番",ready ? before : undefined);
  d.rect(0,top,W,floor-top,"#08182fbb");
  d.shape([0,top,572,top,475,582,0,582],accent+"40");
  label(d,id,93,179,357,75,"の手番");
  const showBalls = !!result.balls.length && since >= 0;
  const slide=action==="search"?ease(since/.37):0;
  pawn(d,id,271-127*slide,showBalls ? 445 : 469,showBalls ? 206 : 238-40*slide,.57,{signal:ready && !snake});
  if(card && ready){
    const dy=28*(1-pop((since-reveal)/.3));
    plate(d,263,239+dy,213,228,paper,14);
    d.rect(263,239+dy,213,228,"#ffffff00",14,sun,6);
    d.item(card.kind,369,347+dy,173);
    tab(d,288,433+dy,161,51,"入手",sun,.72);
  }
  heading(d,seat,581,176,1263,true);
  tab(d,975,176,175,56,"行動前",aqua);
  deck(d,seat,579,237,1268,309);
  if (showBalls) balls(d,result.balls,action === "fish",since);
  if (!showBalls || ready) {
    const dy = showBalls ? 580 : 521;
    const w = 437;
    const t = pop((since-reveal)/.28);
    const title = ready ? outcome : "何を選ぶ？";
    const tag = ready ? snake ? red : sun : edge;
    d.rect(269-w/2,dy-34,w,68,tag,15);
    d.text(title,269,dy,ready ? 44+4*t : 43,ready ? navy : white,"center","Display",w-24);
  }
  const line = before.forced ? "行動指定あり　この手番は" + actionNames[before.forced] + "のみ" :
    card && ready ? "手札は"+(seat.cards.length+1)+"枚に　新しい札の効果　" + card.hint :
    d.c.detail || (seat.hasTurn && before.extra ? "コーヒーの効果で、もう一度行動できる" :
      "この手番の選択肢　どれか１つを選ぶ");
  d.text(line,582,597,36,card && ready ? sun : white,"left","Heavy",1271);
  menu(d,seat.actions,653,action,extra);
  return ready ? ja(id) + "の" + actionNames[action] + "　" + outcome : ja(id) + "が選べる行動";
}

export function day(d: Director) {
  const { b, e, c } = d;
  const { sky, name, rain } = weather(b);
  const ids = [...b.turns,...b.seats.map((_,i)=>i).filter(i=>!b.turns.includes(i))];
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
  for (const [i,j] of ids.entries()) {
    const p = b.seats[j], color = palette[player(p.id)].color;
    const stat = atSeat(d.replay,e.position,p.id);
    const x = 242+i*358;
    const dy = 790 + (1-pop((d.t-.065*i)/.52))*87;
    const inactive = !!(p.death || p.recoverDay);
    pawn(d,p.id,x,dy-61,209,(2-i)*.28,{out:!!p.death});
    const hand = stat.cards.length;
    const action = p.death ? "脱落" : p.recoverDay ? "マヒ・休み" : (i+1)+"番　"+hand+"枚";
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
  resources.forEach((r,i) => {
    const have = b[r], secured = r === "rafts" ? 0 : b.secured[r].length;
    const held = r === "rafts" || !voyage ? 0 : reserved[r];
    const need = players - secured;
    const diff = have+held-need;
    const paid = !voyage && b.need === "food" && r === "water";
    const x = 75 + i*width, mid = x+(width-22)/2;
    const item = r === "water" ? "bottle" : r === "food" ? "sandwich" : "rafts";
    const title = r === "water" ? "水" : r === "food" ? "食料" : "いかだ";
    plate(d,x,288,width-22,386,panel,25);
    d.item(item,mid-79,368,104);
    d.text(title,mid+9,366,54,white,"left","Display",210);
    d.text(paid ? "残り "+have : have+(held?"＋"+held+"予約":"")+" / "+need,mid,484,91,white,"center","Heavy",width-80);
    tab(d,x+31,595,width-84,93,paid ? "配給済み" : diff<0 ? Math.abs(diff)+"人分　不足" :
      diff===0 ? "ぴったり" : diff+"　余る",diff<0 && !paid ? red : aqua);
  });
  d.text(c.detail ?? (voyage ? "配給とは別に、３種類を１人分ずつ用意" :
    b.need === "food" ? "水の配給は完了。次は食料を１人に１つずつ" : "左が共有の在庫、右がこれから必要な人数"),
    W/2,753,46,sun,"center","Heavy",1740);
  return "在庫と必要数";
}
