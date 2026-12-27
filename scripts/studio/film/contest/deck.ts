import { hellapagosCards, type HellapagosKind as Kind } from "../../../../packages/shared/src/games/hellapagos/cards.js";
import { atSeat, cardName, type SeatInfo } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette } from "../script.js";
import { islandCard } from "./principles.js";
import { sceneBase, tab, edge, floor, header, label, lanyard, navy, pale, paper, pawn, plate, player, red, sun, top, white, aqua } from "./skin.js";

export function groups(seat: SeatInfo) {
  const result: (SeatInfo["cards"][number] & { count: number })[] = [];
  for (const c of seat.cards) {
    const same = result.find(other => other.kind === c.kind && other.flag === c.flag && other.reserved === c.reserved);
    if (same) { same.count++; same.drawn ||= c.drawn; }
    else result.push({ ...c, count: 1 });
  }
  return result;
}

// 「銃」と「ボードゲーム」を同じ幅にすると、長い名前だけが極端に縮む。
// 行ごとに文字数と絵の余白で幅を分け、折り返しても手札の順番を変えない。
export function cardRows(seat: SeatInfo, width: number, limit: number) {
  const all = groups(seat);
  if (!all.length) return [];
  const rows = Math.ceil(all.length / limit);
  const cols = Math.ceil(all.length / rows);
  return Array.from({length:rows}, (_,row) => {
    const cards = all.slice(row*cols, (row+1)*cols).map(card => {
      const text = card.name + (card.count > 1 ? "×"+card.count : "");
      return { card, text, weight:98+text.length*35 };
    });
    const total = cards.reduce((sum,item) => sum+item.weight,0);
    let x = 0;
    return cards.map(({card,text,weight}) => {
      const w = Math.min(320, width*weight/total);
      const box = {card,text,x,w};
      x += w;
      return box;
    });
  });
}

export function gearLine(seat: SeatInfo) {
  if (!seat.gear.length) return "装備なし";
  return "装備　" + [...new Set(seat.gear)].map(k => {
    const n = seat.gear.filter(v => v === k).length;
    return cardName(k) + (n > 1 ? "×" + n : "");
  }).join("・");
}

export function heading(d: Director, seat: SeatInfo, x: number, y: number, w: number, before = false) {
  const color = palette[player(seat.id)].color;
  lanyard(d,x+15,y,color);
  d.text(ja(seat.id)+"の手札　"+seat.cards.length+"枚",x+55,y,43,white,"left","Heavy",343);
  d.text(gearLine(seat),x+w-3,y,36,pale,"right","Heavy",w-(before ? 600 : 427));
}

const hints: Partial<Record<Kind, string>> = {
  rod: "釣り 2〜5", flask: "水汲み 2倍", gun: "弾で射撃", bullet: "銃と射撃", shield: "1発防ぐ",
  brush: "交換は可", key: "交換は可", ticket: "交換は可", game: "交換は可", pants: "交換は可",
  club: "投票 2票", orb: "最後に投票", plank: "いかだ＋1", matches: "飲食を安全に", venom: "マヒを防ぐ",
  pendulum: "行動指定", light: "山札を見る", basket: "全員に配給", coffee: "行動＋1",
  bbq: "死者を食料に", barometer: "天候を見る", pills: "１枚ずつ奪う", scope: "手札を見る",
  shell: "指名を免除", clock: "次の長を選ぶ", doll: "1人復活", dirty: "水1・マヒ", rotten: "食1・マヒ",
};

export const brief = (kind: Kind) => hints[kind] ?? hellapagosCards[kind].hint;

function flagColor(card: SeatInfo["cards"][number]) {
  return card.modes.includes("shoot") ? "#c32439" : card.usable ? "#046157" : "#435266";
}

