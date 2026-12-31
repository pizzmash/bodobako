import type { Piece } from "../../../core/film/cast.js";
import { clamp, ease, pop } from "../../../core/film/paint.js";
import { dealTable } from "./action.js";
import { Art, deep, gold, navy, white, palette } from "./art.js";
import { revealFrame, snipFrame, type Clip } from "./script.js";
import { headline, mark, score } from "./stage.js";

// 例に使う２人と札は図解専用。本番の手札・発言・切断履歴には触れない。
const pi = Math.PI;
const center = (i:number) => 960+(i-2)*202;
const since = (c:Clip,f:number) => f-(c.cues[c.point??1]?.begin??0);
function pair(a:Art, redFirst:boolean, pass:boolean, time:number) {
  for (const [id,x] of [["RED",255],["BLUE",1665]] as const) {
    const left=id==="RED";
    a.actor(id,x,665,345,{face:left?.67:-.67,time,tilt:left?.035:-.035});
    if(pass) a.badge(id,x,731);
    else mark(a,id,x,731,.97,redFirst===left?" が切る":" の札");
  }
}

function cutExample(a:Art,c:Clip,f:number,t:number) {
  const choose=c.example==="choose" || c.example==="reply", hit=c.example==="hit";
  const fromLeft=hit || c.example==="choose";
  const open=revealFrame(c), snip=snipFrame(c);
  const on=!choose && f>=open;
  const target=fromLeft?2:1;
  const move=choose?ease(since(c,f)/13):1;
  const zoom=choose?0:ease(f/Math.min(14,snip-3));
  const y=474-30*move;
  const w=171+112*zoom;
  const x=center(target)+(960-center(target))*zoom;
  pair(a,fromLeft,false,t);
  score(a,fromLeft && !on?0:1,hit && on?f-open:0);
  const label=fromLeft?(on?"解除が１枚！":"赤が青の１枚を選ぶ"):(on?"空振りも１回":"青が赤の１枚を選ぶ");
  headline(a,label,960,163,63,1130,navy);
  for(let i=0;i<5;i++) {
    if(i===target) continue;
    a.alpha((1-zoom)*(1-.44*move),()=>a.card(center(i),474,171,null,i+1,t));
  }
  a.alpha((1-zoom)*move,()=>a.rect(x-103,y-150,206,312,gold,25));
  a.at(x,y,1,()=>{
    const flip=choose?0:clamp((f-open+5)/10);
    a.g.scale(Math.max(.025,Math.abs(Math.cos(flip*pi))),1);
    a.card(0,0,w,on?(hit?"defuse":"silent"):null,target+1,t,choose?0:clamp((f-snip)/4));
  });
  if(choose) {
    a.pliers(fromLeft?255:1665,177,145,.82,fromLeft?-.46:.46);
    a.alpha(move,()=>headline(a,fromLeft?"青の３番":"赤の２番",960,712,64,673,navy));
  } else if (!on) {
    const dir=hit?-1:1;
    const u=ease(f/(snip-2));
    const withdraw=ease((f-snip-2)/7);
    const tip=x+w*61/202;
    a.alpha(1-withdraw,()=>a.pliers(tip*u+(960+dir*705)*(1-u)+dir*218*withdraw,
      177*(1-u)+y*u+110*withdraw,145+94*u,1-ease((f-snip+3)/3),dir*(.46-1.13*u)));
    if(f>=snip) a.alpha(1-clamp((f-snip)/6),()=>a.rays(tip,y,99,gold,.24,8));
  } else {
    if(hit) a.impact(x,y,f-open,true);
    headline(a,hit?"警察はあと４枚":"解除は増えない",960,737,56,770,navy);
  }
}

function exchange(a:Art,c:Clip,f:number,t:number) {
  const toBlue=c.example==="pass";
  pair(a,toBlue,true,t);
  score(a,1);
  const u=ease((f-4)/25);
  const p=toBlue?u:1-u;
  a.pliers(255+1410*p,177-25*Math.sin(p*pi),145,.84,p-.5);
  headline(a,"切られた人が",960,363,72,886,navy);
  headline(a,"次に切る",960,475,97,825,navy);
  a.at(960,658,pop((f-20)/10),()=>{
    a.rect(-238,-61,476,122,navy,35);
    a.text(toBlue?"次は青":"次は赤",0,-5,75,toBlue?palette.BLUE.color:palette.RED.color,"center","Display");
  });
}

// 直前に見せた赤→青、青→赤の２手から、同じ２人だけでも５手になる例。
// ５回の合計を数えた後に、各回のニッパー係を字幕に合わせて左から示す。
export function fiveCuts(c: Pick<Clip, "frames" | "cues">) {
  const count = c.cues[1]?.begin ?? c.frames * .21;
  const owners = c.cues[2]?.begin ?? count + (c.frames - count) * .5;
  return (["RED", "BLUE", "RED", "BLUE", "RED"] as const).map((cutter, i) => ({
    cutter,
    appear: i < 2 ? 0 : Math.round(count + (owners - count) * (i - 2) / 3),
    label: Math.round(owners + (c.frames - owners) * i / 8),
  }));
}

