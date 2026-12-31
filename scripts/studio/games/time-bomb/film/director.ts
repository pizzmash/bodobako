import type { Piece } from "../../../core/film/cast.js";
import { fps } from "../../../core/film/format.js";
import { clamp, ease, pop } from "../../../core/film/paint.js";
import type { Replay } from "../replay.js";
import { game } from "../game.js";
import { Art, cyan, gold, ice, name, navy, palette, white } from "./art.js";
import { backdrop, band, banner, halo, headline, roleCard, score, speechMarks, type Theme } from "./stage.js";
import { action, compare, deal, sideOf } from "./action.js";
import { example } from "./example.js";
import type { Program } from "./program.js";
import { displayedRound, handNumber, revealFrame, type Clip } from "./script.js";

const at = (i:number) => 960+335*(i-2);
const point = (c:Clip,f:number) => c.point === undefined ? f : f-c.cues[c.point].begin;
const active = (c:Clip,f:number,id:Piece) => c.speaker===id ? c.amplitude[f-c.lead]??0 : 0;
const key = (c:Clip) => (c.focus??c.speaker) as Piece;

function opening(a:Art, r:Replay, c:Clip, f:number, t:number) {
  if(c.scene==="title"){
    halo(a,434,435,354,t,true);
    a.cable([-60,727,101,749,212,714,303,613],25);
    a.cable([1510,735,1488,835,1789,787,1850,656,1925,497,1865,349,1980,264],28);
    a.at(426,457,.84+.16*pop(f/13),() => a.bomb(0,0,236,t),.045*Math.sin(t*2.7));
    a.at(1250,386,1,() => {
      a.g.transform(1,0,-.09,1,0,0);
      a.text("タイムボム",0,18,178,"#c3731d","center","Display",1125,16,"#c3731d");
      a.text("タイムボム",0,0,178,navy,"center","Display",1125,13,white);
      const two=!!c.gameNo;
      const w=two?711:590;
      a.rect(-w/2,-207,w,83,navy,17);
      a.text(two?"ＡＩ５人　全２戦":"ＡＩ ５人対戦",0,-169,54,white,"center","Display",w-68);
    });
    for (const [i,id] of (r.ids as Piece[]).entries()) {
      a.actor(id,1235+(i-2)*191,702,175*pop((f-3-i*2)/11),{time:t,face:(2-i)*.27});
    }
    return;
  }
  if(c.scene==="example") return example(a,r.ids as Piece[],c,f,t);
  if(c.scene==="match"){
    const second=c.gameNo===2;
    const x=960;
    a.at(x,184,.86+.14*pop(f/13),()=>{
      a.ribbon(-300,-74,600,153,navy,36);
      a.text(second?"第２戦":"第１戦",0,-6,96,white,"center","Display");
    },-.035);
    headline(a,c.title??"誰を信じる？",x,378,89,1650,navy);
    for(const [i,id] of (r.ids as Piece[]).entries()){
      const u=pop((f-2-i*2)/11);
      a.actor(id,at(i),703,239*u,{time:t,face:(2-i)*.22});
      a.at(at(i),742,u,()=>a.badge(id,0,0,.75));
    }
    return;
  }
  if(c.scene==="how"){
    headline(a,"ほかの人のカードを１枚",960,180,71,1330,navy);
    const hit=c.sounds[0].frame, elapsed=f-hit;
    const u=ease((f-.35*hit)/17), move=ease((elapsed+28)/24), withdraw=ease((elapsed-5)/16);
    for (let i=0;i<5;i++){
      const selected=i===2;
      const x=960+(i-2)*294;
      const y=selected?521-59*u:521;
      a.alpha(selected?1:1-.48*u,()=>a.card(x,y,selected?224+40*u:224,null,i+1,t,selected?clamp(elapsed/4):0));
    }
    a.alpha(1-withdraw,()=>a.pliers(1442-400*move+225*withdraw,321+141*move+96*withdraw,
      285+58*move,1-ease((elapsed+4)/4)+.6*withdraw,-.78));
    if(elapsed>=0) a.alpha(1-elapsed/6,()=>a.rays(1043,462,96,gold,.2,7));
    return;
  }
  if(c.scene==="police" || c.scene==="bomber"){
    const good=c.scene==="police";
    const shot=point(c,f);
    halo(a,455,444,333,t,true);
    if(good) a.shield(455,444+6*Math.sin(t*2),224);
    else a.bomb(445,488+6*Math.sin(t*2),206,t);
    const x=1252;
    a.rect(x-410,127,820,118,navy,32);
    a.text(good?"時空警察　３人":"ボマー団　２人",x,183,68,good?cyan:"#ff9481","center","Display");
    if(c.hide){
      headline(a,c.title!,x,442,78,956,navy);
      if(c.detail) headline(a,c.detail,x,586,76,956,"#b73439");
    } else if(good) {
      for(let j=0;j<5;j++) {
        const p=ease((shot-j*4)/8);
        a.card(x+(j-2)*175,464-12*p,141,p>.45?"defuse":null,null,t,0,(j-2)*.042);
      }
      a.alpha(ease(shot/7),() => headline(a,c.title??"解除を５枚！",x,683,82,995,navy));
    } else {
      a.card(918,463,193,"boom",null,t);
      a.alpha(c.point === undefined ? 1 : ease(shot/8),() => headline(a,c.title??"１枚で爆発",1361,420,82,660,"#b82535"));
      a.alpha(ease(shot/8),() => {
        headline(a,c.detail??"時間切れでも勝ち",1361,548,56,700,navy);
      });
    }
    return;
  }
  if(c.scene==="silent") {
    a.card(563,425,315,"silent",null,t,0,-.08);
    headline(a,"し〜ん…",1255,341,114,870,navy);
    a.alpha(ease(point(c,f)/7),() => headline(a,c.title??"何も起きない",1255,538,70,850,navy));
    return;
  }
  if(c.scene==="credits"){
    halo(a,409,436,316,t,true);
    a.at(405,469+9*Math.sin(2*t),1,() => a.bomb(0,0,206,t,false), .064*Math.sin(2.1*t));
    headline(a,"タイムボム",1220,280,130,1040,navy);
    a.text(c.gameNo?"ＡＩ５人・全２戦　／　ボド箱":"ＡＩ５人対戦　／　ボド箱",1220,450,50,navy,"center","Heavy");
    a.rect(785,540,870,97,navy,30);
    a.text("音声合成　VOICEVOX Nemo",1220,583,43,white,"center","Heavy",790);
  }
}

