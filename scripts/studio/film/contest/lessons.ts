import type { Director } from "../director.js";
import { cardName } from "../../decisions.js";
import type { Replay } from "../../replay.js";
import { clamp, ease, W } from "../paint.js";
import { fps, ja, palette } from "../script.js";
import { seatX } from "./stage.js";
import { aqua, edge, label, navy, pale, panel, paper, pawn, plate, player, red, sun, tab, white } from "./skin.js";

// 譲渡の申し出や、睡眠薬・射撃による移動は「渡した」件数に数えない。
export function transfers(r:Replay,through:number){
  return r.timeline.slice(0,through+1).flatMap(({id,move,position},event)=>{
    if(move?.type!=="give")return [];
    const from=r.ids.indexOf(id!);
    const before=r.positions[position-1].state.hands[from];
    const after=r.positions[position].state.hands[move.target];
    const cards=move.keys.map(key=>{
      const card=before?.find(c=>c.key===key);
      if(!card||!after?.some(c=>c.serial===card.serial))throw Error("譲渡後の札を確認できません "+event);
      return card.kind;
    });
    return [{event,from:r.ids[from],to:r.ids[move.target],cards}];
  });
}

export function giftSummary(d:Director){
  const records=transfers(d.replay,d.c.event);
  if(!records.length||records.length>4||records.some(q=>q.cards.length!==1))
    throw Error("１枚ずつの譲渡が１〜４回ある場合に使えます");
  const w=1792/records.length;
  records.forEach(({from,to,cards},i)=>{
    const x=64+w*(i+.5);
    const t=ease((d.t*fps/d.c.frames-i*.105)/.12);
    const y=213+(1-t)*38;
    d.group(()=>{
      d.g.globalAlpha=t;
      plate(d,x-w/2+12,y,w-24,463,paper,24);
      d.text((i+1)+"回目",x,y+49,45,edge);
      d.item(cards[0],x,y+171,176);
      d.text(cardName(cards[0]),x,y+288,56,edge,"center","Display",w-61);
      label(d,from,x-180,y+391,142,73);
      d.text("→",x,y+391,61,navy);
      label(d,to,x+38,y+391,142,73);
    });
  });
  return "手札を自分から渡した回数。奪った札は含めない";
}

// 仮定の図には対戦中の在庫表示を出さない。夜の５組を消費したあと、
// 同じ場所に残ったもう５組にだけ、いかだが加わる。
export function cost(d:Director) {
  const voyage=d.c.page===1;
  const t=d.t*fps/d.c.frames;
  for(const row of [0,1]){
    const active=voyage?row===1:row===0;
    const y=324+239*row;
    const accent=row?aqua:sun;
    d.rect(62,y-104,1796,208,active?"#183653":"#081327ed",25,active?accent:"#456179",5);
    const title=row?"出航用":voyage||t>.92?"配給済み":"今夜の配給";
    d.text(title,108,y-38,54,active?accent:pale,"left","Display",384);
    d.text("水５ ＋ 食料５",109,y+38,42,white,"left","Heavy",380);
    for(const [i,id] of d.replay.ids.entries()){
      const x=602+i*266;
      const served=row?0:voyage?1:ease((t-.77-.034*i)/.08);
      // １人ずつ水、次に食料。２枚目では同じ列の残りの２品にいかだを足す。
      const move=voyage?ease((t-.42-.057*i)/.12):0;
      const water=voyage||row?1:ease((t-.12-.053*i)/.12);
      const food=voyage||row?1:ease((t-.43-.052*i)/.12);
      if(served>0)d.group(()=>{
        d.g.globalAlpha=served;
        pawn(d,id,x,y+62+21*(1-served),137,(2-i)*.33,{mute:true});
      });
      if(served===1)continue;
      d.group(()=>{
        d.g.globalAlpha=(1-served)*(active?1:.61);
        const lift=voyage?0:16*(1-ease((t-.012*i)/.09));
        plate(d,x-114,y-80+lift,228,160,paper);
        if(water)d.item("bottle",x-51-20*move,y+23*(1-water),(107-13*move)*water);
        if(food)d.item("sandwich",x+46-49*move,y+23*(1-food),(103-18*move)*food);
        if(voyage&&move)d.item("rafts",x+69,y+28*(1-move),87*move);
      });
    }
  }
  return voyage ? "残りの水５・食料５に、いかだ５人分を加えて出航" :
    "配給前に水10・食料10があると、残りは５ずつ";
}

