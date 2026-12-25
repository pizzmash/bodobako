import { atSeat, cardName, phaseLabel } from "../../decisions.js";
import { questions } from "../../match.js";
import type { Director } from "../director.js";
import { ease, pop, W } from "../paint.js";
import { ja, palette, subtitleLines } from "../script.js";
import { groups, strip } from "./deck.js";
import { aqua, edge, floor, header, label, lanyard, navy, pale, paper, pawn, plate, player, red, sun, tab, top, white } from "./skin.js";

function conversationTop(d: Director) {
  const {c,e,b}=d;
  if (c.scene === "hook") {
    d.rect(0,0,W,top,navy);
    d.ribbon(-60,0,570,top,red);
    d.text("このあと",230,54,61,edge,"center","Display",442);
    d.text(c.label ?? "５人のＡＩ　ヘルパゴス",581,55,50,white,"left","Display",1257);
  } else if (e.stage === "salon") {
    d.rect(0,0,W,top,navy);
    d.ribbon(-50,0,576,top,sun);
    d.text("感想戦",239,53,59,edge,"center","Display");
    d.text("５人の手札と本音を公開したあと",600,57,52,white,"left","Heavy",1227);
  } else header(d,b,c.label ?? phaseLabel(b));
}

function active(d: Director,id: string) {
  return id === d.c.speaker || id === d.c.second?.speaker || (d.c.speaker === "NARRATOR" && d.c.focus === id);
}

export function table(d: Director) {
  const { c,b,replay }=d;
  const after=d.e.stage==="salon";
  conversationTop(d);
  d.shade(0,top,W,floor-top,["#0017327a","#081d3126","#02182a6c","#091629f7"]);
  if(c.title)d.text(c.title,W/2,222,69,white,"center","Display",1753,14,edge);
  d.group(()=>{
    d.g.translate(W/2,809);
    d.g.scale(1,.187);
    d.circle(0,0,1116,"#754729","#261c23",18);
    d.circle(0,0,1065,"#0b5954","#e2aa5f",17);
    d.circle(0,0,1025,"#0d4b48","#e1c2838a",8);
  });
  for(const [i,id] of replay.ids.entries()){
    const x=235+i*362;
    const seat=b.seats[i], away=!!seat.death&&!after;
    const now=active(d,id), color=palette[player(id)].color;
    const offset=now?0:29;
    const size=now?343:away?216:261;
    const y=612+offset + 19*(i%2) + 19*(1-ease(d.t/.25));
    const cards=atSeat(replay,d.e.position,id);
    if(now) {
      d.circle(x,487,186+d.level*6,color+"59",color,5);
      for(let j=0;j<3;j++) {
        const r=22+5*Math.sin(5*d.clock+j)+7*d.level;
        d.star(x+[157,189,-175][j], [358,420,457][j],r*(j===0?1:.63),sun);
      }
    }
    pawn(d,id,x,y,size,(2-i)*.32,{out:away,signal:now && d.level>.55});
    const msg=after?"":away?"　脱落":seat.recoverDay?"　マヒ":"　"+cards.cards.length+"枚";
    label(d,id,x-(after?82:144),682,after?164:288,now?83:73,msg,away);
    if(!after&&!c.detail){
      const line=seat.death ? seat.death.reason :
        [b.leader===i?"リーダー":"",...cards.gear.map(cardName)].filter(Boolean).join(" ・ ");
      if(line)d.text(line,x,772,35,seat.death?pale:white,"center","Heavy",342,6,edge);
    }
  }
  if(c.detail)d.text(c.detail,W/2,779,41,aqua,"center","Heavy",1755,7,edge);
}

function compactHand(d: Director,id: string,x: number,y: number,w: number) {
  const seat=atSeat(d.replay,d.e.position,id);
  const cards=groups(seat);
  const gear=seat.gear.map(cardName).join("・");
  lanyard(d,x+17,y,pale,.83);
  d.text(ja(id)+"の手札　"+seat.cards.length+"枚",x+52,y,36,white,"left","Heavy",273);
  if(gear)d.text("装備　"+gear,x+w,y,31,aqua,"right","Heavy",w-333);
  if(!cards.length)return;
  const cols=Math.min(cards.length,Math.ceil(cards.length/Math.ceil(cards.length/4)));
  const rows=Math.ceil(cards.length/cols);
  const width=Math.min(w/cols,285), height=Math.min(85,157/rows);
  cards.forEach((card,i)=>{
    const cx=x+(i%cols)*width,cy=y+37+Math.floor(i/cols)*height;
    const icon=height>=61 ? Math.min(width*.265,height-15) : 0;
    d.rect(cx,cy,width-8,height-6,card.modes.includes("shoot")?sun:paper,12);
    if(icon)d.item(card.kind,cx+6+icon/2,cy+height/2-3,icon);
    d.text(card.name+(card.count>1?"×"+card.count:""),cx+icon+10,cy+height/2-3,Math.min(height*.67,34),
      edge,"left","Heavy",width-icon-24);
  });
}