function claims(a: Art,r: Replay,c: Clip,f: number,t: number) {
  const list=c.declared!;
  const total=list.reduce((n,v)=>n+v,0);
  const remaining=5-r.positions[c.position].board.defused;
  const count=c.visible??5;
  const complete=!c.visible && point(c,f)>=0;
  const label=complete?"申告は"+total+"枚　実際は"+remaining+"枚":"解除カードの申告";
  headline(a,label,960,212,73,1270,complete?gold:white);
  for(const [i,id] of (r.ids as Piece[]).entries()) {
    const x=at(i);
    const hot=c.speaker===id;
    const u=hot?ease(f/8):0;
    a.actor(id,x,554,235+45*u,{time:t,face:(2-i)*.18,mood:hot?c.mood:undefined,level:active(c,f,id)});
    a.badge(id,x,600,.84);
    if(i<count) a.at(x,726,hot?pop((f-2)/8):1,() => {
      a.text(list[i]+"枚",0,0,65,hot?palette[id].color:white,"center","Display");
    });
    else a.text("？",x,728,65,ice,"center","Heavy");
  }
}

function lineup(a:Art,r:Replay,c:Clip,f:number,t:number){
  const roles=c.scene==="roles" && !c.hide;
  const label=c.title??(roles?"５人の正体":"誰を信じる？");
  const colors = r.ids as Piece[];
  const titleFrame=point(c,f);
  a.alpha(ease((titleFrame+1)/8),() => headline(a,label,960,191,83,1600,gold));
  for(const [i,id] of colors.entries()){
    const x=at(i), s=r.positions[c.position].seats[i];
    const focus=c.focus===id || c.speaker===id;
    const timing=roles?f-8:0;
    const p=focus?1:0;
    const level=active(c,f,id);
    if(focus) halo(a,x,483,172,t);
    a.actor(id,x,583,269+43*p,{time:t,face:(2-i)*.21,mood:c.speaker===id?c.mood:undefined,level});
    a.badge(id,x,616,.83);
    if(roles) roleCard(a,s.role==="police",x,730,295,timing);
    else if(c.scene==="roles") a.text("？",x,725,82,ice,"center","Display");
    else if(c.detail && c.focus===id) a.text(c.detail,x,728,45,palette[id].color,"center","Heavy",460);
  }
  if(c.scene==="lineup" && c.detail && !c.focus) a.text(c.detail,960,740,48,ice,"center","Heavy",1540);
}

