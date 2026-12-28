import { type Piece } from "../../../core/film/cast.js";
import { Paint, W, H, gold, clamp, ease } from "../../../core/film/paint.js";
import { fps } from "../../../core/film/format.js";
import { duty, eventName, game } from "../game.js";
import type { Replay } from "../replay.js";
import { type Art, backdrop, bright, card, center, col, copper, coral, deep, graphic, jade, mascot, name, plate,
  tag } from "./art.js";
import { lesson } from "./lessons.js";
import { accusations, fork, history, spread } from "./evidence.js";
import { drawCard, eventChoice, intent, lineup, statements, submission, suspects } from "./spotlight.js";
import { changes, choice, route } from "./paths.js";
import { routes } from "./view.js";
import { die } from "./die.js";
import { flipFrame, remaining, rollFrame, scope, trial, trialVote, type Clip } from "./script.js";
import { closeUp, counter, group, header, progress, repair, type Frame } from "./table.js";

function info(fr: Frame) {
  const {d,c,art,s,time,f,before}=fr;
  if(c.scene==="goal") {
    header(fr,"勝利条件",false,false);
    d.text(c.title??"５人の中に、何人いる？",960,174,68,bright,"center","Display",1650);
    for(const [i,key] of (["nyamens","assassin"] as const).entries()) {
      const x=center(i,2,800);
      const spy=i===1;
      const color=spy?coral:jade;
      graphic(d,art,key,x,411+Math.sin(time*3+i)*5,424);
      d.rect(x-214,593,428,78,color,24,deep,4);
      d.text(spy?"アサシン":"隊員",x,630,52,deep,"center","Heavy");
      d.text(spy?"修理を妨害して逃げ切る":"修理を完成させる",x,735,51,bright);
    }
  } else if (c.scene==="order") {
    header(fr,"修理のルール",false,false);
    d.text(c.title??"数字を飛ばしてもＯＫ",960,172,62,bright,"center","Display",1610);
    for(const [i,a] of [[3,5,8],[30,29,24]].entries()){
      const y=351+i*282;
      d.text(i===0?"↑ アップ":"↓ ダウン",367,y-35,59,i===0?jade:copper,"center","Display",344);
      d.text(i===0?"より大きく":"より小さく",367,y+49,44,bright);
      for(const [j,n] of a.entries()){
        const p=ease((f-7*j)/10);
        d.group(()=>{d.g.globalAlpha=p;card(d,n,680+j*239,y-28*(1-p),149);});
        if(j>0)d.text("→",560+j*239,y,54,"#e3f4e0");
      }
    }
    plate(d,1400,241,335,503,"#102739",gold);
    d.text("箱",1568,303,54,gold,"center","Display");
    card(d,17,1568,482,164,-.06);
    d.text("どの札も１枚だけ",1568,668,41,bright,"center","Heavy",310);
    d.text("配置例",1778,66,34,"#add9d3");
  } else if(c.scene==="queue") {
    header(fr,"手札の補充",true,false);
    d.text(c.title??"後から引いたイベントが先",960,205,68,bright,"center","Display",1710);
    const keys=[...s.eventQueue].reverse();
    const gap=Math.min(515,1680/keys.length);
    for(const [i,key] of keys.entries()){
      const x=center(i,keys.length,gap);
      const a=i===0?gold:"#7eb5ba";
      const p=i?1:ease(f/10);
      d.group(()=>{
        d.g.translate(x,494-40*(1-p));
        d.g.globalAlpha=p;
        plate(d,-gap*.39,-190,gap*.78,379,deep,a);
        d.text(!i?"次の当番":(i+1)+"番目",0,-136,45,a);
        graphic(d,art,key,0,-4,208);
        d.text(eventName[key],0,135,49,bright,"center","Display",gap*.74);
      });
      if(i)d.text("→",x-gap/2,486,60,gold);
    }
    if(c.detail)d.text(c.detail,960,756,45,jade);
  } else if (c.scene==="roll") {
    const id=duty(before) as Piece;
    header({...fr,s:f>=rollFrame?s:before},"サイコロ");
    mascot(d,id,441,661,419,{time,face:.64,signal:true},true);
    tag(d,id,441,740,65,true);
    die(d,s.diceResult!,f,1257,414,266);
    if(f>=rollFrame){
      const box=before.track.recycleBox;
      const v=s.diceResult!;
      const effect= v===1||v===6 ? (box===null ? before.drawPile.length ? "当番が追加で１枚引く" : "箱も山札も空" :
        v===1 ? box+"を焼却" : box+"を手札へ") : "全員で "+Math.min(v,Object.values(before.hands).flat().length)+" 枚";
      d.text(c.title??effect,1240,694,79,gold,"center","Display",1100,6,deep);
    }
  } else if(c.scene==="event"){
    header(fr,"イベント");
    const key=c.event!;
    const title=eventName[key];
    const info={okami:["全員が１枚ずつ","合計５枚を伏せる"],shirokuma:["１人を指名","手札からランダムで１枚"],
      tuning:["当番が手札と交換","アップかダウンの一番上"]}[key];
    d.group(()=>{
      const p= .86+.14*ease(f/12);
      d.g.translate(504,465);d.g.rotate(-.054+.012*Math.sin(time*3));d.g.scale(p,p);
      d.rect(-214,-272,428,557,deep,33);
      d.rect(-214,-283,428,557,bright,33,"#0b151e",6);
      d.rect(-200,-269,400,529,"transparent",25,"#d2a864",5);
      graphic(d,art,key,0,-46,317);
      d.text(title,0,177,52,deep,"center","Display",378);
    });
    d.text(c.title??info[0],1281,386,77,gold,"center","Display",937);
    d.text(c.detail??info[1],1281,527,58,bright,"center","Heavy",960);
  }
}

