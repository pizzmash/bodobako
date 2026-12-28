import { canNyaMensSwap } from "../../../../../packages/shared/src/games/nyamens/logic.js";
import { type Piece, isPiece } from "../../../core/film/cast.js";
import { ease, gold } from "../../../core/film/paint.js";
import { duty, eventName, lane, needed } from "../game.js";
import { arrow, bright, card, center, col, copper, coral, deep, graphic, jade, lerp, mascot, name, plate, smooth, stroke, tag } from "./art.js";
import { headline, note } from "./lessons.js";
import { cueStart, header, type Frame } from "./table.js";
import { offered, routes } from "./view.js";

const pale="#b6d4d9";
export function eye(fr:Frame,x=729,y=64){
  const {d}=fr;
  d.rect(x-135,y-34,270,68,"#252346",34,"#d7b4fe",3);
  const g=d.g;
  d.group(()=>{
    g.translate(x-83,y);
    g.beginPath();
    g.moveTo(-28,0);g.quadraticCurveTo(0,-32,28,0);g.quadraticCurveTo(0,32,-28,0);g.fillStyle="#f1dbff";g.fill();
    d.circle(0,0,11,deep);d.circle(3,-4,4,"#fff");
  });
  d.text("視聴者限定",x+32,y-2,37,"#f1dbff","center","Heavy",181);
}

// 上には観戦用の印、下帯には実際の発言の公開範囲を出す。
function job(fr:Frame, id:Piece, x:number, y:number, w=268){
  const {d,s}=fr, spy=s.roles[id]==="assassin";
  const fill=spy?coral:jade;
  d.rect(x-w/2,y-33,w,66,fill,15,deep,4);
  d.text(spy?"アサシン":"隊員",x,y-2,44,deep,"center","Heavy",w-22);
}
export function lineup(fr:Frame){
  const {d,f,c,s,ids,time}=fr;
  const countOnly=c.show==="counts", at=cueStart(fr);
  header(fr,c.concealed?"５人の席":"５人の正体",false,false);
  if(!c.concealed||countOnly)eye(fr,1520);
  // 人数だけを先に発表する。枠、表情、裏向きの札からも席を特定させない。
  if(countOnly&&f>=at){
    const count=ids.filter(id=>s.roles[id]==="assassin").length;
    d.text("アサシンは "+count+" 人！",960,163,81+11*Math.sin(ease((f-at)/13)*Math.PI),gold,"center","Display",1550,6,deep);
  }else headline(fr,"正体を知っているのは？",163);
  for (const [i,id] of ids.entries()){
    const x=center(i,5,345), spy=s.roles[id]==="assassin", revealed=!c.concealed&&f>=at+12;
    const p=c.concealed?0:smooth((f-at-2)/20);
    if(spy&&revealed) {
      d.rect(x-156,233,312,442,"#ba384331",29,coral,5);
    }
    mascot(d,id,x,439,191,{time,face:.22*(2-i)});
    tag(d,id,x,486,55);
    d.group(()=>{
      d.g.translate(x,593); d.g.scale(Math.max(.02,Math.abs(Math.cos(Math.PI*p))),1);
      if(!revealed){
        d.rect(-125,-45,250,90,"#284457",17,"#b6d3d8",4);
        d.text("？",0,-3,59,bright);
      }else job(fr,id,0,0);
    });
  }
  note(fr,c.concealed?"配られなかった役職札は２枚":"アサシン同士は仲間が分かる");
}
export function intent(fr:Frame){
  const {d,c,f,s,time,level}=fr;
  const id=c.focus??c.speaker as Piece;
  const speaking=c.source==="publicSpeech", aside=c.source==="privateComment";
  const title=aside?"本人の本音":speaking?"卓での発言":"手札を拝見";
  header(fr,title,true,false);
  eye(fr);
  const target=c.target;
  const hand=[...s.hands[id]].sort((a,b)=>a-b);
  const at=cueStart(fr), focus=f>=at;
  const spy=s.roles[id]==="assassin";
  const accent=aside&&spy?coral:gold;
  const dutyNow=duty(s)===id && s.phase!=="vote"&&s.phase!=="finished";
  const width=target?812:1146;
  const mid=target?912:1180;
  const gap=Math.min(255,width/Math.max(1,hand.length));
  headline(fr,name(id)+"の手札",196);
  mascot(d,id,291,539,284,{time,face:.58,level,mood:c.mood,signal:speaking&&level>.2},dutyNow);
  tag(d,id,291,587,60,dutyNow);
  if(!c.concealed)job(fr,id,291,669,245);
  plate(d,mid-width/2,287,width,375,aside?"#231d36":"#0c2434",aside?"#c79cff":"#73afb1");
  for(const [i,n] of hand.entries()){
    const lit=focus&&(c.feature===n||c.cards?.includes(n));
    const x=center(i,hand.length,gap,mid);
    const y=482-(lit?ease((f-at)/9)*34:0);
    card(d,n,x,y,gap*.77,0,1,lit?accent:undefined);
    if(lit&&f-at>5)d.shape([x-19,649,x+19,649,x,622],accent);
  }
  if(!hand.length)d.text("手札なし",mid,460,65,pale);
  if(target){
    const x=1633, tone=target==="up"?jade:target==="down"?copper:gold;
    const next=target==="recycle"?s.track.recycleBox:s.track[target].at(-1);
    const ok=c.feature===undefined||routes(s.track,c.feature)[target];
    plate(d,x-179,287,358,375,deep,tone);
    d.text(({up:"↑ ",recycle:"",down:"↓ "})[target]+lane[target],x,345,51,tone);
    if(next)card(d,next,x,476,127);
    else d.text("空",x,470,77,bright);
    d.text(target==="recycle"?(next?"使用中":"１枚まで"):!next?"最初の１枚":target==="up"?"より大きく":"より小さく",x,609,39,bright);
    if(focus){
      arrow(d,1343,468,1437,468,ok?tone:coral,17);
      if(!ok)d.text("×",1391,390,86,coral);
    }
  }
  note(fr,"",accent,747);
}

