import { ease, gold, type Paint } from "../../../core/film/paint.js";
import { arrow, bright, card, center, col, copper, deep, jade, lerp, mascot, plate, smooth, tag } from "./art.js";
import { die } from "./die.js";
import { rollFrame } from "./script.js";
import { header, type Frame } from "./table.js";

const muted = "#a5c2ca";

// 実戦の手番とは別の「３が出たら」の例。数字札とサイコロの区別を保つ。
function steps(d: Paint, current: number) {
  for (const [i, label] of ["当番が振る", "みんなで出す", "当番が置く", "補充して交代"].entries()) {
    const x = center(i, 4, 435), active = i === current;
    const tone = active ? gold : i < current ? jade : muted;
    plate(d, x - 184, 135, 368, 90, active ? tone : deep, tone, 19);
    d.text(label, x, 180, 46, active ? deep : tone);
    if (i < 3) arrow(d, x + 193, 180, x + 241, 180, i < current ? jade : muted, 9);
  }
}

function seats({d, ids, time}: Frame, dutyIndex: number, bottom: number) {
  for (const [i,id] of ids.entries()) {
    const x = center(i,5,330);
    mascot(d,id,x,bottom,188,{time,face:(2-i)*.25},i===dutyIndex);
    tag(d,id,x,bottom+42,50,i===dutyIndex);
  }
}

function start(fr: Frame) {
  const {d,c,f,ids,time} = fr;
  const elapsed = f - c.cues[1].begin;
  steps(d,0);
  if (elapsed < 0) {
    d.text("修理当番は５人で交代",960,323,65,bright,"center","Display",1630);
    seats(fr,0,575);
    for (let i=0;i<4;i++) {
      const x = center(i,5,330);
      if (f>8+i*8) arrow(d,x+106,489,x+225,489,gold,12);
    }
    d.text("スパナを持っている人が当番",960,750,50,jade);
    return;
  }
  d.text("通常は毎ターン、当番が１回振る",960,282,63,bright,"center","Display",1630);
  mascot(d,ids[0],557,668,320,{time,face:.68,signal:true},true);
  tag(d,ids[0],557,735,60,true);
  die(d,3,elapsed,1200,588,177);
  if (elapsed >= rollFrame) d.text("例　３が出た",1200,759,52,gold);
}

function totals({d,c,f}: Frame) {
  steps(d,1);
  d.text("２～５なら、出た目が全員の合計枚数",960,298,61,bright,"center","Display",1640);
  for (const [i,n] of [2,3,4,5].entries()) {
    const x = center(i,4,435);
    const lit = n===3 && f >= (c.cues[1]?.begin ?? 0);
    plate(d,x-184,365,368,418,deep,lit?gold:"#74959e");
    die(d,n,rollFrame,x,466,129);
    d.text("合計 "+n+" 枚",x,591,52,lit?gold:bright);
    for (let j=0;j<n;j++) {
      const p = ease((f-6-j*3)/9);
      d.group(()=>{
        d.g.globalAlpha = p;
        card(d,null,center(j,n,63,x),696+24*(1-p),58,0,-1);
      });
    }
  }
}

// 紫が２枚、黄が１枚。提出時点では数字を見せない。
function share(fr: Frame) {
  const {d,c,f,ids} = fr;
  steps(d,1);
  if (f < c.cues[2].begin) {
    die(d,3,rollFrame,540,318,99);
    d.text("３なら、どう分ける？",1040,314,64,bright,"center","Display");
  } else {
    plate(d,505,253,910,106,deep,gold,24);
    d.text("２枚",688,306,61,col("PURPLE"));
    d.text("＋",838,306,64,bright);
    d.text("１枚",982,306,61,col("YELLOW"));
    d.text("＝",1113,306,59,bright);
    d.text("３枚",1271,306,67,gold,"center","Display");
  }
  seats(fr,0,566);
  for (const [i,id] of ids.entries()) {
    const x = center(i,5,330);
    const n = id==="PURPLE"?2:id==="YELLOW"?1:0;
    const t = f - c.cues[n===2?0:n===1?1:2].begin - (n===2 ? 21 : 2);
    if (t<0) continue;
    if (n===0) {
      d.text("パス",x,712,52,muted);
      continue;
    }
    for (let j=0;j<n;j++) {
      const p = ease((t-j*6)/11);
      d.group(()=>{
        d.g.globalAlpha = p;
        card(d,null,x-56+center(j,n,79,0),712-37*(1-p),75,0,-1);
      });
    }
    d.text(n+"枚",x+82,712,51,col(id),"center","Heavy",108,4,deep);
  }
}