// 重複は枚数を出す。多いときは段数を増やして、最後の札まで省略しない。
export function deck(d: Director, seat: SeatInfo, x: number, y: number, w: number, h: number) {
  const cards = groups(seat);
  if (!cards.length) {
    d.rect(x,y+6,w,h-12,"#ffffff0c",19,"#ffffff4a",3);
    d.text("手札なし",x+w/2,y+h/2,59,pale);
    return;
  }
  const rows = Math.ceil(cards.length / Math.max(4,Math.floor(w/183)));
  const cols = Math.ceil(cards.length/rows);
  const compact = rows > 1 || h < 245;
  const gap = 14, width = Math.min(compact ? 362 : 322, (w - gap*(cols-1))/cols);
  const height = (h-gap*(rows-1))/rows;
  for (const [i,c] of cards.entries()) {
    const col = i % cols, row = Math.floor(i / cols);
    const left = x + (width+gap)*col;
    const dy = y + (height+gap)*row + (1-pop((d.t-.028*i)/.36))*17;
    const cx = left + width/2;
    const flag = flagColor(c);
    const fw = width-14;
    plate(d,left,dy,width,height,paper,16);
    if (c.modes.includes("shoot")) d.rect(left,dy,width,height,"#ff36360d",16,red,6);
    if (compact) {
      const icon = Math.min(height*.62,width*.28,88);
      const wide = width > 228;
      d.item(c.kind, left+icon/2+6, dy+height*.355,icon);
      const line = c.name + (c.count > 1 ? "×"+c.count : "");
      d.text(line,left+icon+8,dy+height*.222,34,navy,"left","Heavy",width-icon-16);
      d.text(wide ? brief(c.kind) : c.flag,left+icon+8,dy+height*.51,28,"#34485a","left","Heavy",width-icon-16);
      d.rect(left+4,dy+height*.69,width-8,height*.31-4,flag,9);
      d.text(wide ? c.flag : brief(c.kind),cx,dy+height*.83,Math.min(32,height*.27),white,"center","Heavy",fw);
    } else {
      const icon = Math.min(146,height*.438,width*.71);
      d.item(c.kind,cx,dy+height*.247,icon);
      if (c.count > 1) {
        d.rect(left+width-75,dy+7,68,46,navy,11);
        d.text("×"+c.count,left+width-41,dy+30,35,sun);
      }
      d.text(c.name,cx,dy+height*.548,43,navy,"center","Heavy",fw-5);
      d.text(brief(c.kind),cx,dy+height*.712,36,"#374253","center","Heavy",fw-8);
      d.rect(left+4,dy+height*.811,width-8,height*.189-4,flag,12);
      d.text(c.flag,cx,dy+height*.9,35,white,"center","Heavy",fw-6);
    }
  }
}

// 幅に余裕があれば道具の絵も添える。最大枚数の行は二段にし、全員同じ並び順に保つ。
export function strip(d: Director, seat: SeatInfo, x: number, y: number, w: number, h: number, draw = false, highlight?: Kind) {
  const rows = cardRows(seat,w,Math.max(1,Math.min(6,Math.floor(w/220))));
  if (!rows.length) return void d.text("手札なし",x+10,y,36,pale,"left");
  const height = Math.min(h/rows.length,84);
  rows.forEach((line,i) => line.forEach(({card,text,x:dx,w:space}) => {
    const left = x+dx;
    const mid = y + (i-(rows.length-1)/2)*height;
    const icon = Math.max(0,Math.min(height-14,space*.35,66,Math.max(39,space-28-text.length*32)));
    const active=highlight===card.kind;
    const strong = active || (!d.c.highlights?.length && draw && card.drawn);
    const unavailable=d.c.scene==="rescue"&&!card.usable;
    if(active)d.rect(left-3,mid-height/2,space-4,height,navy,14,white,6);
    d.rect(left,mid-height/2+3,space-10,height-6,unavailable?"#425264":strong ? sun : paper,12);
    if(unavailable)d.text("×",left+icon/2+6,mid,40,pale);
    else d.item(card.kind,left+icon/2+6,mid,icon);
    d.text(text,left+icon+11,mid,Math.min(38,height*.76),unavailable?pale:edge,"left","Heavy",space-icon-28);
  }));
}

