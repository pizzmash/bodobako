import { living } from "../../../../../../packages/shared/src/games/hellapagos/common.js";
import { hellapagosCards } from "../../../../../../packages/shared/src/games/hellapagos/cards.js";
import { cardName } from "../../decisions.js";
import type { Director } from "../director.js";
import { ease, W } from "../paint.js";
import { captionCues, fps, ja } from "../script.js";
import { islandCard } from "./principles.js";
import { actionPicture, aqua, edge, floor, label, navy, pale, paper, pawn, plate, red, sceneBase, sun, white } from "./skin.js";

export function costs(d:Director){
  sceneBase(d);
  const reduced=d.c.page===1;
  const n=living(d.b).length;
  d.text("１人につき、２回分",W/2,151,87,white,"center","Display",1117,12,edge);
  for(const [i,title] of ["夜の配給","船に積む分"].entries()){
    const x=598+724*i;
    const t=reduced?ease((d.t-.78-i*.23)/.58):0;
    const y=482+t*44;
    plate(d,x-293,y-204,586,408,navy,29);
    d.text(title,x,y-110,66,white,"center","Display",521);
    d.item("water",x-126,y+61,194);
    d.item("food",x+126,y+61,194);
    if(reduced && t>.5)d.text("＋１人分",x,y+60,96,sun,"center","Display",540,20,edge);
  }
  if(!reduced)d.text("＋",W/2,492,85,aqua);
  else d.text(n+"人 → "+(n-1)+"人",W/2,275,54,sun,"center","Display",514,11,edge);
}

export function basket(d:Director) {
  sceneBase(d);
  const {c}=d;
  const beat=Math.round(d.t*fps);
  const cues=captionCues(c);
  const second=beat>=(cues[1]?.begin ?? 45);
  const y=426+9*Math.sin(d.t*2.7);
  plate(d,327,y-237,420,474,paper,35);
  d.item("basket",537,y,362);
  d.text(hellapagosCards.basket.name,537,736,69,white,"center","Display",835,12,edge);
  if(c.page===2 || c.page===3){
    const guess=c.page===2;
    d.text(guess?"紫の勘違い":"実際の効果",1260,282,85,guess?"#cea3ff":aqua,"center","Display",825,14,edge);
    if(!guess)d.text("配給を終える",1260,463,93,white,"center","Display",878,16,edge);
    if(second)d.text(guess?"手札が回る？":"手札の交換なし",1260,guess?508:626,guess?103:78,
      guess?sun:white,"center","Display",939,15,edge);
    return;
  }
  d.text("配給で足りないとき",1260,299,76,white,"center","Display",884,12,edge);
  if(second)d.text("水も食料も０",1260,454,93,sun,"center","Display",911,14,edge);
  if(beat>=(cues[2]?.begin??90))d.text("配給は終了",1260,609,78,white,"center","Display",841,13,edge);
}

export function dirty(d: Director) {
  sceneBase(d);
  const wave=10*Math.sin(d.t*2.6);
  const frame=Math.round(d.t*fps), cues=captionCues(d.c);
  const ready=frame>=(cues[1]?.begin??47);
  const example=frame>=(cues[2]?.begin??Infinity);
  islandCard(d,"dirty",502,489,373,cardName("dirty"));
  d.text(example?"仮に１匹でも":"マヒしても",502,202,76,white,"center","Display",693,14,edge);
  if(ready){
    d.text(frame>=(cues[3]?.begin??Infinity)?"紫は脱出できた":"乗船できる",1365,202,85,sun,"center","Display",746,13,edge);
    d.item("rafts",1365,552+wave,457);
    pawn(d,d.c.focus!,1365,605+wave,252,-.52,{mood:"happy",mute:true});
  }
}

export function origin(d:Director){
  sceneBase(d);
  const lift=15*Math.sin(3*d.t);
  d.g.globalAlpha=.42;
  d.rect(0,0,W,floor,navy);
  d.g.globalAlpha=1;
  d.item("bullet",960,398+lift,395);
  d.text("３発目の弾は、どこから？",960,694,83,white,"center","Display",1577,12,edge);
}

// ここで比較するのは、３人で夜を越した後の２人分と１人分。分数の一覧は作らない。
export function bridge(d:Director){
  sceneBase(d);
  const { c,b }=d;
  const n=living(b).length;
  const goal=n+2;
  if(!c.page){
    d.text("２人で帰るには",960,139,89,white,"center","Display",1002,16,edge);
    d.text(n+"人分",526,394,106,sun,"center","Display",446,16,edge);
    d.text("今夜",526,529,67,white,"center","Display",419,9,edge);
    d.text("＋",755,411,88,white);
    d.text("２人分",990,394,106,sun,"center","Display",446,16,edge);
    d.text("出航",990,529,67,white,"center","Display",415,9,edge);
    d.text("＝",1217,411,88,white);
    d.item("water",1435,331,121);
    d.item("food",1435,499,121);
    for(const y of [331,499])d.text(goal,1593,y,123,aqua,"center","Digits",191,12,edge);
    return;
  }
  if(c.page===3){
    const left=b.food-n;
    d.text("このまま夜を迎えると",960,175,79,white,"center","Display",1176,15,edge);
    for(let i=0;i<b.food;i++){
      const x=W/2+(i-(b.food-1)/2)*324;
      const shrink=i<n?1-.85*ease((d.t-.34-i*.39)/.5):1;
      d.group(()=>{
        d.g.globalAlpha=shrink;
        d.item("food",x,425,268*shrink);
      });
    }
    if(d.t>1.7)d.text("残る食料は "+left+"人分",960,685,91,sun,"center","Display",1295,16,edge);
    return;
  }
  const fish=c.page===1;
  const shown=fish?"３匹釣ってミルを使う":"水を汲む";
  d.text(shown,W/2,175,81,white,"center","Display",1220,14,edge);
  d.group(()=>{
    d.rect(260,279,498,327,navy,30);
    d.g.clip();
    actionPicture(d,fish?"fish":"water",260,279,498,327);
  });
  const cues=captionCues(c), frame=Math.round(d.t*fps);
  if(fish)d.text("食料２ → 水２",509,679,68,white,"center","Display",583,12,edge);
  if(!fish || frame>=(cues[1]?.begin??0)){
    d.text("→",930,442,111,pale);
    d.text(fish?"２人脱出":"１人脱出",1387,437,139,sun,"center","Display",668,15,edge);
  }
  if(!fish || frame>=(cues[2]?.begin??0))
    d.text(fish?"３匹の確率は６分の１":"手札は使わない",1380,679,63,white,"center","Display",846,12,edge);
}

export function rescuePair(d:Director,id:string,exempt:string){
  const water=d.b.need==="water";
  const left=d.replay.ids.indexOf(id)<d.replay.ids.indexOf(exempt);
  const t=ease((d.t-.15)/.49);
  sceneBase(d);
  for(const [who,x] of [[id,left?483:1437],[exempt,left?1437:483]] as const){
    pawn(d,who,x,609,412,x<W/2 ? .73 : -.73,{mute:true});
    label(d,who,x-109,701,218,79);
  }
  if(water){
    const sign=left?1:-1;
    islandCard(d,"dirty",W/2+sign*156*(1-t),407,320,"にごった水",paper);
    d.text("渡す？",W/2,700,73,sun,"center","Display",582,10,edge);
  }else{
    d.text(ja(exempt)+"は免除",W/2,359,81,white,"center","Display",506,12,edge);
    d.text(ja(id)+"だけが候補",W/2,514,78,red,"center","Display",584,12,edge);
  }
}