function conversation(a:Art,r:Replay,c:Clip,f:number,t:number){
  const id=key(c), partner=c.partner??(c.scene==="talk" && !c.hide?c.to:undefined);
  const i=r.ids.indexOf(id);
  const side=partner?sideOf(r.ids,id,partner):i>2?1:-1;
  const x=960+side*(partner?506:487);
  const xx=960-side*382;
  const level=active(c,f,id);
  const since=point(c,f);
  const isSecret=c.scene==="secret";
  const aside=c.source==="privateComment" || isSecret;
  const state=r.positions[c.position];
  const look=partner?-.78*side:-.41*side;
  halo(a,x,456,304,t);
  a.actor(id,x,673,(partner?446:493)+Math.sin(t*1.6)*4,{
    time:t,level,face:look,tilt:-side*(.026+.029*level),
    mood:id===c.speaker?c.mood:"calm",signal:c.speaker===id && level>.42 && c.scene==="talk",
  });
  a.badge(id,x,733,1.11);
  if(level>.05 && !aside) speechMarks(a,x-side*(partner?250:275),406,-side,palette[id].color,level);
  if(partner) {
    const px=960-side*506;
    a.actor(partner,px,670,381,{time:t,face:side*.72});
    a.badge(partner,px,733);
    if(c.title){
      a.alpha(ease((since+1)/6),()=>{
        headline(a,c.title!,960,322,63,556,gold);
        if(c.detail)headline(a,c.detail,960,434,47,556,ice);
      });
    } else {
      for(let j=0;j<3;j++)a.circle(960+side*(53-53*j),454+8*Math.sin(t*5+j),13,level>.1?palette[id].color:ice);
    }
    return;
  }
  if(c.scene==="cards") {
    const seat=state.seats[i];
    const gap=Math.min(222,930/seat.wires.length);
    const u=ease(since/8);
    if(c.title) headline(a,c.title,xx,232,64,946,white);
    seat.wires.forEach(({cut,kind},j) => {
      const center=j-(seat.wires.length-1)/2;
      const p=xx+center*gap;
      const y=461+7*Math.abs(center)+9*Math.sin(2*t+j*.4);
      a.card(p,y,gap*.84,cut?kind:null,j+1,t);
    });
    if(c.detail) a.alpha(u,()=>headline(a,c.detail!,xx,701,55,924,gold));
    return;
  }
  if(isSecret) {
    // 所有者本人が見た枚数だけを図示し、伏せた位置の順には並べない。
    const v=game.getPlayerView(state,id);
    const n=v.myCounts!;
    const show=(["defuse","boom","silent"] as const).filter(k=>n[k]>0);
    headline(a,c.title??name(id)+"の手元",xx,225,69,911,white);
    const gap=Math.min(335,941/show.length);
    a.alpha(c.source === "privateComment" && !c.point ? 1 : ease((since+1)/9),() => {
      for (const [j,kind] of show.entries()){
        const px=xx+(j-(show.length-1)/2)*gap;
        a.card(px,451,187,kind,null,t);
        a.text(n[kind]+"枚",px,666,60,kind==="defuse"?cyan:kind==="boom"?"#ff9288":ice,"center","Display");
      }
      if(!show.length) headline(a,"残り０枚",xx,466,96,850);
    });
    return;
  }
  if(c.scene==="doubt"){
    a.bomb(xx-18,458,187,t);
    a.alpha(ease(since/7),()=>headline(a,c.title??"爆弾はどこ？",xx,721,59,870,gold));
    return;
  }
  if(c.title) {
    a.alpha(ease((since+2)/8),()=>{
      const color=aside?"#e2bcff":c.speaker!=="NARRATOR"?palette[id].color:gold;
      headline(a,c.title!,xx,c.detail?398:459,89,940,color);
      if(c.detail)headline(a,c.detail,xx,544,58,927,white);
    });
  } else {
    const hasPliers=state.board.cutterId===id;
    if(hasPliers) a.pliers(xx-99,258,378,.63+.2*Math.sin(3*t),-.63);
    else a.card(xx,461,265,null,null,t,0,.1+.04*Math.sin(2*t));
  }
}