// ここで意味を持つ札だけを、持ち主と一緒に見せる。複数の人は必ず着席順。
function highlights(d:Director){
  const entries=d.c.highlights!;
  sceneBase(d);
  const seats=d.replay.ids.filter(id=>entries.some(v=>v.id===id));
  const w=Math.min(W/seats.length,962);
  if(d.c.title)d.text(d.c.title,W/2,169,77,white,"center","Display",1272,15,edge);
  for(const [i,id] of seats.entries()){
    const cards=entries.filter(v=>v.id===id);
    const x=W/2+(i-(seats.length-1)/2)*w;
    const y=483;
    const size=Math.min(365,(w-254)/cards.length*.85);
    const single=seats.length===1;
    const offset=single?440:w*.224;
    const px=x-offset;
    pawn(d,id,px,638,single?492:335,.51,{mute:true});
    label(d,id,px-94,710,188,74);
    const start=x+(single?244:w*.238)-(cards.length-1)*size*.5;
    for(const [j,{kind,at}] of cards.entries()){
      const t=at===0 ? 1 : d.t-at;
      const k=start+j*size;
      const visible=t>=0;
      d.group(()=>{
        d.g.translate(k,y);
        const width=.06+.94*ease(Math.abs(t)/.155);
        d.g.scale(width,1);
        if(!visible){
          plate(d,-size*.46,-size*.58,size*.92,size*1.16,"#233755",24);
          d.star(0,0,size*.244,aqua);
        } else islandCard(d,kind,0,0,size*.92,width>.65?cardName(kind):"");
      });
    }
  }
}

function thought(d:Director){
  const {c,focus}=d;
  const who=palette[player(focus)];
  const related=c.topicCard;
  d.shade(0,0,W,floor,["#1d0d34ed",who.dark+"9b","#190f2ef7"]);
  d.group(()=>{
    d.g.translate(W/2,513);
    d.g.rotate(.06*d.t);
    for(let i=0;i<29;i++){
      d.g.rotate(Math.PI*2/29);
      d.shape([0,0,1257,0,1257,88],"#ffffff09");
    }
  });
  const x=related?655:W/2;
  tab(d,62,99,413,87,ja(focus)+"の心の声",who.color);
  pawn(d,focus,x,780,740,related ? .61 : .11);
  if(related)islandCard(d,related,1351,c.title?385:435,390,cardName(related));
  if(c.title)d.text(c.title,1351,725,62,white,"center","Display",921,10,edge);
}


// ４枚とも読めるまま、この人の作戦に関わる１枚だけを手前に出す。
function closeHand(d: Director) {
  const { c }=d;
  const { id }=c.highlights![0];
  const hand=d.state.hands[d.replay.ids.indexOf(id)];
  const color=palette[player(id)].color;
  const mark=c.highlights!.filter(k=>d.t>=k.at).at(-1);
  sceneBase(d);
  const title=c.page===2?ja(id)+"の初期手札":c.title??ja(id)+"の手札　"+hand.length+"枚";
  d.text(title,W/2,167,82,color,"center","Display",1205,14,edge);
  pawn(d,id,264,605,359,.91);
  label(d,id,156,680,216,81);
  for(const [i,card] of hand.entries()){
    const x=1201+(i%4-(Math.min(hand.length-4*Math.floor(i/4),4)-1)/2)*342;
    const k=card.kind===mark?.kind?pop((d.t-mark.at)/.32):0;
    if(hand.length>4){
      const y=i<4?378:664;
      if(k>0)d.rect(x-159,y-134,318,268,sun,24);
      plate(d,x-151,y-127,302,254,k>0?paper:"#d1e0e8",20);
      d.item(card.kind,x,y-38,165);
      d.text(cardName(card.kind),x,y+77,55,edge,"center","Display",277);
      continue;
    }
    const y=493-37*k;
    if(k>0)d.rect(x-154,y-189,308,378,sun,27);
    islandCard(d,card.kind,x,y,274+12*k,cardName(card.kind),k>0?paper:"#d1e0e8");
    if(k>0)d.shape([x-31,y+230,x,y+193,x+31,y+230],sun);
  }
}