function evidence(fr: Frame) {
  const {d,c,r,s,f,before,ids,time}=fr;
  if (c.scene==="reserve") {
    const list=remaining(s);
    const gap=Math.min(222,1404/list.length);
    header(fr,"残りの手札",true,false);
    d.text(c.title??("まだ出ていない "+list.length+" 枚"),960,172,62,bright,"center","Display",1700);
    // 例えば手札が全員合わせて５枚のときにも、札と５人が１対１に対応して見えないようにする。
    plate(d,103,233,1714,314,deep,"#719297");
    d.text("全員分",260,337,49,bright);
    d.text("置き先",260,481,46,gold);
    for (const [i,n] of list.entries()) {
      const x=center(i,list.length,gap,1075), lit=c.feature===n;
      card(d,n,x,347-(lit?7:0),Math.min(135,gap*.78),0,1,lit?gold:undefined);
      const {up,down,recycle}=routes(s.track,n);
      const label=up?down?"左右":"左":down?"右":recycle?"箱":"×";
      const hue=up?jade:down?copper:recycle?gold:coral;
      d.rect(x-gap*.406,453,gap*.812,62,hue,15);
      d.text(label,x,481,46,deep,"center","Heavy",gap*.77);
    }
    plate(d,103,565,1714,204,deep,"#719297");
    d.text("手札枚数",260,665,46,bright);
    for(const [i,id] of ids.entries()){
      const x=center(i,5,275,1075);
      const count=s.hands[id].length;
      mascot(d,id,x-55,727,121,{time,face:(2-i)*.23});
      tag(d,id,x+64,631,47);
      d.text(count+"枚",x+64,699,44,count?bright:"#8badbb");
    }
    return;
  }
  header(fr,c.alternate?"もしも":c.show==="owners"?"答え合わせ":"盤面を確認",true,false);
  const focus = c.focus ?? duty(s) as Piece;
  d.text(c.title??"どこに置ける？",960,213,69,bright,"center","Display",1695,5,deep);
  if (c.show==="exchange") {
    for(const [i,n] of c.cards!.entries()){
      const x=center(i,2,747);
      const id=ids.find(id=>s.hands[id].includes(n))!;
      plate(d,x-330,292,660,393,deep,"#6a9caa");
      mascot(d,id,x-136,555,227,{time,face:.5});
      tag(d,id,x-136,614,59);
      card(d,n,x+139,483,191,0,1,gold);
    }
    if(c.detail)d.text(c.detail,960,753,46,jade);
    return;
  }
  if(c.show==="owners") {
    const values=s.revealedCards!;
    for (const [j,v] of values.entries()){
      const x=center(j,values.length,320);
      const id=ids.find(id=>before.selectedCards[id]?.includes(v))!;
      card(d,v,x,418,153,0,1,c.feature===v?gold:undefined);
      if(f>=6+j*3) {
        mascot(d,id,x,690,141,{time});
        tag(d,id,x,737,54);
      }
    }
    return;
  }
  if(c.alternate) {
    const state=trial(before,c.alternate);
    const actual=r.positions[c.end??c.turn];
    // 最終値だけでは、同じ数で終わる２通りの手順を区別できない。
    const sequence=state.result?.reason==="repair-complete" && actual.phase==="vote";
    for (const [i,board] of [actual,state].entries()) {
      const x=center(i,2,799);
      plate(d,x-367,296,734,355,deep,i?jade:copper);
      d.text(i?"別の置き方":"実際の配置",x,351,50,i?jade:copper);
      if (sequence) {
        const placed=i ? c.alternate : r.rounds.slice(c.turn-1,c.end??c.turn).map(row=>row.steps[0].move);
        const order=placed.map(m=>m.type==="place-card"?m.card:0);
        const blocked=board.revealedCards??[];
        const numbers=order.concat(blocked);
        const gap=Math.min(237,606/numbers.length);
        for (const [j,n] of numbers.entries()){
          const px=center(j,numbers.length,gap,x);
          const missed=j>=order.length;
          if (j>0)d.text(missed?"×":"→",px-gap/2,484,57,missed?coral:jade);
          card(d,n,px,479,Math.min(108,gap*.74),missed?-.08:0,1,missed?coral:undefined);
        }
        d.text(i?"修理成功":blocked[0]+" が置けない",x,602,44,i?jade:coral);
        continue;
      }
      for (const [j,num] of [board.track.up.at(-1),board.track.recycleBox,board.track.down.at(-1)].entries()){
        const cx=center(j,3,203,x);
        d.text(["アップ","箱","ダウン"][j],cx,444,37,[jade,gold,copper][j]);
        d.text(num??"空",cx,551,num?112:70,bright,"center",num?"Digits":"Heavy");
      }
    }
  } else if (c.scene==="risk"){
    const v=c.feature!, up=s.track.up.at(-1), down=s.track.down.at(-1);
    const track=[up,s.track.recycleBox,down];
    const legal=[!up || v>up, s.track.recycleBox===null,!down||v<down];
    card(d,v,347,478,232,-.055,1,gold);
    for (const [i,value] of track.entries()) {
      const x=center(i,3,378,1190);
      const hue=legal[i]?jade:coral;
      plate(d,x-166,301,332,370,deep,"#78918e");
      d.text(["↑ アップ","箱","↓ ダウン"][i],x,360,47,[jade,gold,copper][i],"center","Heavy",301);
      d.text(value??"空",x,482,value?121:73,bright,"center",value?"Digits":"Heavy",300);
      if (f>4+3*i) {
        d.rect(x-146,574,292,75,hue,14);
        d.text(legal[i]?"置ける":i===1?"使用中":i===0?"小さすぎる":"大きすぎる",x,610,43,deep,"center","Heavy",278);
      }
    }
  } else {
    const numbers=c.cards??s.hands[focus];
    mascot(d,focus,328,626,338,{time,mood:c.mood,face:.5,level:fr.level});
    tag(d,focus,328,705,60);
    const gap=Math.min(254,1124/Math.max(numbers.length,1));
    for(const [j,n] of numbers.entries())card(d,n,center(j,numbers.length,gap,1175),470,gap*.82,0,1,c.feature===n?gold:undefined);
  }
  if(c.detail)d.text(c.detail,c.scene==="case"&&!c.alternate?1160:960,735,51,gold,"center","Heavy",c.alternate||c.scene==="risk"?1640:1150);
}