function result(a:Art,r:Replay,c:Clip,f:number,t:number){
  const police = r.result.faction === "police";
  const safe=police?cyan:"#ff837a";
  halo(a,448,449,340,t);
  if(police) a.shield(452,426+5*Math.sin(t*2),221);
  else a.bomb(446,495+4*Math.sin(t*2),216,t);
  const u=point(c,f);
  headline(a,r.result.reason,1264,278,102,1000,white);
  a.alpha(ease((u+1)/6),() => {
    headline(a,police?"時空警察の勝ち":"ボマー団の勝ち",1264,476,111,1129,safe);
    a.impact(1250,462,u,police);
  });
  const b=r.positions[c.position].board;
  for (let i=0;i<5;i++) a.token(1265+(i-2)*95,666,34,i<b.defused);
}

export class Director {
  readonly a=new Art();
  constructor(readonly games: Program) {}
  frame(c:Clip,f:number) {
    const a=this.a,r=this.games[(c.gameNo??1)-1].replay;
    const t=c.turn*2.71+f/fps;
    const kind=c.scene;
    const answer=kind==="cut" && f>=revealFrame(c);
    const index=kind==="cut"&&!answer?c.turn-1:c.position;
    const b=r.positions[index].board;
    const last=b.history.at(-1);
    const special=kind==="secret" || c.source==="privateComment";
    const theory=["how","police","bomber","silent","example"].includes(kind);
    const info=theory||kind==="title"||kind==="match"||kind==="credits";
    const gameView=!info && !["roles","result"].includes(kind) && !c.flashback && c.stage!=="salon" && c.stage!=="interview";
    let theme:Theme=theory?"warm":info?"sun":special?"plum":"night";
    if(answer && last?.wire==="boom") theme="danger";
    if(answer && last?.wire==="defuse") theme="safe";
    if(kind==="result") theme=r.result.faction==="police"?"safe":"danger";
    backdrop(a,theme,t);
    if(info) opening(a,r,c,f,t);
    if (kind==="claims") claims(a,r,c,f,t);
    if (kind==="lineup" || kind==="roles") lineup(a,r,c,f,t);
    if (kind==="talk" || kind==="cards" || kind==="secret" || kind==="doubt") conversation(a,r,c,f,t);
    if (kind==="choice" || kind==="cut" || kind==="pass") action(a,r,c,f,t);
    if (kind==="deal") deal(a,r,c,f,t);
    if (kind==="evidence") compare(a,r,c,f,t);
    if (kind==="result") result(a,r,c,f,t);
    if (gameView && !c.teaser && c.tag!=="遊び方") score(a,b.defused,answer && last?.wire==="defuse"?f-revealFrame(c):0);
    if (theory) banner(a,kind==="example" && c.example!=="deck" && c.example!=="rounds"?"遊び方　例":"遊び方",gold,true);
    else if(!info && kind!=="result") {
      const n = displayedRound(r,c);
      const round=n===4?"最終ラウンド":"第"+n+"ラウンド";
      const step=handNumber(r,c);
      const label=c.teaser?"このあと":c.source==="review"?"個別インタビュー":c.stage==="salon"?"感想戦":
        special?"視聴者だけの情報":c.flashback?"振り返り":kind==="roles"?"答え合わせ":
        c.tag??(step && c.gameNo ? round+"　"+step+"手目 / ５手":round);
      banner(a,label,special?"#dbbbff":c.flashback?ice:gold);
    }
    band(a,c,f);
    return a.canvas;
  }
}