function repair(fr: Frame) {
  const {d,c,f,ids,time} = fr;
  const place = f-c.cues[1].begin, refill = f-c.cues[2].begin;
  steps(d,refill>=0?3:2);
  if (refill>=0) {
    const pass = refill >= Math.floor((c.cues[2].end-c.cues[2].begin)*.62);
    d.text(pass?"次の人が修理当番に":"置き終えたら、手札を補充",960,313,63,bright,"center","Display");
    seats(fr,pass?1:0,555);
    for(const [i,id] of ids.entries()) {
      const missing=id==="PURPLE"?2:id==="YELLOW"?1:0;
      const x=center(i,5,330);
      for(let j=0;j<3;j++) {
        const add=j>=3-missing, p=add?ease((refill-13-6*j)/13):1;
        d.group(()=>{
          d.g.globalAlpha=p;
          card(d,null,x+(j-1)*68,702+80*(1-p),63,0,-1,add?gold:undefined);
        });
      }
    }
    if(pass)arrow(d,414,461,533,461,gold,13);
    return;
  }
  d.text(place<0?"誰のカードか分からないように混ぜて公開":"当番が置く順番を決める",960,287,60,bright,"center","Display",1700);
  mascot(d,ids[0],337,643,264,{time,face:.5},true);
  tag(d,ids[0],337,707,57,true);
  const gather=smooth((f-4)/16), spread=smooth((f-23)/14);
  const flip=2*smooth((f-36)/11)-1;
  // 公開札の上段から順に下ろす。横移動の途中で見出しや他の札に重ねない。
  const reveal = [4,18,2];
  const ordered = [...reveal].sort((a,b)=>a-b);
  if (place>=0) {
    for (let j=0;j<3;j++) {
      const x=center(j,3,376,1120);
      d.rect(x-69,583,138,194,"#0a2436",16,"#59979b",4);
      if(j)arrow(d,x-246,681,x-130,681,jade,13);
    }
  }
  for(const [i,n] of reveal.entries()){
    const rank = ordered.indexOf(n);
    const t=place-3-rank*15, p=smooth(t/19);
    const from = [864,944,1564][i];
    const x=lerp(lerp(from,1120,gather),center(i,3,376,1308),spread);
    const y=lerp(712,443,gather);
    const placed=center(rank,3,376,1120);
    card(d,n,lerp(x,placed,smooth((t-6)/13)),lerp(y,681,p),lerp(75,128,gather),0,flip,p===1?jade:undefined);
  }
}

function special({d,c,f}: Frame) {
  d.text("１と６だけは特別",960,175,74,bright,"center","Display");
  for(const i of [0,1]){
    const x=center(i,2,858);
    plate(d,x-398,262,796,396,deep,i?gold:"#7ba4ac");
    for(const [j,n] of (i?[1,6]:[2,3,4,5]).entries())
      die(d,n,rollFrame,center(j,i?2:4,172,x),410,134);
    d.text(i?"カードを出さない":"出た目の分だけ出す",x,577,57,i?gold:bright,"center","Heavy",736);
  }
  if(f>=c.cues[1].begin)d.text("リサイクル箱に札があれば、箱が空く",960,750,54,copper);
}

export function turnLesson(fr: Frame) {
  const {lesson:key,show}=fr.c;
  if(key!=="flow" && key!=="share" && key!=="repair" && key!=="special" && !(key==="dice"&&show==="rule"))return false;
  header(fr,"ルール例",false,false);
  if(key==="flow")start(fr);
  else if(key==="dice")totals(fr);
  else if(key==="share")share(fr);
  else if(key==="repair")repair(fr);
  else special(fr);
  return true;
}