export function minimum(d:Director) {
  const centers=[787,1187,1587];
  const terms=["水","食料","いかだ"];
  const icons=["bottle","sandwich","rafts"] as const;
  d.text("生きている人数",303,265,48,pale);
  centers.forEach((x,i)=>{
    d.item(icons[i],x-74,263,92);
    d.text(terms[i],x+52,265,49,paper);
  });
  for(const [i,count] of [5,4].entries()){
    const y=411+i*175;
    const alpha=i ? ease((d.t-.44)/.45) : 1;
    d.group(()=>{
      d.g.globalAlpha=alpha;
      d.rect(64,y-72,1792,144,i?"#1d4649":panel,21,i?aqua:"#3b5571",4);
      for(let j=0;j<count;j++)d.item("rafts",157+j*57,y,81);
      d.text(count+"人",521,y,62,i?aqua:white,"center","Display");
      centers.forEach((x,j)=>{
        d.text(count*(j===2?1:2),x,y,91,i?sun:white,"center","Digits");
        if(j<2)d.rect(x+198,y-34,3,68,"#5b7588");
      });
    });
  }
  return "１人減ると、配給と出航を合わせて水２・食料２が浮く";
}

export function shortfall(d:Director) {
  const t=d.t*fps/d.c.frames;
  tab(d,235,263,618,83,"毎晩の配給",t<.16?sun:aqua,.64);
  tab(d,1067,263,618,83,"嵐の日の出航",t>=.16&&t<.37?sun:aqua,.64);
  const steps=[["手札で補う","全員分そろう？"],["原則、投票","外す１人を指名"],["最後の救済","助からなければ脱落"]];
  for(const [i,[title,note]] of steps.entries()){
    const a=[.33,.55,.76][i];
    const focus=clamp((t-a)/.067)*clamp((a+.25-t)/.06);
    const x=65+i*620;
    const y=381+32*(1-ease((t-.054*i)/.11))-13*focus;
    plate(d,x,y,550,274,t>=a ? paper : pale);
    if(focus)d.rect(x,y,550,274,"#0000",22,sun,10*focus);
    d.text(title,x+275,y+87,69,edge,"center","Display",489);
    d.text(note,x+275,y+193,49,navy,"center","Heavy",489);
    if(i<2)d.text("→",x+586,514,63,t>=a?sun:pale);
  }
  return "指名されたあとでも、カードで助かることがある";
}

export function cards(d:Director) {
  const pages=[
    {face:"gun",name:"銃",what:"持っているだけ"},
    {face:"bullet",name:"弾丸",what:"１発につき１枚"},
    {face:"shield",name:"トタン板",what:"１枚で１発防ぐ"},
  ] as const;
  if(d.c.page===1){
    for(const [i,card] of pages.entries()){
      const x=68+i*626, y=211+32*(1-ease((d.t-.06*i)/.46));
      plate(d,x,y,528,446,paper);
      d.item(card.face,x+264,y+142,231);
      d.text(card.name,x+264,y+292,60,navy,"center","Display");
      d.text(card.what,x+264,y+380,44,navy);
      if(i<2)d.text(i?"→":"＋",x+578,y+214,72,i?red:sun);
    }
    return "手番外にも撃てる。防げず脱落すると手札は射手へ";
  }
  const labels=["手札は秘密","譲渡できる","手番とは別"];
  const details=["見えるのは原則、本人だけ","渡した札の中身は伏せる","使用できる時は札による"];
  for(let i=0;i<3;i++){
    const x=342+i*620, y=371+31*(1-ease((d.t-.09*i)/.41));
    if(i===1){
      d.text("→",x,y,105,sun);
      pawn(d,d.replay.ids[0],x-160,y+79,175,.72,{mute:true});
      pawn(d,d.replay.ids[1],x+160,y+79,175,-.72,{mute:true});
    }else{
      for(const j of [-1,0,1]){
        d.group(()=>{
          d.g.translate(x+j*133,y+17*Math.abs(j));
          d.g.rotate(j*.11);
          plate(d,-84,-120,168,240,i?paper:"#164068");
          if(i)d.item(pages[j+1].face,0,0,143);
          else{
            d.rect(-71,-107,142,214,"#102946",12,aqua,4);
            d.text("？",0,-1,85,sun,"center","Display");
          }
        });
      }
    }
    d.text(labels[i],x,584,61,white,"center","Display",557);
    d.text(details[i],x,658,41,pale,"center","Heavy",571);
  }
  return "画面では、特別に５人の手札を公開";
}