function result(fr: Frame) {
  const { c,d,art,ids,f,time } = fr;
  const s=c.assume ? trialVote(fr.r,c.turn,c.assume) : fr.s;
  if (c.scene==="ballot" && c.show==="rule"){
    header(fr,"投票のルール",false,false);
    d.text(c.title??"最多票が１人なら逮捕",960,182,77,bright,"center","Display",1710);
    graphic(d,art,"assassin",497,463,450);graphic(d,art,"nyamens",1423,463,450);
    d.text("アサシンを逮捕",497,691,56,jade);
    d.text("隊員を誤認逮捕",1423,691,56,coral);
    if(c.detail)d.text(c.detail,960,775,42,gold);
    return;
  }
  const ballot = c.scene==="ballot", roles=c.scene==="roles";
  const open = c.show==="result" || f>=flipFrame;
  const count=ballot ? Math.max(0,c.opened!-(open?0:1)) : 0;
  const votes: Record<string,number>={};
  for (let i=0;i<count;i++) { const target=s.votes![ids[i]]; votes[target]=(votes[target]??0)+1; }
  const rank=[...ids,"none"].filter(id=>votes[id]).sort((a,b)=>votes[b]-votes[a]);
  const tally=rank.map(id=>name(id)+" "+votes[id]+"票").join("　");
  if (ballot) {
    header(fr,c.assume?"もしも":"開票",false,false);
    d.text(c.assume?"もし最後の１票が"+name(c.assume)+"なら":count===5?"５人の投票先":(count+" 票 ／ ５票"),960,101,62,bright,"center","Heavy",1250);
  } else if (roles) {
    header(fr,"役職公開",false,false);
    d.text(c.title??"５人の正体は？",960,117,67,bright,"center","Display",1252);
  } else {
    const win=s.result!.winner==="nyamens", nobody=!game.getRanking!(s)!.some(id=>s.roles[id]===s.result!.winner);
    d.text(c.title??(nobody?"全員敗北":win?"隊員の勝利！":"アサシンの勝利！"),960,151,99,win?jade:gold,"center","Display",1700,10,deep);
  }
  for (const [i,id] of ids.entries()) {
    const x=center(i,5,343), lit=ballot && i===c.opened!-1 && c.show!=="result";
    const spy=s.roles[id]==="assassin";
    const won=s.roles[id]===s.result!.winner;
    const speak=c.speaker===id;
    if (lit || c.assume && i===4)d.rect(x-151,187,302,472,"#fce48a13",26,c.assume?coral:gold,5);
    mascot(d,id,x,423,221,{time,level:speak?fr.level:0,mood:speak?c.mood:ballot||roles?"calm":won?"happy":"worried",face:(2-i)*.21});
    tag(d,id,x,476,55);
    if (ballot && i>=count || roles && !open) {
      if (ballot) d.text("？",x,590,77,"#72919c");
      else card(d,null,x,625,114,0,-Math.max(.02,1-ease((f-flipFrame+8)/8)));
    } else if(ballot){
      const target=s.votes![id];
      d.text("↓",x,542,35,bright);
      if (target==="none") d.text("無投票",x,605,45,bright);
      else tag(d,target as Piece,x,609,64);
    } else {
      const color=spy?coral:jade;
      d.group(()=>{
        if (roles && c.show!=="result") {
          d.g.translate(x,0);
          d.g.scale(Math.max(.025,ease((f-flipFrame)/9)),1);
          d.g.translate(-x,0);
        }
        graphic(d,art,s.roles[id],x,601,190);
        d.rect(x-139,699,278,63,color,15,deep,3);
        d.text(spy?"アサシン":"隊員",x,730,42,deep);
      });
    }
  }
  if (ballot) d.text(c.title??(tally||"１人ずつ開票"),960,746,55,gold,"center","Heavy",1720);
}