export function submission(fr:Frame){
  const {d,c,f,s,ids,time}=fr;
  const mix=c.scene==="mix";
  const cards=Object.values(s.selectedCards).flat();
  const remaining=needed(s)-cards.length;
  const move=smooth((f-5)/23), turn=smooth((f-32)/24);
  const faceDown=mix||c.concealed;
  const now=f-cueStart(fr);
  const speak=isPiece(c.speaker)?c.speaker:undefined;
  header(fr,mix?"混ぜて公開":s.okamiActive?"１人１枚":"提出",true,false);
  if(!faceDown)eye(fr);
  const msg=remaining===0?"合計 "+cards.length+" 枚、そろいました":remaining>0?"あと "+remaining+" 枚必要":-remaining+" 枚多い";
  headline(fr,mix?"卓から見えるのは、誰が何枚出したか":msg);
  const pile:{x:number;y:number;n:number;isLit:boolean;w:number}[]=[];
  for(const [i,id] of ids.entries()){
    const x=center(i,5,342), a=s.selectedCards[id]??[];
    const dim=!a.length;
    d.group(()=>{
      if(dim&&id!==speak)d.g.globalAlpha=.58;
      mascot(d,id,x,411,174,{time,face:.16*(2-i),level:speak===id?fr.level:0,mood:speak===id?c.mood:undefined});
      tag(d,id,x,458,54);
    });
    const g=Math.min(151,301/Math.max(1,a.length));
    const showNum=mix&&f>=24;
    if(dim||showNum)d.text(a.length+"枚",x,showNum?515:557,43,dim?pale:bright);
    if(!dim)for(const [j,n] of a.entries())pile.push({x:center(j,a.length,g,x),y:603,n,isLit:c.feature===n&&now>=0,w:g*.83});
  }
  for(const [i,p] of pile.entries()){
    if(!mix)card(d,faceDown?null:p.n,p.x,p.y-(p.isLit?8:0),p.w,0,1,p.isLit?gold:undefined);
    else{
      const a=i/Math.max(1,pile.length)*Math.PI*2+turn*Math.PI*2;
      const z=Math.sin(turn*Math.PI);
      const x=lerp(p.x,1127,move)+Math.cos(a)*z*153;
      const y=lerp(p.y,641,move)+Math.sin(a)*z*33;
      card(d,null,x,y,lerp(p.w,165,move),move*(i-2)*.11+z*.39);
    }
  }
  if(!mix)note(fr,remaining?"必要 "+needed(s)+" 枚　／　現在 "+cards.length+" 枚":"",remaining?coral:gold,751);
}

