import { actionNames } from "../../../../packages/shared/src/games/hellapagos/common.js";
import { actionOrder } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, H, pop, W } from "../paint.js";
import { fps, ja, palette } from "../script.js";
import { seatX } from "./stage.js";
import { cards, cost, giftSummary, lastChoice, minimum, shortfall, simultaneous } from "./lessons.js";
import { actionPicture, aqua, edge, floor, label, navy, pale, panel, paper, pawn, plate, player, red, sun, tab, white } from "./skin.js";

function fan(d: Director, x: number, y: number, radius: number, tint: string) {
  d.group(()=>{
    d.g.translate(x,y);
    d.g.rotate(d.t*.027);
    for (let i=0;i<26;i++) {
      d.shape([0,0,radius,-.05*radius,radius,.06*radius],tint);
      d.g.rotate(Math.PI/13);
    }
  });
}

export function opening(d: Director) {
  const { c, replay } = d;
  const enter = ease(d.t/.5);
  d.shade(0,0,W,H,["#021327fa","#09162ac5","#0313250b"],true);
  fan(d,1459,441,1143,"#fff7ba19");
  d.ribbon(-92,103,856,101,sun);
  d.text(c.label ?? "ボド箱　ヘルパゴス",77,152,53,edge,"left","Display",606);
  const x = 75 - (1-enter)*144;
  d.text(c.title ?? "全員、",x,351,141,white,"left","Display",1040,18,edge);
  d.text(c.detail ?? "自分が勝つ。",x,538,145,sun,"left","Display",1077,22,edge);
  if (!c.items || c.items.length) d.text(c.items?.[0] ?? "同じAIが５人で対戦",x+10,715,52,aqua,"left","Heavy",1040,10,edge);
  const offsets = [[1271,432,286],[1640,453,327],[1231,753,321],[1713,778,297],[1478,700,403]];
  replay.ids.forEach((id,i) => {
    const [x,bottom,height] = offsets[i];
    const jump = (1-pop((d.t-.048*i)/.45))*73;
    pawn(d,id,x,bottom+jump,height,(1480-x)/280,{ tilt:(i%2 ? .057 : -.064)*enter, signal:i===4, mute:true });
  });
}

export function cast(d: Director) {
  const { c } = d;
  d.shade(0,0,W,floor,["#061530ca","#05152683","#03132553","#0a1329f7"]);
  tab(d,75,104,351,81,c.label ?? "今回の条件",sun);
  d.text(c.title ?? "５人とも、同じ目標。",475,103,69,white,"left","Display",1319,10,edge);
  for (const [i,id] of d.replay.ids.entries()) {
    const x = seatX(d.replay.ids,id);
    const delta = 75*(1-pop((d.t-.049*i)/.43));
    const color = palette[player(id)].color;
    d.circle(x,398+delta,165,color+"37",color,4);
    pawn(d,id,x,545+delta,313,(2-i)*.28,{mute:true});
    label(d,id,x-102,602+delta,204,89);
  }
  d.text(c.detail ?? "自分が脱出できれば勝ち。ほかの勝者の人数は問わない。",W/2,740,52,sun,"center","Heavy",1764,10,edge);
}

