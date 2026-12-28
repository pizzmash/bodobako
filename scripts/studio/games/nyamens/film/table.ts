import { type Piece, isPiece } from "../../../core/film/cast.js";
import { type Paint, gold, clamp, ease, pop } from "../../../core/film/paint.js";
import { type State, duty, lane } from "../game.js";
import type { Replay } from "../replay.js";
import { type Art, arrow, bright, card, center, col, copper, coral, deep, graphic, ink, jade, lerp, mascot, name, plate, screw, smooth, stroke, tag } from "./art.js";
import { contact, flipFrame, stepLength, swapFrame, type Clip } from "./script.js";

export interface Frame {
  d: Paint; r: Replay; c: Clip; art: Art; f: number; time: number; s: State; before: State;
  level: number; ids: Piece[];
}

export const cueStart=({c}:Frame)=>c.cue===undefined?0:c.cues[c.cue].begin;

export function progress(s: State) { return s.track.up.length+s.track.down.length+s.burnedCards.length; }

export function counter(d: Paint,s: State,alarm: boolean) {
  d.text("修理  "+progress(s)+" / 30",380,815,35,bright,"right");
  d.text("山札  "+s.drawPile.length+"枚",1540,815,35,alarm ? "#ffc3a9" : bright,"left");
}

export function header({d,c,s,before}: Frame, label: string, hud = true, active = true) {
  const title = c.tag ?? label;
  const w=Math.max(272, Math.min(635, title.length * 48+104));
  d.shape([0,23,w,23,w-38,112,0,112],deep);
  d.shape([0,19,w,19,w-38,105,0,105],c.night?coral:gold);
  d.text(title,(w-23)/2,60,48,deep,"center","Display",w-83);
  const hasDuty=active && s.phase!=="vote" && s.phase!=="finished" && s.phase!=="role-reveal";
  if (hasDuty) tag(d,duty(c.scene==="roll"?before:s) as Piece,w+128,63,60,true);
  if (c.together) {
    const left=w+(hasDuty?255:10), end=hud?973:1410;
    const size=Math.min(293,end-left);
    d.rect(left,31,size,65,deep,22,"#acd8e1",2);
    d.text("みんなの提案",left+size/2,62,40,"#bcf1f4","center","Heavy",size-17);
  }
  if (!hud) return;
  const values=[s.track.up.at(-1),s.track.recycleBox,s.track.down.at(-1)];
  d.rect(999,20,873,91,"#051620e5",25,"#76918e",2);
  for (const [i,value] of values.entries()) {
    const x=1140+288*i;
    if (i) stroke(d,[x-143,38,x-143,92],"#c6fff42c",2);
    d.text(["↑アップ","箱","↓ダウン"][i],x-45,63,37,[jade,gold,copper][i],"center","Heavy",151);
    d.text(value??"空",x+79,64,value?63:40,bright,"center",value?"Digits":"Heavy",85);
  }
}

function rack(d: Paint, s: State, active: string, flash: number, skip?: string) {
  const {track}=s;
  const cards=[track.up.at(-1),track.recycleBox,track.down.at(-1)];
  plate(d,496,143,1262,341,"#9d633c","#402b27",32);
  d.rect(506,151,1242,322,"#c88a52",26,"#ffdc96",4);
  for (const x of [527,1728]) for (const y of [172,453]) screw(d,x,y,11,x/99+y/87);
  for (const [i,key] of (["up","recycle","down"] as const).entries()){
    const x=slot(key), color=[jade,gold,copper][i], v=cards[i];
    const lit=active===key;
    d.rect(x-174,171,348,282,["#103b37","#26303c","#482d2b"][i],20,lit?bright:deep,lit?8:5);
    d.rect(x-167,177,334,62,color,14);
    d.text(["↑ アップ","リサイクル箱","↓ ダウン"][i],x,205,40,ink,"center","Heavy",310);
    if (lit) d.group(()=>{
      d.g.globalAlpha=.10+flash*.22;
      d.rect(x-168,240,336,208,color,14);
    });
    if (v && skip!==key) {
      if (key!=="recycle") {
        const history=track[key].slice(-3,-1);
        for (const [j,past] of history.entries()) {
          const y2=history.length===1?344:302+j*85;
          d.rect(x-147,y2-30,66,62,"#0000004f",10,"#ffffff32");
          d.text(past,x-114,y2,44,"#c9e2df","center","Digits",57);
        }
      }
      card(d,v,x,345,128*(1+.12*flash*Number(lit)));
    } else if (!v) {
      d.rect(x-62,266,124,164,"#06192850",12,"#bfdbce52",3);
      d.text("空",x,344,48,"#bad1cc");
    }
  }
}