export function drawCard(fr:Frame){
  const {d,f,c,s,before,art,time}=fr;
  const id=s.lastDrawer as Piece;
  const n=s.drawnCard!, event=typeof n==="string";
  const p=smooth((f-3)/28), rise=smooth((f-cueStart(fr))/14);
  const x=lerp(406,951,p),y=lerp(451,457,p)-Math.sin(Math.PI*p)*82;
  header(fr,"補充",true,false);
  if(!event&&!c.concealed)eye(fr);
  headline(fr,event?(p<.5?"山札から１枚引く":"山札からイベントが出た！"):"手札が３枚になるまで補充");
  for(let i=4;i>=0;i--) {
    if(s.drawPile.length>i)card(d,null,409-i*4,443+i*6,171);
  }
  d.text("山札 "+(p<.5?before:s).drawPile.length+"枚",406,651,47,bright);
  if(p>.1)arrow(d,566,461,715,461,gold,15);
  const flip=-Math.cos(Math.PI*p);
  if(!event||flip<=0)card(d,c.concealed||event?null:n,x,y,lerp(171,217,p),0,flip);
  else d.group(()=>{
    d.g.translate(x,y);d.g.scale(flip,1);
    plate(d,-147,-173,294,346,bright,deep);
    graphic(d,art,n,0,-31,198);
    d.text(eventName[n],0,102,39,deep,"center","Display",266);
  });
  if(p===1&&!event)arrow(d,1160,473,1290,473,jade,16);
  mascot(d,id,1517,540,253,{time,face:-.5});
  tag(d,id,1435,617,60);
  const count=(p===1?s:before).hands[id].length;
  d.text(count+"枚",1601,616,48,bright);
  if(rise&&p===1)note(fr,event?"手札には加えず、もう１枚引く":"",event?gold:jade,743);
}

// 誰が出したのか。提出枚数だけで絞れる範囲と、観戦用に記録を開いた場合の違いを見せる。
export function suspects(fr:Frame){
  const {d,f,c,ids,time,before}=fr;
  const n=c.feature!, owner=offered(before,n)!;
  const secret=!c.concealed;
  header(fr,secret?"札の持ち主":"卓からの見え方",true,false);
  if(secret)eye(fr);
  headline(fr,"この "+n+" は誰が出した？");
  card(d,n,297,479,226,0,1,gold);
  for(const [i,id] of ids.entries()){
    const x=center(i,5,257,1151), count=before.selectedCards[id]?.length??0;
    const possible=secret&&f>=cueStart(fr)?id===owner:count>0;
    const color=possible?secret&&f>=cueStart(fr)?gold:bright:"#8ea2aa";
    d.group(()=>{
      if(!possible)d.g.globalAlpha=.39;
      if(secret&&id===owner&&f>=cueStart(fr)){
        d.rect(x-120,280,240,392,"#fbd55c19",25,gold,5);
      }
      mascot(d,id,x,470,175,{time,face:-.32});
      tag(d,id,x,523,55);
      d.text(count+"枚",x,610,45,color);
    });
    if(!count)stroke(d,[x-70,450,x+65,320],coral,12);
  }
  const count=ids.filter(id=>before.selectedCards[id]?.length).length;
  note(fr,secret?name(owner)+"が出した "+n:"提出したのは "+count+" 人",gold,744);
}

export function statements(fr:Frame){
  const {d,f,ids,time,c}=fr;
  const waiting=f<cueStart(fr);
  header(fr,c.cue!==undefined?waiting?"各自が送信中":"全員に届いた":"みんなの提案",false,false);
  headline(fr,"５人がそれぞれ書いたメッセージ");
  const messages=[...c.remarks!].sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
  for(const [i,{id,quote}] of messages.entries()){
    const x=center(i,2,820), speaking=c.speaker===id;
    const tone=speaking?col(id):"#9ec2c2";
    const lines=quote.split(/(?<=。|、|！|？)/);
    let line=quote;
    if(quote.length>14){
      const at=lines.map((_,j)=>lines.slice(0,j+1).join("").length).find(len=>len<=14&&quote.length-len<=14)??Math.ceil(quote.length/2);
      line=quote.slice(0,at)+"\n"+quote.slice(at);
    }
    const parts=line.split("\n");
    d.group(()=>{
      d.g.globalAlpha=.83+.17*ease(f/8);
      plate(d,x-376,271,752,180,deep,tone);
      d.shape([x-36,449,x,485,x+36,449],tone);
      if(waiting){
        d.text("相手の文はまだ見えない",x,358,50,pale);
      }else parts.forEach((t,j)=>d.text(t,x,357+(j-(parts.length-1)/2)*65,52,bright,"center","Heavy",703));
    });
    mascot(d,id,x,681,178,{time,face:0,level:speaking?fr.level:0,mood:speaking?c.mood:undefined});
    tag(d,id,x,732,54);
  }
}