export function duet(d: Director) {
  const {c,focus, e,b}=d;
  const alone = !c.partner;
  const after = e.stage==="salon", hook=c.scene==="hook";
  const show = !after&&!hook;
  conversationTop(d);
  const a=palette[player(focus)];
  const other=c.partner && player(c.partner);
  const bar = show ? 600 : 817;
  d.rect(0,top,W,floor-top,"#041427c7");
  d.shape([0,top,1047,top,879,bar,0,bar],a.dark+"aa");
  d.shape([1072,top,W,top,W,bar,907,bar],other?palette[other].dark+"ab":"#0216308c");
  const big=hook||after;
  const pair = other ? [focus,other] : [focus];
  for(const [i,id] of pair.entries()) {
    const on=active(d,id), edgeColor=palette[player(id)].color;
    const dir=i?-1:1, x=i?1541:382;
    const out=!!b.seats[idsIndex(d,id)].death&&!after&&!hook;
    const size=(big?478:305)+(on?35:0);
    if(on)d.circle(x,big?427:320,size*.498,edgeColor+"6b",edgeColor,6);
    pawn(d,id,x,big?655:495,size,dir*.76,{signal:on&&d.level>.62,tilt:dir*(on?.031:0),out});
    label(d,id,x-106,big?723:541,212,78,"",out);
    if(show)compactHand(d,id,i?1010:60,638,842);
  }
  const x=alone?1265:961;
  const title=c.title ?? (alone ? "卓上の発言" : "対話");
  const width=alone?1110:613;
  const lines=subtitleLines(title,alone?13:8);
  const delta=(1-pop(d.t/.36))*23;
  const y=(big?409:319) - (c.detail?39:0) + delta;
  lines.forEach((s,i)=>d.text(s,x,y+(i-(lines.length-1)/2)*(big?117:87),big?92:72,white,
    "center","Display",width,14,edge));
  if(c.detail)d.text(c.detail,x,y+(lines.length>1?162:115),big?51:42,sun,"center","Heavy",width,9,edge);
  if(show&&alone&&c.items) {
    c.items.forEach((s,i)=>d.text(s,1014,662+61*i,40,pale,"left","Heavy",841));
  }
}

function idsIndex(d: Director,id: string) {
  const index=d.replay.ids.indexOf(id);
  if(index<0)throw Error("この席は対局に参加していません");
  return index;
}

export function interview(d: Director) {
  const {b,c,focus}=d;
  const i=idsIndex(d,focus);
  const role=palette[player(focus)], escaped=b.outcome?.escaped.includes(i);
  d.rect(0,0,W,floor,"#0b192acc");
  d.shape([0,0,849,0,615,floor,0,floor],role.dark+"ba");
  tab(d,85,116,477,88,"個別インタビュー",role.color,.56);
  pawn(d,focus,383,693,490,.76);
  label(d,focus,292,730,181,81);
  const q=c.reviewIndex ?? 0;
  const names=["自分のプレイは？","誰を一番信じた？","一番疑ったのは？","忘れられない一手は？","後悔していることは？","次はどうする？"];
  d.text("情報を見せ合う前の回答",869,155,44,pale,"left","Heavy",940);
  d.rect(866,235,898,5,role.color);
  d.text("Q"+(q+1),870,357,128,role.color,"left","Digits",213);
  d.text(questions[q]??"",1093,354,53,white,"left","Heavy",682);
  d.text(names[q]??"",858,511,87,white,"left","Display",983);
  const dead=b.seats[i].death;
  const summary=escaped ? "生還" : dead ? dead.day+"日目・"+dead.reason+"で脱落" : "島に残る";
  d.text("対戦結果　"+summary,868,710,45,role.color,"left","Heavy",923);
}

export function cardPlay(d: Director) {
  const { e,b,c }=d;
  if(e.move?.type !== "use"||!e.id||!e.position)throw Error("使用した札を指定してください");
  const {id,position,move}=e;
  const before=atSeat(d.replay,position-1,id);
  const played=before.cards.find(c=>c.key===move.key);
  if(!played || !played.modes.includes(move.mode))throw Error("札の使用前と合いません");
  const after=atSeat(d.replay,position,id);
  const color=palette[player(id)].color;
  header(d,b,c.label ?? "カード",d.replay.positions[position-1].state.board);
  d.rect(0,top,W,floor-top,"#06152ddd");
  d.shape([0,top,533,top,441,593,0,593],color+"4c");
  pawn(d,id,249,502,347,.8,{signal:true});
  label(d,id,163,541,179,71);
  const shift=44*(1-pop(d.t/.41));
  plate(d,563,169+shift,354,386,paper,21);
  d.item(played.kind,740,322+shift,239);
  d.text(played.name,740,490+shift,51,navy,"center","Display",323);
  const verb={play:"使用",equip:"装備",share:"全員に共有",safeShare:"マッチと共有",save:"救済",safeSave:"安全に救済",
    reserve:"出航用に予約",cancel:"予約を解除",shoot:"射撃",offerVenom:"解毒の提案",treat:"解毒",block:"防御"}[move.mode];
  d.text(verb,1000,232,59,color,"left","Display",811);
  const title=c.title ?? played.hint;
  d.text(title,991,361,72,white,"left","Display",841);
  const who=move.targets.map(i=>ja(d.replay.ids[i])).join("・");
  const detail=c.detail ?? (who?"対象　"+who:ja(id)+"の手札　"+before.cards.length+"枚 → "+after.cards.length+"枚");
  d.text(detail,997,489,48,sun,"left","Heavy",821);
  d.rect(47,602,1825,3,"#76899c80");
  d.text(ja(id)+"の手札",73,700,45,white,"left","Display",262);
  d.text("処理後　"+after.cards.length+"枚",77,762,34,pale,"left");
  strip(d,after,366,713,1473,178,true);
  return ja(id)+"が"+played.name+"を"+verb;
}