export function inventory(d: Director) {
  if (d.c.page===2 || d.c.page===3) return closeHand(d);
  if (d.c.page===1 && d.c.highlights?.length) return highlights(d);
  header(d,d.b,d.c.label ?? "手札一覧");
  d.rect(0,top,W,floor-top,"#07192ce9");
  const lead = 107;
  const row = 121;
  const mark=d.c.highlights?.filter(v=>d.t>=v.at).at(-1);
  const focus=mark?.id??d.c.focus;
  d.text(d.c.title ?? "全員の手札",60,164,50,white,"left","Display",530);
  if(mark){
    label(d,mark.id,603,165,156,62);
    d.item(mark.kind,829,165,83);
    d.text(cardName(mark.kind),898,165,53,white,"left","Display",529);
  }else{
    lanyard(d,644,165,sun);
    d.text("手札は原則、本人だけの秘密",687,164,36,sun,"left","Heavy",716);
  }
  d.text("公開装備",1693,164,37,aqua);
  for (const [i,id] of d.replay.ids.entries()) {
    const seat = atSeat(d.replay,d.e.position,id);
    const dead = !!d.b.seats[i].death, color = palette[player(id)].color;
    const y = top + lead + (i+.41)*row;
    const x = 45 + 43*(1-ease((d.t-i*.035)/.38));
    d.rect(x,y-56,1827,112,focus === id ? color+"3d" : i%2 ? "#ffffff0d" : "#061525e3",15,
      focus === id ? color : "#344b60",focus === id ? 4 : 2);
    pawn(d,id,x+64,y+45,97,.24,{out:dead});
    d.text(ja(id),x+129,y,48,dead ? pale : color,"left","Display");
    d.text(dead ? "脱落" : d.b.seats[i].recoverDay ? "マヒ" : seat.cards.length+"枚",x+238,y,36,white);
    if (!dead) strip(d,seat,x+306,y,1163,105,true,mark?.id===id ? mark.kind : undefined);
    else d.text(d.b.seats[i].death!.day+"日目　"+d.b.seats[i].death!.reason,x+339,y,37,pale,"left");
    d.rect(x+1490,y-42,2,84,"#41566c");
    const items = [...new Set(seat.gear)];
    if (!items.length) d.text("—",x+1643,y,39,pale);
    else {
      const names = items.map(k => cardName(k)+(seat.gear.filter(g => g===k).length>1 ? "×"+seat.gear.filter(g=>g===k).length : ""));
      const lines = names.length > 2 ? [names.slice(0,2),names.slice(2)] : [names];
      lines.forEach((ns,k) => d.text(ns.join("・"),x+1656,y+(k-(lines.length-1)/2)*42,37,aqua,"center","Heavy",289));
    }
  }
}

export function focusHand(d: Director) {
  const { focus, e, c, b } = d;
  if(c.scene==="aside")return thought(d);
  const seat = atSeat(d.replay,e.position,focus);
  const color = palette[player(focus)].color;
  header(d,b,c.label ?? phaseLabelForSeat(seat));
  d.rect(0,top,W,floor-top,"#07162bc2");
  d.shape([0,top,612,top,490,floor,0,floor],color+"41");
  label(d,focus,107,206,333,81,"の視点");
  pawn(d,focus,275,784,488,.76);
  heading(d,seat,649,204,1180);
  deck(d,seat,642,266,1193,324);
  if (c.title) d.text(c.title,644,674,49,color,"left","Display",1193);
  if (c.detail) d.text(c.detail,645,760,39,white,"left","Heavy",1192);
}

function phaseLabelForSeat(seat: SeatInfo) {
  return seat.hasTurn ? "手番" : "個人画面";
}
