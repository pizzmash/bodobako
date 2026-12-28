import { ease, gold } from "../../../core/film/paint.js";
import { eventName } from "../game.js";
import { arrow, bright, card, center, col, copper, coral, deep, graphic, jade, lerp, mascot, plate, smooth, stroke, tag } from "./art.js";
import { die } from "./die.js";
import { rollFrame } from "./script.js";
import { cueStart, header, type Frame } from "./table.js";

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

// 実際の局面と混同しないよう、ここでは当番・修理進捗・山札残数を表示しない。
export function lesson(fr:Frame){
  const {d,art,c,f,ids,time}=fr, key=c.lesson;
  const elapsed=f-cueStart(fr);
  const sample=["up","down","blocked","save","stuck","compare"].includes(key!);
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
            const p=lit?ease((f-(j===2&&c.cue!==undefined?cueStart(fr):4+j*13))/10):1;
            const px=center(j,3,238,x);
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
  } else if(key==="blocked"||key==="save"||key==="stuck"){
    const save=key==="save", stuck=key==="stuck";
    const p=stuck?1:save?smooth(elapsed/21):0;
    const v=stuck?16:15;
    headline(fr,save?"箱はどんな数字でも１枚だけ":stuck?"もう１枚、16が出たら？":"ここに15を置ける？",160);
    for(const [i,num] of [18,null,12].entries()){
      const x=center(i,3,533), hue=[jade,gold,copper][i];
      plate(d,x-243,229,486,281,deep,hue);
      d.text(["↑ アップ","リサイクル箱","↓ ダウン"][i],x,275,45,hue);
      if(num)card(d,num,x,404,123);
      else {
        d.rect(x-66,315,132,180,"#143043",14,"#446779",4);
        d.text("空",x,403,48,pale);
      }
      if(i!==1 && (stuck||save||f>=(i===2&&c.cues.length>=3?c.cues[2].begin:cueStart(fr))+6)){
        const m=i===0?v+" は小さすぎる":v+" は大きすぎる";
        d.text("×  "+m,x,588,48,coral,"center","Heavy",510,4,deep);
      }
    }
    if(save || stuck)card(d,15,960,lerp(660,404,p),lerp(154,123,p),0,1,gold);
    if(!save){
      card(d,v,960,660,154,0,1,stuck?coral:gold);
      if(stuck&&elapsed>=0) {
        d.circle(1042,565,48,coral,deep,7);
        stroke(d,[1025,548,1059,582],deep,13);
        stroke(d,[1059,548,1025,582],deep,13);
        d.text("１枚でも置けないと",547,713,51,bright,"center","Heavy",565);
        d.text("修理失敗！",1395,714,65,coral,"center","Display",540,5,deep);
      }
    }else if(p===1)note(fr,"箱が埋まった。次は助けられない",gold,725);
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