// イベントの選択場面。実際の交換・公開へ移るまでは結果の札を強調しない。
export function eventChoice(fr:Frame){
  const {d,c,r,f,time,before}=fr;
  const move=r.rounds[c.turn-1].steps[0].move;
  const turns=duty(before) as Piece;
  const tuning=move.type==="tuning-swap";
  const id=move.type==="shirokuma-target"?move.playerId as Piece:turns;
  const hand=[...before.hands[id]].sort((a,b)=>a-b);
  const ramp=cueStart(fr);
  header({...fr,s:before},tuning?"交換の条件":"指名と抽選",true,false);
  if(tuning||!c.concealed)eye(fr);
  if(tuning){
    const up=move.trackChoice==="up", pile=before.track[move.trackChoice];
    const top=pile.at(-1)!, base=pile.at(-2);
    const tone=up?jade:copper;
    const next=base===undefined?"２枚目なし":"１枚下の札";
    headline(fr,"交換できるのは一番上だけ");
    plate(d,106,263,673,418,deep,tone);
    d.text((up?"↑ アップ":"↓ ダウン")+"の末尾",438,316,48,tone);
    if(base)card(d,base,283,472,118);
    else d.text("空",283,470,67,pale);
    arrow(d,393,467,479,467,tone,15);
    card(d,top,588,468,130,0,1,gold);
    d.text(next,283,619,41,bright);
    d.text("交換する札",588,619,42,gold);
    plate(d,835,263,977,418,deep,col(id));
    d.text(name(id)+"の手札",1324,316,49,col(id));
    const g=Math.min(233,920/hand.length);
    for(const [i,n] of hand.entries()){
      const x=center(i,hand.length,g,1324);
      const ok=canNyaMensSwap(before.track,move.trackChoice,n);
      const lit=c.feature===n&&f>=ramp;
      card(d,n,x,461,Math.min(127,g*.75),0,1,lit?gold:undefined);
      if(f>=ramp)d.text(ok?"○ 可":"× 不可",x,617,41,ok?jade:coral,"center","Heavy",g-11);
    }
    note(fr,base===undefined?"この列は１枚だけ。どの手札とでも交換できる":
      "交換後も "+base+" より"+(up?"大きく":"小さく")+"する");
  }else{
    headline(fr,"当番は人を選ぶ。どの札かは運次第");
    const draw=c.concealed?"本人も選べない":"選ばれた"+name(id)+"の手札";
    mascot(d,turns,250,551,278,{face:.54,time},true);
    tag(d,turns,250,624,64,true);
    if(turns!==id){
      arrow(d,440,449,580,449,gold,18);
      d.text("指名",512,363,51,gold);
      mascot(d,id,757,554,264,{face:-.54,time});
      tag(d,id,757,624,64);
    }else{
      d.text("自分を指名",707,411,54,gold);
      arrow(d,544,493,868,493,gold,18);
    }
    const width=829,x=1379;
    plate(d,x-width/2,266,width,411,deep,col(id));
    d.text(draw,x,331,50,bright);
    const g=Math.min(212,772/Math.max(1,hand.length));
    if(!hand.length)d.text("手札なし",x,504,60,coral);
    for(const [j,n] of hand.entries()){
      const dx=center(j,hand.length,g,x);
      const y=513+Math.sin(f/8+j*2)*5;
      card(d,c.concealed?null:n,dx,y,Math.min(156,g*.79));
      if(c.concealed) {
        d.circle(dx,y,43,deep,gold,4);
        d.text("？",dx,y-2,60,gold);
      }
    }
    note(fr,"手札からランダムで１枚。置くのは"+name(turns));
  }
}
