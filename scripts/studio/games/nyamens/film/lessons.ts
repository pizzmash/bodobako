import { ease, gold } from "../../../core/film/paint.js";
import type { Piece } from "../../../core/film/cast.js";
import { duty, eventName } from "../game.js";
import { arrow, bright, card, center, col, copper, coral, deep, graphic, jade, lerp, mascot, name, plate, smooth, stroke, tag } from "./art.js";
import { die } from "./die.js";
import { rollFrame } from "./script.js";
import { cueStart, header, type Frame } from "./table.js";
import { turnLesson } from "./turn-lesson.js";

const pale="#bfdbdf";
export function headline({d,c}:Frame,fallback:string,y=181){
  d.text(c.title??fallback,960,y,70,bright,"center","Display",1670,6,deep);
}

export function note(fr:Frame, fallback:string, color=gold, y=742){
  const {d,f,c}=fr;
  const t=c.detail??fallback;
  if(!t||f<cueStart(fr))return;
  d.text(t,960,y,53,color,"center","Heavy",1660,4,deep);
}

// 同じ箱から「焼却」と「当番の手札」の２方向へ。振る前の比較なので実際の出目は使わない。
function emptyBox(fr:Frame){
  const {d,c,s,f}=fr;
  const number=c.turn===0?15:s.track.recycleBox!;
  const owner=c.turn===0?"当番":name(duty(s));
  headline(fr,"サイコロで１か６が出ると？",162);
  for(const [i,value] of [1,6].entries()){
    const x=center(i,2,838), box=x-30, to=x+220, y=442;
    const q=c.cues[(c.cue??0)+i];
    const lit=f>=q.begin && f<q.end, p=smooth((f-q.begin-11)/23);
    const tone=i?jade:copper;
    plate(d,x-397,223,794,440,deep,lit?gold:"#719399");
    d.text(value+" が出たら",x-259,288,43,lit?gold:bright);
    die(d,value,rollFrame,x-259,y,148);
    d.text("箱",box,288,45,gold);
    d.rect(box-82,y-103,164,206,"#133341",17,p===1?jade:"#75909e",4);
    if(p>.6)d.text("空",box,y,64,jade);
    if(f<q.begin) {
      card(d,number,box,y,126);
      continue;
    }
    d.text(i?owner+"の手札":"焼却",to,288,46,tone,"center","Heavy",281);
    if(p>.45)arrow(d,box+97,y,to-90,y,tone,10);
    if(i && (c.turn===0||s.hands[duty(s)].length>0)){
      for(const sign of [-1,1])card(d,null,to+sign*36,y+5,110,sign*.16,-1);
    }
    d.group(()=>{
      if(!i)d.g.globalAlpha=1-.6*p;
      card(d,number,lerp(box,to,p),y-31*Math.sin(p*Math.PI),126);
    });
    if(!i&&p===1){
      stroke(d,[to-54,y-60,to+54,y+60],coral,14);
      stroke(d,[to-54,y+60,to+54,y-60],coral,14);
    }
    if(p===1)d.text(i?owner+"が"+number+"を引き取る":number+"をゲームから取り除く",x,603,47,tone);
  }
  note(fr,"どちらも札を出さずに、箱が空く",jade);
}