function slot(key: string) {
  return key==="up" ? 744 : key==="down" ? 1510 : 1127;
}

export function repair(fr: Frame) {
  const { d,r,c,f,s,time,before,level }=fr;
  const placing=c.scene==="place", opening=c.scene==="open", swap=c.scene==="swap";
  const per=stepLength(c), n=(c.end??c.turn)-c.turn+1, index=Math.min(Math.floor(f/per),n-1);
  const t=c.turn+index, source=r.positions[t-1], move=r.rounds[t-1].steps[0]?.move;
  const local=f-index*per, hit=contact(per);
  const flying=placing && local<hit;
  const arrival=placing ? local-hit : swap ? f-swapFrame : -99;
  const flash=arrival>=0 ? 1-clamp(arrival/11) : 0;
  const show=placing ? r.positions[flying?t-1:t] : swap && f<swapFrame ? before : s;
  const key=move?.type==="place-card" ? move.destination : move?.type==="tuning-swap" ? move.trackChoice : "";
  const prev=placing ? source : opening||swap ? before : s;
  const focus = (c.focus ?? (isPiece(c.speaker)?c.speaker:duty(prev))) as Piece;
  const isDuty = focus===duty(prev);
  const head=c.scene==="board"&&c.target?"提案":opening?"一斉公開":swap?"チューニング":placing?"修理":"修理台";
  header({...fr,s:prev},head,false,false);
  d.text(c.title??(swap?"手札と交換":opening?(move?.type==="shirokuma-target"?"無作為に１枚":"誰の札かは秘密"):placing?"当番が１枚ずつ配置":"公開された札"),
    1127,68,60,bright,"center","Heavy",1320);
  rack(d,show,placing||swap?key:c.target&&f>=cueStart(fr)?c.target:"",flash,swap && f<swapFrame ? key:undefined);
  mascot(d,focus,263,518,347,{time,face:.68,mood:c.mood,level,tilt:flying?-.037:0},isDuty);
  tag(d,focus,263,590,70,isDuty);
  if (swap && move?.type==="tuning-swap") {
    const p=smooth((f-3)/(swapFrame-3)),old=before.track[move.trackChoice].at(-1)!;
    const x=slot(move.trackChoice),dx=1118;
    d.text("当番の手札",dx-166,630,42,jade,"right");
    if (f<swapFrame) {
      card(d,old,lerp(x,dx,p)+123*Math.sin(p*Math.PI),lerp(345,634,p),lerp(128,160,p),.12*Math.sin(p*Math.PI));
      card(d,move.replacementCard,lerp(dx,x,p)-123*Math.sin(p*Math.PI),lerp(634,345,p),lerp(160,128,p),-.12*Math.sin(p*Math.PI));
    } else card(d,old,dx,634,160);
  } else {
    const cards=placing ? source.revealedCards! : s.revealedCards ?? c.cards ?? [];
    const width=Math.min(c.detail?155:165,1050/Math.max(1,cards.length));
    const midpoint=1127, cy=c.detail?625:641;
    for(const [i,v] of cards.entries()){
      const x=center(i,cards.length,width+34,midpoint);
      if (placing && move?.type==="place-card" && move.card===v)continue;
      const p=opening ? smooth((f-5)/(2*(flipFrame-5))) : 1;
      let x2=x;
      if (placing && move?.type==="place-card" && !flying) {
        const index2=cards.filter(k=>k!==move.card).indexOf(v);
        x2=lerp(x,center(index2,cards.length-1,width+34,midpoint),smooth((local-hit)/(per-hit-2)));
      }
      const fade=opening?Math.max(0,1-f/8):0;
      card(d,v,lerp(x2,midpoint,fade),cy,width,fade*(i-2)*.11,opening?-Math.cos(p*Math.PI):1,c.feature===v?gold:undefined);
    }
    if(c.scene==="board"&&!cards.length){
      const up=show.track.up.at(-1),down=show.track.down.at(-1);
      const text=[up===undefined?"どの数字もＯＫ":up===30?"置けない":(up+1)+" 以上",
        show.track.recycleBox===null?"空き１枚":"使用中",down===undefined?"どの数字もＯＫ":down===1?"置けない":(down-1)+" 以下"];
      for(const [j,k] of ["up","recycle","down"].entries()){
        const hue=[jade,gold,copper][j],x=slot(k);
        arrow(d,x,569,x,505,hue,15);
        d.text(text[j],x,648,61,hue,"center","Heavy",335);
      }
    }
    if(c.scene==="board"&&c.target&&c.feature&&f>=cueStart(fr)){
      const dest=slot(c.target), x=center(cards.indexOf(c.feature),cards.length,width+34,midpoint);
      const a=cy-width*.72, k=ease((f-cueStart(fr))/11), y=443;
      arrow(d,x,a,lerp(x,dest,k),lerp(a,y,k),gold,17);
    }
    if (flying && move?.type==="place-card") {
      const x=center(cards.indexOf(move.card),cards.length,width+34,midpoint);
      const p=smooth((local-1)/(hit-1)), jump=Math.sin(p*Math.PI);
      card(d,move.card,lerp(x,slot(key),p),lerp(cy,345,p)-jump*76,lerp(width,128,p)+24*jump,jump*.09,1,gold);
    }
    if (placing && !flying && !show.revealedCards?.length && move?.type==="place-card") {
      d.text(move.card+"  →  "+lane[move.destination],midpoint,636,66,bright,"center","Display");
    }
  }
  if (c.detail) d.text(c.detail,1118,773,39,gold,"center","Heavy",1275);
  return show;
}