// 手番と投票、日々の配給と出航を別の図にする。
export function rules(d: Director) {
  const { c } = d;
  const { rule } = c;
  d.rect(0,0,W,floor,"#08162cdb");
  d.ribbon(-68,63,531,102,sun);
  d.text(c.label ?? "ルール",193,112,57,navy,"center","Display",402);
  d.text(c.title ?? "どうすれば勝ち？",508,114,75,white,"left","Display",1337);
  const slide = 46*(1-ease(d.t/.44));
  let bottom = "";
  if (rule==="cost") bottom=cost(d);
  else if(rule==="gifts")bottom=giftSummary(d);
  else if(rule==="minimum")bottom=minimum(d);
  else if(rule==="cards")bottom=cards(d);
  else if(rule==="simultaneous")bottom=simultaneous(d);
  else if(rule==="shortfall")bottom=shortfall(d);
  else if(rule==="lastChoice")bottom=lastChoice(d);
  else if (rule === "action") {
    const details = ["雨量ぶんの水","食料１〜３","木６本で１席","自分に札１枚"];
    actionOrder.forEach((a,i) => {
      const x = 64+i*452, y = 242+60*(1-pop((d.t-.055*i)/.47));
      plate(d,x,y,432,386,paper,22);
      d.group(()=>{
        d.rect(x+9,y+9,414,179,edge,14);
        d.g.clip();
        actionPicture(d,a,x+9,y+9,414,179);
      });
      d.text(actionNames[a],x+216,y+246,62,navy,"center","Display",402);
      d.text(details[i],x+216,y+328,43,panel,"center","Heavy",399);
    });
    bottom = "１日に１人１回。カードの使用は別枠";
  } else if (rule === "goal" || rule === "ration") {
    const launch = rule === "goal";
    const word = launch ? ["水","食料","いかだ"] : ["水","食料"];
    const w = launch ? 388 : 519;
    d.text("１人分",240,307,51,sun,"center","Display");
    pawn(d,d.replay.ids[0],246,638,295,.7,{mute:true});
    d.text("＝",470,479,104,white);
    word.forEach((name,i)=>{
      const x = 599+w*i;
      const y = 261+(1-pop((d.t-.08*i)/.47))*59;
      plate(d,x,y,w-64,361,paper);
      d.item((["bottle","sandwich","rafts"] as const)[i],x+w/2-32,y+134,224);
      d.text(name+" １",x+w/2-32,y+287,58,edge,"center","Display",w-90);
      if (i!==word.length-1) d.text("＋",x+w-34,y+171,54,white);
    });
    bottom=launch ? "配給を終えたあと、残った全員分がそろえば出航" : "全員の行動が済んだら、水、食料の順に配る";
  } else if (rule==="wood" && c.page===1) {
    // 最初に確保する１本と、玉で成否が決まる追加分を分ける。
    const t=d.t*fps/c.frames;
    d.text("必ず１本",318,266,54,white);
    d.text("追加で２本に挑戦",941,266,54,white);
    d.text("白が２つなら",1576,266,54,white);
    d.item("wood",316,445+slide,217);
    d.text("１本",316,614,68,sun,"center","Display");
    d.text("＋",614,446,80,pale);
    [821,1058].forEach((x,i)=>{
      const face=ease((t-.25-i*.14)/.14);
      const y=443+26*(1-face);
      d.circle(x,y,91,face>.5?paper:navy,pale,5);
      d.text(face>.5?"白":"？",x,y,69,face>.5?navy:pale);
    });
    d.text("２個引く",940,614,59,paper,"center","Display");
    d.text("＝",1264,446,80,pale);
    const raised=ease((t-.59)/.15);
    d.item("wood",1576,445+slide,217);
    d.text("合計３本",1576,614,67+9*raised,raised?sun:white,"center","Display");
    bottom="黒を引いても、最初の１本は残る";
  } else if (rule === "wood") {
    d.text("白が５個　黒が１個",527,270,50,white);
    [1,1,1,2,2,3].forEach((v,i)=>{
      const x = 153+149*i, y = 443 + 67*(1-pop((d.t-.047*i)/.51));
      d.circle(x,y,66,v===3?edge:paper,v===3?red:white,6);
      d.circle(x-23,y-38,10,"#c4dcfa77");
      d.text(v,x,y,72,v===3?white:edge,"center","Digits");
    });
    d.text("釣りは数字、伐採は色で判定",533,597,44,aqua);
    d.rect(1024,232,3,402,"#b4f1ff52");
    for(const [i,action] of (["fish","chop"] as const).entries()){
      const y=245+207*i;
      const active=i===Number(d.t*fps/c.frames>.435);
      const tint=i?"#ff8678":aqua;
      d.rect(1075,y,760,186,panel,21,active?tint:"#466079",active?6:3);
      actionPicture(d,action,1091,y+12,261,162);
      d.text(i?"伐採で黒":"釣りで黒",1410,y+49,44,pale,"left","Heavy");
      d.text(i?"毒ヘビ":"３匹",1408,y+122,70,tint,"left","Display");
    }
    bottom = "伐採で黒玉を引くと追加はゼロ。毒ヘビでマヒ";
  } else if (rule === "gun") {
    const names=["銃","弾丸","トタン板"];
    (["gun","bullet","shield"] as const).forEach((k,i)=>{
      const x=[285,770,1616][i];
      const y=405+slide;
      plate(d,x-175,y-168,350,365,paper);
      d.item(k,x,y-30,221);
      d.text(names[i],x,y+128,49,navy,"center","Display");
    });
    d.text("＋",534,417,78,sun);
    d.text("射撃",1191,344,66,red,"center","Display");
    const dx = 193*ease((d.t-.36)/.52);
    d.rect(1033,439,dx+93,18,red,6);
    d.shape([1114+dx,409,1176+dx,448,1114+dx,487],red);
    d.text("１発防ぐ",1620,670,41,aqua);
    bottom = "手番外も撃てる。防げなければ脱落し、手札は射手へ";
  } else if (rule === "storm") {
    const t=d.t*fps/c.frames;
    d.text("嵐はいつ来る？",958,266,53,white);
    for(let i=0;i<12;i++){
      const x=65+i*151;
      const warn=i>=6;
      const up=ease((t-(warn ? .5+(i-6)*.048 : .04+i*.053))/.1);
      const y=372-24*up+slide;
      const lit=warn&&up>0;
      plate(d,x,y,126,165,lit?red:up?pale:"#2e4861",15);
      d.text(i+1,x+63,y+78,83,up?edge:pale,"center","Digits");
      if (up)d.rect(x,y+178,up*126,10,warn?red:aqua,5);
    }
    d.text("１〜６日目は来ない",501,607,54,pale,"center","Display",843);
    d.text("７〜12日目のどこか",1407,607,54,t>.5?"#ff9078":pale,"center","Display",843);
    bottom = "嵐の日が最後のチャンス。島に残ると敗北";
  } else if (rule === "ballot" || rule === "personal") {
    const steps = rule === "ballot" ?
      [["秘密投票","外す人を選ぶ"],["最多票","同票はリーダーが裁定"],["救済か脱落","カードで助かる余地"]] :
      [["在庫ゼロ","その資源で投票なし"],["個別に確保","自分や他人の札"],["最終確認","足りない人が脱落"]];
    steps.forEach(([title,detail],i)=>{
      const x=68+613*i, y=263+slide;
      plate(d,x,y,549,338,paper,20);
      d.circle(x+274,y+73,43,edge);
      d.text(i+1,x+274,y+72,51,sun,"center","Digits");
      d.text(title,x+274,y+175,61,edge,"center","Display",498);
      d.text(detail,x+274,y+263,40,navy,"center","Heavy",502);
      if (i<2) d.text("→",x+582,y+165,54,sun);
    });
    bottom = rule === "ballot" ? "秘密投票で自分は選べない。救済がなければ指名された人が脱落" : "配給を始める時点で、共有の水か食料がゼロの場合";
  } else {
    const lines = c.items ?? [];
    for (const [i,line] of lines.entries()) {
      const y = 321+132*i+slide;
      d.circle(174,y,41,sun);
      d.text(i+1,174,y,56,navy,"center","Digits");
      d.text(line,269,y,56,white,"left","Heavy",1510);
    }
  }
  d.text(c.detail ?? bottom,W/2,753,54,sun,"center","Heavy",1761);
}

