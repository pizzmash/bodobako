import { seatX } from "./stage.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { captionCues, fps, ja } from "../script.js";
import { islandCard } from "./principles.js";
import { actionPicture, aqua, edge, navy, pale, paper, pawn, plate, red, sceneBase, sun, supply, white } from "./skin.js";

function die(d:Director,x:number,y:number,black:boolean){
  d.circle(x,y,108,black?edge:paper,black?"#ff9f76":pale,8);
  d.circle(x-40,y-42,14,black?"#6c7a93":"#fff");
  d.text(black?"黒":"白",x,y+5,88,black?white:navy,"center","Display");
}

export function risk(d:Director){
  const { page=0 }=d.c;
  const chop=page>0;
  sceneBase(d);
  if(page===2||page===3){
    const tryTwo=page===3;
    d.text(tryTwo?"あと２本ほしい":"木６本で１席",W/2,174,83,white,"center","Display",1097,13,edge);
    d.item("wood",544,382,284);
    d.text("安全な１本",544,649,77,white,"center","Display",642,15,edge);
    if(!tryTwo){
      d.text("×６",831,419,98,white,"center","Display",258,13,edge);
      d.text("→",1065,419,87,pale);
      d.item("rafts",1419,393,313);
      d.text("１席",1419,649,77,sun,"center","Display",511,13,edge);
      return;
    }
    d.text("＋",960,411,125,aqua);
    for(let i=0;i<2;i++){
      const k=pop((d.t-.39*i-.33)/.42);
      const x=1239+244*i,y=410+77*(1-k);
      d.circle(x,y,108,navy,pale,8);
      d.text("？",x,y,95,white,"center","Display");
    }
    const step=captionCues(d.c).filter(v=>v.begin<=Math.round(d.t*fps)).length;
    d.text(step<2?"２つ引く":step===2?"白２つで ＋２本":"黒が出たら追加なし",1360,649,74,
      step>=3?red:sun,"center","Display",887,15,edge);
    return;
  }
  d.group(()=>{
    d.rect(240,223,448,344,navy,32,edge,9);
    d.g.clip();
    actionPicture(d,chop?"chop":"fish",240,223,448,344);
  });
  d.text(chop?"伐採":"釣り",464,681,85,white,"center","Display",505,13,edge);
  die(d,934,403,true);
  d.text("→",1159,399,91,pale);
  const hit=1-ease((d.t-.3)/.2);
  d.text(chop?"毒ヘビ":"３匹",1507,399+hit*69,118,chop?red:sun,"center","Display",496,13,edge);
}

export function armor(d:Director){
  const {c}=d;
  sceneBase(d);
  d.text(c.page===1?"撃たれても……":c.page===2?"防げなかったら":"いつ撃てる？",W/2,141,88,white,"center","Display",1185,13,edge);
  if(!c.page){
    const owner=d.replay.ids.findIndex((_,i)=>d.state.hands[i].some(h=>h.kind==="gun"));
    if(owner<0)throw Error("銃の所持者を確認してください");
    const id=d.replay.ids[owner];
    pawn(d,id,496,703,417,.55,{mute:true});
    islandCard(d,"gun",881,498,259,"銃");
    islandCard(d,"bullet",1168,498,259,"弾");
    d.text("手番の外も",1560,503,78,sun,"center","Display",483,13,edge);
  }else{
    if(c.page===1)islandCard(d,"shield",606,494,350,"トタン板");
    else{
      for(const i of [-1,0,1])d.group(()=>{
        d.g.translate(540+131*i,508+28*Math.abs(i));
        d.g.rotate(.12*i);
        plate(d,-109,-164,218,328,"#224d7e",17);
        d.star(0,0,71,aqua);
      });
    }
    d.text("→",934,491,87,pale);
    d.text(c.page===1?"１発防ぐ":"撃った人へ",1357,491,106,c.page===1?aqua:sun,"center","Display",734,14,edge);
  }
}

// 右上と同じ順序で、今問題になる項目だけを拡大する。
export function stock(d:Director){
  const {b,c}=d;
  sceneBase(d);
  if(c.page===3 && c.focus){
    const id=c.focus;
    pawn(d,id,561,722,534,.58,{mood:"worried",tilt:-.11});
    const before=d.replay.positions[d.e.position-1]?.state.board;
    const hit=before?.interrupt;
    const cues=captionCues(c);
    if(cues.length===3 && d.e.move?.type==="takeHit" && hit?.type==="snake" && d.replay.ids[hit.target]===id) {
      const frame=Math.round(d.t*fps);
      if(frame<cues[0].end){
        d.text("解毒剤なし",1288,444,110,white,"center","Display",892,17,edge);
        return;
      }
      if(frame<cues[1].end){
        const amount=b.rafts>before.rafts?"いかだ ＋"+(b.rafts-before.rafts):"木　"+before.wood+" → "+b.wood+"本";
        d.text(amount,1288,444,110,sun,"center","Display",930,17,edge);
        return;
      }
    }
    d.text(ja(id)+"はマヒ",1288,337,113,red,"center","Display",892,17,edge);
    d.text("明日の手番なし",1288,570,79,white,"center","Display",933,15,edge);
    return;
  }
  const all=c.page===2?["water","food"]:c.page===1?["water","food","rafts"]:[c.resource??"food"];
  d.text(c.title??"残り",W/2,178,84,white,"center","Display",1163,12,edge);
  const list=supply.filter(s=>all.includes(s.key)), step=list.length===2?678:543;
  for(const [i,s] of list.entries()){
    const x=W/2+(i-(list.length-1)/2)*step;
    const n=b[s.key];
    const y=439+33*(1-ease((d.t-.09*i)/.28));
    plate(d,x-228,y-168,456,401,navy,26);
    d.item(s.key,x-99,y-58,151);
    d.text(s.name,x+74,y-56,62,white,"center","Display",206);
    d.text(n,x,y+115,163,n?s.color:red,"center","Digits",399);
  }
}

export function seatsLeft(d:Director){
  const { b,replay }=d;
  sceneBase(d,b.phase==="dusk" && !d.c.page?"夜の配給後":"");
  const all=replay.ids.filter((_,i)=>!b.seats[i].death);
  for(const [i,id] of all.entries()){
    pawn(d,id,seatX(all,id),413,288,.2*(2-i),{mood:"happy",mute:true});
  }
  if(d.c.page===1){
    const deficit=all.length-b.rafts;
    d.text(deficit>0?deficit+"席 足りない":"全員分ある",W/2,106,75,deficit>0?sun:aqua,"center","Display",1044,13,edge);
  }
  for(let i=0;i<b.rafts;i++){
    const t=d.c.page===1?1:ease((d.t-1.08-i*.22)/.31);
    if(t)d.item("rafts",W/2+301*(i-.5*(b.rafts-1)),636,236*t);
  }
}

export function mill(d:Director) {
  sceneBase(d);
  islandCard(d,"mill",960,302,269,"フードミル");
  for(const i of [-1,1]){
    d.item("food",538+i*125,589,222);
    const t=pop((d.t-1.58-.12*i)/.44);
    if(t>0)d.item("water",1382+i*125,589,222*t);
  }
  d.text("→",W/2,582,112,sun);
}