export function group(fr: Frame) {
  const {d,c,time,level,ids,art,s,f}=fr;
  const five=c.scene==="seats", title=c.scene==="title";
  const speaker=isPiece(c.speaker) ? c.speaker : c.focus;
  if (title) {
    d.text("ＡＩ５人の正体隠匿戦",960,126,62,jade,"center","Heavy");
    const z=.84+.16*pop(f/15);
    d.text("ニャーメンズ",960,286,175*z,gold,"center","Display",1255,15,deep);
    for(const x of [316,1604]) { d.star(x,282,49*z,gold); d.star(x+46,240,16,bright); }
  } else {
    header(fr,c.stage==="debate"?"投票前の相談":c.stage==="salon"?"感想戦":c.stage==="interview"?"個別取材":"相談",c.show!=="blind",c.show!=="blind");
    if (c.title) d.text(c.title,960,213,67,bright,"center","Display",1675,6,deep);
    if (c.detail) d.text(c.detail,960,313,49,gold,"center","Heavy",1640);
  }
  const showCounts=c.show==="counts" || c.show==="blind";
  if (five && s.revealedCards?.length && c.cards && !c.detail) {
    for (const [j,n] of c.cards.entries()) card(d,n,center(j,c.cards.length,137),c.title?342:288,103,0,1,c.feature===n?gold:undefined);
  }
  for (const [i,id] of ids.entries()) {
    const active=id===speaker, partner=c.to.includes(id);
    const x=center(i,5,338), target=c.to.length ? ids.indexOf(c.to[0]) : 2;
    const face=active ? Math.sign(target-i)*.60 : (speaker ? Math.sign(ids.indexOf(speaker)-i) : Math.sign(2-i))*.64;
    const y=title?686:showCounts?593:676;
    const entrance=title ? .82+.18*pop((f-2*i)/13) : 1;
    const z=title ? 275 : showCounts ? active?256:210 : active ? 300 : partner ? 275 : 243;
    if (!title && (active || partner)) {
      d.group(()=>{
        const g=d.g;
        const shine=g.createRadialGradient(x,y-110,15,x,y-110,205);
        shine.addColorStop(0,col(id)+"77");shine.addColorStop(1,col(id)+"00");
        g.fillStyle=shine;g.fillRect(x-210,y-320,420,420);
      });
    }
    const mood=title ? (["happy","calm","surprised","worried","confident"] as const)[i] : active?c.mood:undefined;
    const tool=s.phase!=="vote" && s.phase!=="finished" && id===duty(s);
    mascot(d,id,x,y-Number(active)*level*7,z*entrance,{face,mood,time,level:active?level:0,
      tilt:.018*Math.sin(time*3+i),signal:active&&level>.24},tool);
    tag(d,id,x,y+56,active?64:56,false);
    if (showCounts) {
      const number = c.show==="counts" ? s.selectedCards[id]?.length ?? 0 : s.hands[id].length;
      for(let j=0;j<number;j++)card(d,null,center(j,number,52,x),734,69,0,-1);
      if (!number) d.text("０枚",x,734,39,"#a8bdbd");
    }
  }
  if(c.event) graphic(d,art,c.event,968,301,115);
}