export function finalBoard(d: Director) {
  const { b, replay } = d;
  if(!b.outcome)throw Error("結果は終局後です");
  const { escaped }=b.outcome;
  d.shade(0,0,W,floor,["#040e1d96","#061c325b","#051529bf"]);
  const result=escaped.length?escaped.map(i=>ja(replay.ids[i])).join("・")+" が脱出":"全員脱落";
  d.text(result,W/2,156,104,sun,"center","Display",1691,17,edge);
  for(const [i,id] of replay.ids.entries()) {
    const x=seatX(replay.ids,id), escape=escaped.includes(i);
    const wave=9*Math.sin(d.t*1.8+.54*i);
    const height=escape?366:208;
    d.group(()=>{
      if(!escape)d.g.globalAlpha=.6;
      pawn(d,id,x,644+(escape?wave:0),height,(2-i)*.2,{out:!!b.seats[i].death,mute:true,signal:escape});
      label(d,id,x-92,710,184,75,"",!escape);
    });
  }
}

export function finish(d: Director) {
  const { c,replay }=d;
  d.shade(0,0,W,H,["#031427e8","#081629ac","#04152d44"],true);
  if(c.scene==="credits"){
    d.text(c.title??"ヘルパゴス",W/2,164,94,white,"center","Display",1488,16,edge);
    d.text(c.detail??"音声合成　VOICEVOX Nemo",W/2,318,66,sun,"center","Display",1624,13,edge);
    (c.items??[]).forEach((text,i)=>d.text(text,W/2,433+66*i,50,white,"center","Heavy",1667,6,edge));
    if((c.items?.length??0)<=2){
      for(const [i,id] of replay.ids.entries()){
        pawn(d,id,395+282*i,783,249,(2-i)*.28,{mood:"happy",signal:true,mute:true});
      }
    }
    const remain=(1-d.p)*c.frames/fps;
    if(remain<.95)d.rect(0,0,W,H,"rgba(6,15,27,"+(1-remain/.95)+")");
    return;
  }
  const final=c.page===2;
  const y=439+8*Math.sin(d.t*2);
  d.text(c.title??"",W/2,159,102,sun,"center","Display",1525,17,edge);
  if(!c.page){
    d.item("bottle",726,y+53,285);
    d.item("sandwich",1194,y+53,285);
  }else if(!final){
    for(let i=-1;i<=1;i++){
      const t=pop((d.t-.19*(1+i))/.54);
      if(t>0)d.item("bullet",960+349*i,y+53,t*279);
    }
  }else {
    d.item("bullet",960,y+31,375);
  }
}