export function simultaneous(d:Director) {
  for(const [i,id] of d.replay.ids.entries()){
    const x=seatX(d.replay.ids,id);
    const c=palette[player(id)].color;
    d.rect(x-136,236,272,102,c,29,edge,5);
    d.shape([x-22,329,x,366,x+22,329],c);
    const t=ease((d.t-1.4)/.29);
    d.text(t<.55?"？":"公開",x,286,58,edge,"center","Display");
    pawn(d,id,x,616,232,(2-i)*.33,{mute:true,signal:t>.55});
    d.text(ja(id),x,662,51,c,"center","Display");
  }
  d.rect(W/2-295,172,590,3,pale+"60");
  return "「同時提出」の発言は、互いの答えを聞く前に決めている";
}

// 手番開始時の在庫だけで計算する。投票や個人用の飲料は別の話として明示する。
export function lastChoice(d:Director){
  const {b,c}=d;
  const n=b.seats.filter(s=>!s.death).length;
  const me=b.turns[0];
  const hands=d.state.hands[me];
  if(b.skies.at(-1)!=="storm" || b.phase!=="act" || b.turns.length!==1 ||
      !hands?.some(card=>card.kind==="mill") || !hands.some(card=>card.kind==="dirty") ||
      d.state.gear[me].some(k=>k.kind==="rod"||k.kind==="flask"))
    throw Error("嵐の日、ミルとにごった水がある最後の手番を指定してください");
  const cells=[311,799,1243,1650];
  const headings=["選ぶ手","配給前の水・食料",n+"人に配ったあと","出航できる人数"];
  headings.forEach((name,i)=>d.text(name,cells[i],229,42,pale,"center","Heavy",418));
  const cases=[3,2,1,0];
  const focus=c.page===1;
  cases.forEach((fish,i)=>{
    const y=327+i*108;
    const water=b.water+2;
    const food=b.food+(fish?fish-2:0);
    const remaining=Math.min(water-n,food-n,b.rafts);
    if(remaining<0)throw Error("配給できない場合は別に判定してください");
    const active=focus ? fish===(d.t*fps<c.frames*.496 ? 1 : 0) : fish===3;
    const accent=active?sun:!remaining?"#ff827b":white;
    d.rect(66,y-49,1788,98,active?"#483a23":i%2?"#142540":navy,16,active?sun:"#334868",active?5:2);
    if(fish){
      d.circle(161,y,35,fish===3?edge:white,fish===3?"#ffac93":paper,4);
      d.text(fish,161,y,41,fish===3?white:edge,"center","Digits");
    }else d.item("bottle",161,y,83);
    d.text(fish?fish+"匹 ＋ ミル":"水汲み",355,y,47,white,"center","Display",375);
    d.text("水 "+water+"　食 "+food,cells[1],y,49,white,"center","Heavy",380);
    d.text("→",1020,y,50,pale);
    d.text("水 "+(water-n)+"　食 "+(food-n),cells[2],y,49,white,"center","Heavy",372);
    d.text(remaining+"人分",cells[3],y,54,accent,"center","Display",293);
  });
  return "にごった水は使わない場合　　ミルは食料２を水２に変える";
}