export function example(a:Art,ids:Piece[],c:Clip,f:number,t:number) {
  const k=c.example;
  if(k==="deck"){
    headline(a,"５人で使う２５枚",960,176,72,1250,navy);
    for (const [i,kind] of (["defuse","boom","silent"] as const).entries()) {
      const x=960+(i-1)*480;
      const start=[0,Math.round((c.cues[1]?.begin??72)*.58),c.cues[1]?.begin??72][i];
      a.at(x,439,pop((f-start+1)/13),()=>{
        a.card(0,i===2?-14*Math.sin(pi*clamp((f-start-20)/60)):0,209,kind,null,t);
        a.text(["５枚","１枚","１９枚"][i],0,275,72,navy,"center","Display");
      });
    }
  }
  if(k==="hand" || k==="offer"){
    const u=k==="offer"?1:ease(since(c,f)/12);
    a.actor("BLUE",1520,646,416,{time:t,face:-.57});
    a.badge("BLUE",1520,717,1.06);
    a.alpha(1-u,()=>{
      headline(a,"青にわかる内訳",711,190,70,1060,navy);
      for (const [i,kind] of (["defuse","silent"] as const).entries()) {
        const x=711+418*(i-.5);
        a.card(x,437,214,kind,null,t);
        a.text(i?"４枚":"１枚",x,711,65,navy,"center","Display");
      }
    });
    a.alpha(u,()=>{
      headline(a,k==="offer"?"青の申告　解除１枚":"どこにある？",711,190,70,1060,navy);
      for(let i=0;i<5;i++)a.card(711+214*(i-2)*u,450,174,null,i+1,t,0,(i-2)*.14*(1-u));
      if(k==="hand") a.text("位置は青にも秘密",711,699,59,navy,"center","Heavy");
      else a.alpha(ease(since(c,f)/10),()=>{
        a.rect(329,637,764,120,navy,36);
        a.text("ウソもＯＫ",711,690,65,gold,"center","Display");
      });
    });
  }
  if(k==="choose" || k==="reply" || k==="hit" || k==="miss") cutExample(a,c,f,t);
  if(k==="pass" || k==="return") exchange(a,c,f,t);
  if(k==="five"){
    score(a,1);
    headline(a,"合計５回 ＝ １ラウンド",960,182,70,1470,navy);
    for (const [i, { cutter, appear, label }] of fiveCuts(c).entries()) {
      const x = 960 + 305 * (i - 2);
      a.at(x, 432, appear === 0 ? 1 : pop((f - appear + 1) / 11), () => {
        a.card(0, 0, 198, i ? "silent" : "defuse", null, t);
        a.text((i + 1) + "回目", 0, 215, 52, navy, "center", "Heavy");
      });
      mark(a, cutter, x, 749, .84 * pop((f - label + 1) / 10), "が切る");
    }
  }
  if(k==="redeal") {
    dealTable(a,ids,4,f,t,"残り２０枚を混ぜる",undefined,true);
    score(a,1);
  }
  if(k==="rounds") {
    headline(a,"５回ずつ、最大４ラウンド",960,185,72,1460,navy);
    // ３枚、２枚の順に手札を見る。回数を説明する時には第１から４つを数え直す。
    const perRound=c.cues[c.point??1]?.begin??75;
    const total=c.cues[(c.point??1)+1]?.begin??perRound+37;
    const last=(c.point??1)>1?c.cues[c.point!-1].begin:perRound*.54;
    for(let i=0;i<4;i++) {
      const x=960+401*(i-1.5), count=5-i;
      const start=i===3?last:i*5;
      const focus=(i===2&&f<last) || (i===3&&f>=last);
      const countAt=i===0?perRound:total+(i-1)*13;
      const light=f<perRound?Number(focus):ease((f-countAt)/12);
      a.at(x,460-15*light,pop((f-start+2)/13),()=>{
        a.rect(-183,-163,366,330,white,32,navy,5);
        a.alpha(light,()=>a.rect(-183,-163,366,330,gold,32,navy,5));
        a.text(i===3?"最終":"第"+(i+1),0,-103,50,navy,"center","Display");
        for(let j=0;j<count;j++) {
          const d=j-(count-1)*.5;
          a.card(57*d,1+2*d*d,74,null,null,t,0,d*.11);
        }
        a.text("１人"+count+"枚",0,108,48,navy,"center","Heavy");
      });
    }
    a.alpha(ease((f-perRound)/10),()=>{
      a.rect(343,676,1234,114,deep,31);
      a.alpha(1-ease((f-total-17)/6),()=>a.text("１ラウンドに５回",960,730,64,white,"center","Display",1140));
      a.alpha(ease((f-total-23)/11),()=>a.text(c.title??"最大２０回",960,730,64,gold,"center","Display",1140));
    });
  }
}
