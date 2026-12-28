import { gold, ease } from "../../../core/film/paint.js";
import { arrow, bright, card, center, copper, coral, deep, jade, name, plate } from "./art.js";
import { headline, note } from "./lessons.js";
import { variant } from "./script.js";
import { eye } from "./spotlight.js";
import { cueStart, header, type Frame } from "./table.js";
import { held, impact, routes } from "./view.js";

export function route(fr:Frame){
  const {d,c,f,s}=fr, n=c.feature!;
  const id=held(s,n);
  const options=routes(s.track,n), vals=[s.track.up.at(-1),s.track.recycleBox,s.track.down.at(-1)];
  header(fr,id?"手札を確認":"置き先を確認",false,false);
  if(id)eye(fr,1533);
  headline(fr,id?name(id)+"の "+n+" はどこに置ける？":n+" はどこに置ける？",159);
  card(d,n,304,453,243,0,1,gold);
  arrow(d,482,453,590,453,bright,17);
  for(const [i,k] of (["up","recycle","down"] as const).entries()){
    const x=center(i,3,409,1220),ok=options[k],v=vals[i];
    const beside=[jade,gold,copper][i];
    const p=ease((f-cueStart(fr)-6*i)/8);
    const hue=ok?jade:coral;
    const subtitle=i===1?(ok?"空き１枚":"使用中"):!v?"空の列":i===0?(ok?"より大きい":"小さすぎる"):(ok?"より小さい":"大きすぎる");
    plate(d,x-181,247,362,399,deep,p===1&&c.target===k?gold:"#769499");
    d.text(["↑ アップ","箱","↓ ダウン"][i],x,302,47,beside);
    if(v)card(d,v,x,434,118);else d.text("空",x,423,78,bright);
    if(p>0)d.group(()=>{
      d.g.globalAlpha=p;
      d.rect(x-164,545,328,81,hue,14);
      d.text((ok?"○ ":"× ")+subtitle,x,582,45,deep,"center","Heavy",302);
    });
  }
  const left=Number(options.up)+Number(options.down);
  note(fr,left===2?"両方の列が使える":left?(options.up?"アップ":"ダウン")+"に置ける":options.recycle?"箱にしか置けない":
    id?"今、出したら置けない":"１枚でも置けなければ修理失敗",left?jade:options.recycle?gold:coral,728);
}

export function changes(fr:Frame){
  const {d,c,f,s,before,r}=fr;
  const start=c.since===undefined?before:r.positions[c.since];
  const info=impact(start,s);
  const chosen=c.feature;
  const list=[info.lost,info.tight,info.restored,info.blocked].find(a=>chosen?a.includes(chosen):a.length)??[];
  const more=list===info.restored, bad=list===info.lost||list===info.blocked;
  const hue=bad?coral:more?jade:gold;
  const at=cueStart(fr);
  const p=ease((f-at)/11);
  const key=c.target??(start.track.up.at(-1)!==s.track.up.at(-1)?"up":"down");
  const up=key==="up", box=key==="recycle", tone=up?jade:box?gold:copper;
  const get=(v:typeof s)=>key==="recycle"?v.track.recycleBox:v.track[key].at(-1);
  const a=get(start),b=get(s);
  header(fr,"配置の影響",false,false);
  headline(fr,bad?"両方の列から締め出された札":more?"置き先が増えた札":"置ける列が１つ減った札",164);
  d.text(up?"↑ アップ":box?"箱":"↓ ダウン",328,364,55,tone);
  for(const [i,v] of [a,b].entries()){
    const x=center(i,2,292,810);
    if(v)card(d,v,x,362,156,0,1,i?gold:undefined);
    else d.text("空",x,359,76,bright);
  }
  arrow(d,772,360,855,360,tone,15);
  const total=list.length;
  if(p>0) d.group(()=>{
    d.g.globalAlpha=p;
    const msg=bad?"両列とも不可":more?"選択肢が増えた":total?"片方の列だけ":"影響なし";
    d.rect(1188,265,478,188,deep,29,hue,4);
    d.text(msg,1427,312,44,bright);
    d.text(total+" 枚",1427,394,73,hue,"center","Display",361);
  });
  if(!list.length){
    note(fr,"",gold,648);
    return;
  }
  const gap=Math.min(177,1640/list.length);
  for(const [i,n] of list.entries()){
    const fade=ease((f-at-i*1.8)/9);
    if(!fade)continue;
    d.group(()=>{
      d.g.globalAlpha=fade;
      card(d,n,center(i,list.length,gap),584+(1-fade)*28,Math.min(127,gap*.86),0,1,n===chosen?hue:undefined);
    });
  }
  note(fr,bad?(s.track.recycleBox===null?"今、救えるのは箱の１枚だけ":"箱も使用中。今は置けない"):"",hue,743);
}

export function choice(fr:Frame){
  const {c,d,f,r,before}=fr;
  header(fr,"もし別の札なら",false,false);
  eye(fr,1530);
  headline(fr,name(c.focus!)+"の手札で比べる",163);
  const alt=variant(before,c);
  for(const [i,s] of [r.positions[c.end!],alt].entries()){
    const x=center(i,2,808), tone=i?jade:gold;
    const v=i?c.replacement!:c.feature!;
    const fail=s.phase==="vote";
    const effect=fail?"修理失敗":s.result?"修理成功":
      alt.phase==="vote"||r.positions[c.end!].phase==="vote"?"すべて配置":
      s.track.recycleBox===null?"箱は空いたまま":"箱は使用中";
    const p=i?ease((f-cueStart(fr))/12):1;
    d.group(()=>{
      d.g.globalAlpha=p;
      plate(d,x-381,235,762,415,deep,tone);
      if(c.cards && c.target && c.target!=="recycle") {
        const test=c.cards[0], dest=c.target;
        const target=dest==="up"?"アップ":"ダウン";
        const available=routes(s.track,test)[dest];
        const hue=available?jade:coral;
        d.text(i?"もしも "+v+" を出したら":"実戦で "+v+" を提出",x,295,50,tone);
        card(d,test,x-204,436,119,0,1,hue);
        arrow(d,x-111,436,x+92,436,hue,15);
        d.text(target,x+209,350,36,bright);
        const top=s.track[dest].at(-1);
        if(top)card(d,top,x+209,452,106,0,1,tone);
        else d.text("空",x+209,452,49,bright);
        d.text(available?"○ 置ける":"× 置けない",x,591,58,hue,"center","Display",637);
        return;
      }
      d.text(i?"仮の提出":"実際の提出",x-226,308,45,tone);
      card(d,v,x-226,466,143,0,1,tone);
      for(const [j,n] of [s.track.up.at(-1),s.track.recycleBox,s.track.down.at(-1)].entries()){
        const px=center(j,3,149,x+128);
        d.text(["アップ","箱","ダウン"][j],px,336,38,[jade,gold,copper][j]);
        if(n)card(d,n,px,452,102);else d.text("空",px,452,61,bright);
      }
      d.text(effect,x+128,591,47,fail?coral:bright,"center","Heavy",454);
    });
  }
  note(fr,"ほかの人の提出札は変えずに比較",gold,737);
}