function caption(d: Paint,c: Clip,f: number) {
  const cue=c.cues.find(q=>q.begin<=f && q.end>f);
  if(!cue)return;
  const narrator=c.speaker==="NARRATOR";
  if(narrator){
    d.rect(60,915,210,85,deep,19,gold,4);
    d.text("解説",165,955,48,gold);
  }else{
    const id=c.speaker as Piece;
    tag(d,id,168,918,70);
    d.text(scope(c),168,1002,39,col(id),"center","Heavy",300);
    d.rect(0,844,W,5,col(id));
  }
  const lines=cue.lines;
  for(const [i,t] of lines.entries()){
    const y=957+(i-(lines.length-1)/2)*87;
    const font=d.text(t,1091,y,lines.length===1?71:68,bright,"center","Heavy",1510);
    d.minCaption=Math.min(d.minCaption,font);
  }
}

export class Director {
  d=new Paint();
  constructor(readonly r: Replay,readonly art: Art){}
  frame(c: Clip, f: number) {
    const {d,r,art}=this;
    const time=(c.start+f)/fps;
    const s=r.positions[c.position], before=r.positions[c.turn-1]??s;
    const fr: Frame={d,r,c,f,s,before,art,time,ids:r.ids as Piece[],
      level:c.speaker==="NARRATOR" ? 0 : c.amplitude[f-c.lead]??0};
    const noHud=["title","goal","order","roles","ballot","result","credits","lesson","lineup",
      "history","choice","accusations"].includes(c.scene) || c.show==="blind" || !!c.alternate;
    const action=["open","place","board","swap"].includes(c.scene);
    let status=c.scene==="roll"&&f<rollFrame ? before : s;
    if(c.scene==="place"){
      const step=Math.round((c.pace??.96)*fps);
      const i=Math.min(Math.floor(f/step),(c.end??c.turn)-c.turn);
      status=r.positions[c.turn+i-Number(f-i*step<Math.round(step*.64))];
    }else if(c.scene==="open"&&f<flipFrame || c.scene==="swap"&&f<24)status=before;
    if(c.scene==="draw"&&f<17)status=before;
    backdrop(d,art,time,!!c.night,noHud?-1:progress(status));
    if (action) status=repair(fr);
    else if (["title","seats"].includes(c.scene)) group(fr);
    else if (["pair","close","hand"].includes(c.scene)) closeUp(fr);
    else if (["goal","order","roll","event","queue"].includes(c.scene)) info(fr);
    else if (["risk","case","reserve"].includes(c.scene)) evidence(fr);
    else if (["ballot","roles","result"].includes(c.scene)) result(fr);
    else if (c.scene==="lesson") lesson(fr);
    else if (c.scene==="lineup") lineup(fr);
    else if (c.scene==="intent") intent(fr);
    else if (c.scene==="submit"||c.scene==="mix") submission(fr);
    else if (c.scene==="suspects") suspects(fr);
    else if (c.scene==="eventChoice") eventChoice(fr);
    else if (c.scene==="draw") drawCard(fr);
    else if (c.scene==="duo") statements(fr);
    else if (c.scene==="choice") choice(fr);
    else if (c.scene==="spread") spread(fr);
    else if (c.scene==="history") history(fr);
    else if (c.scene==="fork") fork(fr);
    else if (c.scene==="accusations") accusations(fr);
    else if (c.scene==="route") route(fr);
    else if (c.scene==="impact") changes(fr);
    else if (c.scene==="credits") {
      d.text("ニャーメンズ",960,129,90,gold,"center","Display");
      for (const [i,id] of fr.ids.entries()){
        const x=center(i,5,327);
        mascot(d,id,x,429,207,{time,face:.25*(2-i),mood:"happy"});
        tag(d,id,x,484,50);
      }
      d.text("音声合成　VOICEVOX Nemo",960,609,59,bright);
      d.text("音楽・効果音　OpenAI Sound",960,689,45,"#c0e4dd");
      d.text("ボド箱　｜　ＡＩ５人の対戦記録",960,766,42,jade);
    } else throw Error("未対応の場面");
    if(!noHud) counter(d,status,!!c.night);
    caption(d,c,f);
    if(c.scene==="credits" && f>c.frames-14)d.rect(0,0,W,H,"rgba(4,13,20,"+clamp((f-c.frames+14)/14)+")");
    return d.canvas;
  }
}