// 実際の局面と混同しないよう、ここでは当番・修理進捗・山札残数を表示しない。
export function lesson(fr:Frame){
  if(turnLesson(fr))return;
  const {d,art,c,f,ids,time}=fr, key=c.lesson;
  const elapsed=f-cueStart(fr);
  const sample=["up","down","blocked","save","stuck","keep","freed","compare"].includes(key!) ||
    (key==="box"&&c.show==="rule"&&c.turn===0);
  header(fr,sample?"ルール例":key==="wolf"?"オオカミ":key==="vote"?"投票ルール":"遊び方",false,false);
  if(key==="numbers"){
    headline(fr,"１から30まで、各１枚");
    for(let i=0;i<30;i++){
      const n=i+1, p=ease((f-i*.66)/10);
      d.group(()=>{
        d.g.globalAlpha=p;
        const x=center(i%10,10,157), y=320+152*Math.floor(i/10);
        card(d,n,x,y+40*(1-p),97,0,1);
      });
    }
    note(fr,"５人で使い切れば修理成功",jade,764);
  } else if(key==="up"||key==="down"){
    const top=key==="up";
    if(top && c.show==="rule" && f<c.cues[1].begin){
      headline(fr,"真ん中の箱は、なぜ大事？");
      for(const [i,label] of ["↑ アップ","リサイクル箱","↓ ダウン"].entries()){
        const x=center(i,3,530);
        plate(d,x-246,268,492,390,deep,i===1?gold:"#74959e");
        d.text(label,x,341,53,[jade,gold,copper][i]);
        d.rect(x-73,390,146,202,"#133341",16,i===1?gold:pale,4);
        d.text("空",x,491,51,pale);
      }
      return;
    }
    headline(fr,top?"アップには、より大きい数字":"ダウンには、より小さい数字");
    for(const [i,list] of [[2,4,18],[30,29,12]].entries()) {
      const x=center(i,2,827), lit=i===Number(!top);
      const color=i===0?jade:copper;
      d.group(()=>{
        if(!lit)d.g.globalAlpha=.55;
        plate(d,x-383,258,766,408,deep,lit?color:"#567576");
        d.text(i===0?"↑ アップ":"↓ ダウン",x,320,52,color);
        if(!i||!top) {
          for(const [j,n] of list.entries()){
            const start=top && c.show==="rule" ? [c.cues[1].begin,cueStart(fr)+14,cueStart(fr)+50][j] :
              j===2 && c.cue!==undefined?cueStart(fr):4+j*13;
            const p=lit?ease((f-start)/10):1;
            const px=center(j,3,238,x);
            if(top && c.show==="rule" && j===1 && f>=c.cues[1].begin+15 && f<start) {
              arrow(d,px-146,507,px-91,507,color,11);
              d.rect(px-73,410,146,202,"#143043",14,color,4);
              d.text("？",px,510,76,color);
            }
            d.group(()=>{
              d.g.globalAlpha*=p;
              if(j)arrow(d,px-146,507,px-91,507,color,11);
              card(d,n,px,511+56*(1-p),148,0,1,j===2&&lit?color:undefined);
            });
          }
        } else d.text("空",x,498,72,pale);
      });
    }
    note(fr,top?"数字を飛ばしてもＯＫ":"次は12より小さく");
  } else if(key==="blocked"||key==="save"||key==="stuck"||key==="keep"||key==="freed"){
    const save=key==="save", stuck=key==="stuck";
    const keep=key==="keep", freed=key==="freed";
    const p=stuck||keep?1:save||freed?smooth(elapsed/21):0;
    const v=stuck||keep||freed?16:15;
    headline(fr,save?"箱はどんな数字でも１枚だけ":stuck?"このまま16を公開すると？":
      keep?"16をまだ手に持っていたら？":freed?"次に16を出すときは、箱が使える":"ここに15を置ける？",160);
    for(const [i,num] of [18,null,12].entries()){
      const x=center(i,3,533), hue=[jade,gold,copper][i];
      plate(d,x-243,229,486,281,deep,hue);
      d.text(["↑ アップ","リサイクル箱","↓ ダウン"][i],x,275,45,hue);
      if(num)card(d,num,x,404,123);
      else {
        d.rect(x-66,315,132,180,"#143043",14,"#446779",4);
        d.text("空",x,403,48,pale);
      }
      if(i!==1 && (stuck||save||keep||freed||f>=(i===2&&c.cues.length>=3?c.cues[2].begin:cueStart(fr))+6)){
        const m=i===0?v+" は小さすぎる":v+" は大きすぎる";
        d.text("×  "+m,x,588,48,coral,"center","Heavy",510,4,deep);
      }
    }
    if(save || stuck || keep)card(d,15,960,lerp(660,404,p),lerp(154,123,p),0,1,gold);
    if(keep||freed){
      const t=keep?0:p;
      if(t===0) {
        d.rect(716,536,488,247,"#133341",24,jade,4);
        d.text("手札",834,659,54,jade);
      }
      card(d,16,lerp(1063,960,t),lerp(660,404,t),lerp(139,123,t),0,1,jade);
      if(keep && elapsed>=0)d.text("まだ続く",1438,721,60,jade,"center","Display",440,5,deep);
      if(freed && p===1)note(fr,"空いた箱に16を置ける",jade,716);
    }else if(!save){
      card(d,v,960,660,154,0,1,stuck?coral:gold);
      if(stuck&&elapsed>=0) {
        d.circle(1042,565,48,coral,deep,7);
        stroke(d,[1025,548,1059,582],deep,13);
        stroke(d,[1059,548,1025,582],deep,13);
        d.text("公開した札が置けない",520,713,51,bright,"center","Heavy",608);
        d.text("修理失敗！",1395,714,65,coral,"center","Display",540,5,deep);
      }
    }else if(p===1)note(fr,"箱に入るのは１枚だけ",gold,725);
  } else if(key==="compare"){
    headline(fr,"大きく飛ばすと、後の札が困る");
    for(const [i,pair] of [[18,12],[4,29]].entries()){
      const x=center(i,2,815), color=i?jade:coral;
      const p=i?ease(elapsed/14):1;
      d.group(()=>{
        d.g.globalAlpha=p;
        plate(d,x-383,266,766,373,deep,color);
        d.text(i?"小刻みに進めたら":"さっきの例",x,320,52,color);
        for(const [j,n] of [pair[0],15,pair[1]].entries()){
          const dx=(j-1)*254;
          card(d,n,x+dx,484,j===1?123:116,0,1,j===1?color:undefined);
          if(j===1)continue;
          if(i)arrow(d,x+dx*.32,484,x+dx*.675,484,jade,13);
          else d.text("×",x+dx*.5,480,79,coral);
        }
      });
    }
    note(fr,"15 はどちらでもＯＫ。箱も空いたまま",jade);
  } else if(key==="pool"){
    headline(fr,"役職７枚から５人に１枚ずつ");
    for(let j=0;j<7;j++){
      const spy=j>=5,x=center(j,7,238), color=spy?coral:jade;
      const p=ease((f-j*2)/11);
      d.group(()=>{
        d.g.globalAlpha=p;
        d.g.translate(0,36*(1-p));
        plate(d,x-104,301,208,276,"#fff4d8",deep,20);
        graphic(d,art,spy?"assassin":"nyamens",x,423,185);
        d.rect(x-98,497,196,73,color,14);
        d.text(spy?"アサシン":"隊員",x,532,39,deep);
      });
    }
    d.text("隊員 ５枚",722,633,50,jade);
    d.text("アサシン ２枚",1555,633,50,coral);
    note(fr,"余りは２枚。アサシンは０〜２人");
  } else if(key==="box"&&c.show==="rule") {
    emptyBox(fr);
  } else if(key==="extra"){
    const owner=duty(fr.s) as Piece, p=smooth((elapsed-4)/23);
    headline(fr,"箱が空のときに１か６が出たら？",162);
    plate(d,149,241,695,387,deep,gold);
    die(d,1,rollFrame,302,420,154);
    die(d,6,rollFrame,497,420,154);
    d.text("箱",706,315,42,gold);
    d.rect(640,352,132,173,"#133341",17,"#75909e",4);
    d.text("空",706,438,57,bright);
    plate(d,890,241,863,387,deep,jade);
    for(let j=0;j<3;j++)card(d,null,1066+j*4,461-j*6,136,0,-1);
    d.text("山札",1074,305,46,bright);
    arrow(d,1195,440,1305,440,jade,13);
    mascot(d,owner,1582,507,212,{time,face:-.5},true);
    tag(d,owner,1582,564,55,true);
    card(d,null,lerp(1074,1394,p),lerp(442,457,p)-86*Math.sin(p*Math.PI),lerp(136,111,p),0,-1,p>0?gold:undefined);
    note(fr,"当番が山札から１枚引く",jade);
  } else if(key==="dice"||key==="box") {
    const box=key==="box";
    headline(fr,box?"１と６は、箱を空ける目":"２〜５が出たら、みんなでその枚数");
    for(const [i,n] of (box?[1,6]:[2,3,4,5]).entries()){
      const x=center(i,box?2:4,box?772:419);
      plate(d,x-(box?344:183),269,box?688:366,376,deep,box?gold:"#7bb1b6");
      die(d,n,rollFrame,x,401,170);
      d.text(box?(i?"当番の手札に戻す":"焼却して取り除く"):"合計 "+n+" 枚",x,567,box?53:54,box?gold:bright,"center","Heavy",box?628:321);
    }
    note(fr,box?"箱が空なら、山札から追加で１枚":"１人で何枚でも。出さない人がいてもＯＫ",jade);
  } else if(key==="events"){
    headline(fr,"山札の中に、イベントが５枚");
    for(const [i,k] of (["okami","shirokuma","tuning"] as const).entries()){
      const x=center(i,3,536),p=ease((f-i*6)/10);
      const explain=c.show==="rule";
      const cue=explain?c.cues[i+(c.cue??0)]:undefined;
      const lit=cue && cue.begin<=f && f<cue.end;
      d.group(()=>{
        d.g.globalAlpha=p;d.g.translate(x,38*(1-p)-(lit?13:0));
        if(lit)d.rect(-242,240,484,421,gold,32);
        plate(d,-227,255,454,391,"#fff4d8",deep);
        graphic(d,art,k,0,403,235);
        d.text(eventName[k],0,565,51,deep,"center","Display",421);
        if(explain && cue && f>=cue.begin)d.text(["全員１枚","１人から抽選","手札と交換"][i],0,724,57,
          lit?gold:bright,"center","Display",494);
      });
    }
    if(c.show!=="rule")note(fr,"次の当番はサイコロを振らず、イベントを１枚");
  } else if(key==="wolf"||key==="messages"){
    const wolf=key==="wolf";
    headline(fr,wolf?"誰もパスできない":"相談は５人のメッセージで");
    for (const [i,id] of ids.entries()){
      const x=center(i,5,333);
      mascot(d,id,x,475,213,{time,face:(2-i)*.24});
      tag(d,id,x,520,54);
      const p=ease((f-7-(wolf?0:i*3))/12);
      if(wolf) card(d,null,x,578+53*p,92,0,-1);
      else d.group(()=>{
        d.g.globalAlpha=p;
        d.rect(x-123,581,246,102,bright,28,deep,4);
        d.shape([x-32,586,x,560,x+20,586],bright);
        for(const j of [-1,0,1])d.circle(x+47*j,632,13,col(id),deep,3);
      });
    }
    note(fr,wolf?"全員が１枚ずつ。誰が何を出したかは秘密":"全員分がそろうまで、他の人の文は見えない");
  } else if(key==="vote"){
    headline(fr,"アサシンを１人でも捕まえれば逆転");
    for(const [i,k] of (["assassin","nyamens"] as const).entries()){
      const x=center(i,2,790),hue=i?coral:jade;
      plate(d,x-348,268,696,379,deep,hue);
      graphic(d,art,k,x-168,450,267);
      d.text(i?"隊員を逮捕":"アサシンを逮捕",x+126,402,46,bright,"center","Heavy",380);
      d.text(i?"隊員の負け":"隊員の勝ち",x+126,517,57,hue,"center","Display",385);
    }
    note(fr,"単独最多で逮捕。最多が同票か無投票なら、逮捕なし");
  }
}
