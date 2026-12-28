import { type Piece } from "../../../core/film/cast.js";
import { ease, gold } from "../../../core/film/paint.js";
import { arrow, bright, card, center, col, copper, coral, deep, jade, lerp, mascot, name, plate, smooth, tag } from "./art.js";
import { headline, note } from "./lessons.js";
import { eye } from "./spotlight.js";
import { cueStart, header, type Frame } from "./table.js";
import { branches, drawnNumbers, routes } from "./view.js";

// 公開された並びから数字の順に移動する。間の札はまだ使っていない数字だけを淡く表示する。
export function spread(fr:Frame){
  const {d,c,s,f}=fr;
  const up=c.target==="up", step=up?1:-1;
  const original=s.revealedCards!;
  const sorted=[...original].sort((a,b)=>(a-b)*step);
  const at=sorted.indexOf(c.feature!), previous=sorted[at-1];
  const used=new Set([...s.track.up,...s.track.down,s.track.recycleBox,...s.burnedCards]);
  const gaps=previous?Array.from({length:Math.abs(c.feature!-previous)-1},(_,i)=>previous+(i+1)*step)
    .filter(n=>!used.has(n)):[];
  header(fr,up?"小さい順":"大きい順",true,false);
  headline(fr,"どの数字を飛ばす？",185);
  const from=Math.min(310,1560/original.length);
  const slide=smooth((f-2)/27), gap=ease((f-Math.max(25,cueStart(fr)))/12);
  const extra=gaps.length?Math.min(700,166*gaps.length)*gap:0;
  const width=Math.min(from,(1660-extra)/sorted.length);
  const x=(i:number)=>center(i,sorted.length,width)+(i<at?-.5:.5)*extra;
  for(const [i,n] of original.entries()){
    const j=sorted.indexOf(n), y=450+Math.sin(slide*Math.PI)*Math.sign(i-j)*99;
    card(d,n,lerp(center(i,original.length,from),x(j),slide),y,Math.min(183,width*.85),0,1,
      c.feature===n && gap>0?gold:undefined);
  }
  if(gap && gaps.length)d.group(()=>{
    d.g.globalAlpha=gap;
    const mid=(x(at)+x(at-1))/2, w=extra/gaps.length;
    if(gaps.length<=6)for(const [i,n] of gaps.entries()){
      const px=center(i,gaps.length,w,mid), size=w*.81;
      d.rect(px-size/2,450-size*.67,size,size*1.34,"#4e2330",15,coral,4);
      d.text(n,px,446,78,bright,"center","Digits",size*.85);
    }
    else d.text(gaps.length+"枚",mid,451,65,coral,"center","Display",extra*.8);
    d.text("飛ばす数字",mid,gaps.length<=6?601:552,46,coral,"center","Heavy",Math.max(190,extra));
  });
  note(fr,"",gold,728);
}

// 「最初からあった」「補充で引いた」を実際の記録で照合する。左は配札、右は補充順。
export function history(fr:Frame){
  const {d,c,r,f,level,time}=fr;
  const id=c.focus??c.speaker as Piece;
  const first=[...r.positions[0].hands[id]].sort((a,b)=>a-b), drawn=drawnNumbers(r,c.position,id);
  header(fr,"記録と照合",false,false);
  eye(fr,1532);
  headline(fr,name(id)+"は、いつ引いた？",163);
  mascot(d,id,242,534,265,{time,face:.6,level,mood:c.mood});
  tag(d,id,242,603,63);
  for(const [i,group] of [first,drawn].entries()){
    const x=center(i,2,718,1138), tone=i?jade:copper, w=Math.min(196,635/group.length);
    plate(d,x-341,249,682,399,deep,tone);
    d.text(i?"山札から引いた順":"最初の手札",x,307,50,tone);
    for(const [j,n] of group.entries()) {
      const px=center(j,group.length,w,x);
      const lit=n===c.feature&&f>=cueStart(fr);
      const y=487-(lit?ease((f-cueStart(fr))/9)*23:0);
      card(d,n,px,y,w*.77,0,1,lit?gold:undefined);
      if(lit)d.shape([px-15,619,px+15,619,px,598],gold);
      if(i&&j)arrow(d,px-w*.595,487,px-w*.41,487,jade,9);
    }
  }
  note(fr,"",gold,735);
}

// 公開札を置く手だけを変え、同じ人の手札２枚で、その時点で使える列を比べる。
export function fork(fr:Frame){
  const {d,c,s,f}=fr, n=s.revealedCards![0];
  const rows=branches(s);
  header(fr,"２つの置き方",false,false);
  eye(fr,1532);
  headline(fr,n+"をどちらに置く？",163);
  for(const [i,board] of rows.entries()){
    const x=center(i,2,825), tone=i?copper:jade;
    const p=i?ease((f-cueStart(fr))/12):1;
    d.group(()=>{
      d.g.globalAlpha=p;
      plate(d,x-390,234,780,421,deep,tone);
      d.text(n+"を"+(i?"右のダウン":"左のアップ")+"へ",x,292,52,tone);
      for(const [j,num] of c.cards!.entries()){
        const y=411+148*j;
        const ok=routes(board.track,num);
        card(d,num,x-260,y,98);
        for(const k of [0,1]){
          const valid=k?ok.down:ok.up;
          const px=x-49+250*k;
          d.rect(px-117,y-49,234,98,valid?k?copper:jade:"#343648",17);
          d.text((valid?"○ ":"× ")+(k?"右":"左"),px,y-1,50,valid?deep:"#b0adbd");
        }
      }
    });
  }
  note(fr,name(c.focus!)+"の手札から、置ける列を比べる",gold,737);
}

// 投票結果より前の、１巡分の証言だけ。投票先や非公開コメントを読まない。
export function accusations(fr:Frame){
  const {d,c,ids,time,f}=fr;
  header(fr,"投票前の発言",false,false);
  headline(fr,"誰が、誰を疑っている？",164);
  for(const [i,id] of ids.entries()){
    const {suspect,quote}=c.accusations!.find(a=>a.id===id)!;
    const y=267+i*108, hue=col(suspect);
    const p=ease((f-cueStart(fr)-i*3)/11);
    d.group(()=>{
      d.g.globalAlpha=p;
      d.g.translate(0,11*(1-p));
      d.rect(211,y-47,1498,98,deep,23,"#6a889b",2);
      mascot(d,id,293,y+40,86,{time,face:.63});
      tag(d,id,426,y,54);
      d.text("「"+quote+"」",881,y-3,45,bright,"center","Heavy",764);
      arrow(d,1284,y,1420,y,hue,12);
      tag(d,suspect,1531,y,56);
      d.text("？",1644,y-3,57,hue);
    });
  }
}