export function closeUp(fr: Frame) {
  const { d,c,s,ids,level,f,time,r }=fr;
  const focus=c.focus??(isPiece(c.speaker)?c.speaker:duty(s) as Piece);
  const other=c.partner??c.to[0];
  const pair=c.scene==="pair";
  const own=c.scene==="hand";
  const stage=c.stage==="debate"?"投票前の相談":c.stage==="salon"?"感想戦":c.stage==="interview"?"個別取材":
    c.source==="privateComment"?"個別コメント":own?"手札":"相談";
  header(fr,stage,c.show!=="blind",c.show!=="blind");
  if (pair && !other) throw Error("２席を指定してください");
  const array=pair ? [focus,other].sort((a,b)=>ids.indexOf(a)-ids.indexOf(b)) : [focus];
  const natural=ids.indexOf(focus)<2 || (ids.indexOf(focus)===2 && c.show!=="face");
  const showInfo=own||!!c.cards||!!c.title;
  const side=natural ? 443 : 1477;
  const mid=natural ? 1318 : 602;
  for (const [j,id] of array.entries()) {
    const active=c.speaker===id || (c.speaker==="NARRATOR" && focus===id);
    const x=pair?(j===0?500:1420):showInfo?side:960;
    const face=Math.sign(960-x)*.58;
    const z=(pair ? active?434:365 : 449)*(1+.024*ease(f/c.frames));
    mascot(d,id,x,652-(active?level*6:0),z,{time,level:active?level:0,mood:active?c.mood:undefined,
      face,tilt:.02*Math.sin(time*3+j),signal:active&&level>.22},s.phase!=="vote"&&s.phase!=="finished"&&duty(s)===id);
    tag(d,id,x,730,74);
  }
  if (pair) {
    const dir=focus===array[0]?1:-1;
    d.group(()=>{
      d.g.translate(960,420);d.g.scale(dir,1);
      for(const n of [-1,0,1]){const x=n*58+8*Math.sin(time*5);stroke(d,[x-12,-32,x+14,0,x-12,32],col(focus),12);}
    });
    if(c.title)d.text(c.title,960,190,54,gold,"center","Heavy",1480,6,deep);
    if(c.detail)d.text(c.detail,960,696,43,gold,"center","Heavy",600);
    return;
  }
  const numbers=own ? [...s.hands[focus]].sort((a,b)=>a-b) : c.cards;
  if (!showInfo) return;
  if (own && !r.positions[c.position].hands[focus]) throw Error("手札がありません");
  d.text(c.title??(own ? name(focus)+"の手札" : "公開札"),mid,numbers?230:368,72,bright,"center","Display",889,6,deep);
  if (numbers) {
    const gap=Math.min(222,917/Math.max(numbers.length,1));
    for (const [j,n] of numbers.entries()) {
      const up=n===c.feature;
      card(d,n,center(j,numbers.length,gap,mid),493-(up?21:0),gap*.84,0,1,up?gold:undefined);
    }
    if (!numbers.length) d.text("手札なし",mid,493,64,bright);
  }
  if (c.detail) d.text(c.detail,mid,numbers?697:505,49,gold,"center","Heavy",915);
  if(own) d.text("見えているのは本人だけ",mid,766,35,"#a9dcd4");
}
