import type { HellapagosKind as Kind } from "../../../../../../packages/shared/src/games/hellapagos/cards.js";
import { Paint, W, H } from "../paint.js";
import { piece } from "../piece.js";
import { colorTable, palette, type Actor, type Mood } from "../script.js";
import { edge, navy, paper, player, sun, white } from "./skin.js";

export interface ColorCover {
  type:"showdown"|"rush"|"lineup"|"storm";
  top:string;
  question:string;
  order:Actor[];
  eyes:Mood[];
  item?:Kind|"rafts"|"wood";
  word?:string;
}

export const proofs: ColorCover[] = [
  {type:"showdown",top:"無人島にＡＩが５人",question:"信じていいの？",order:["RED","BLUE","GREEN","PURPLE","YELLOW"],
    eyes:["confident","worried","angry","surprised","calm"]},
  {type:"lineup",top:"全員、自分が最優先",question:"誰が生き残る？",order:["GREEN","PURPLE","RED","YELLOW","BLUE"],
    eyes:["worried","confident","angry","surprised","calm"]},
  {type:"rush",top:"ＡＩが５人",question:"自分だけでも！",order:["BLUE","GREEN","YELLOW","PURPLE","RED"],
    eyes:["worried","surprised","calm","angry","confident"]},
];

export function contestCover(c: ColorCover) {
  if(!colorTable(c.order)||c.eyes.length!==5)throw Error("サムネイルの色駒を確認してください");
  const d=new Paint(),g=d.g;
  d.canvas.width=W*2;d.canvas.height=H*2;
  g.scale(2,2);g.imageSmoothingQuality="high";
  d.image("shore",0,0,W,H);
  const person=(i:number,x:number,y:number,size:number,face:number,tilt=0,signal=false)=>{
    piece(d,player(c.order[i]),x,y,size,{mood:c.eyes[i],face,tilt,signal,shadow:false});
  };
  const text=(s:string,x:number,y:number,size:number,width:number,color:string,turn=0)=>{
    d.group(()=>{
      g.translate(x,y);g.rotate(turn);
      d.text(s,0,15,size,edge,"center","Display",width,59,edge);
      d.text(s,0,0,size,color,"center","Display",width,34,edge);
    });
  };
  function rays(x:number,y:number){
    d.group(()=>{
      g.translate(x,y);
      for(let i=0;i<32;i++) {
        d.shape([0,0,2100,0,2100,138],"#fff4b42e");
        g.rotate(Math.PI/16);
      }
    });
  }
  if(c.type==="storm"){
    d.image("weather",0,0,W,H,0,2,1,3);
    d.shade(0,0,W,H,["#041327d0","#01192f49","#15304c52"],true);
    rays(1400,596);
    const shooter=player(c.order[4]);
    piece(d,shooter,1444,915,984,{face:-.67,mood:c.eyes[4],prop:"pistol",tilt:-.054});
    for(let i=0;i<4;i++){
      const x=161+205*i;
      person(i,x,780+27*(i%2),276,.81,(i%2?1:-1)*.074);
    }
    d.shade(0,702,W,378,["#04122600","#0311249f","#031525e8"]);
    text(c.top,549,149,160,1011,white,-.037);
    text(c.question,807,918,279,1507,sun,-.042);
    return d.canvas;
  }
  const split=c.type==="showdown";
  if(split){
    d.group(()=>{
      d.shape([1120,0,W,0,W,H,818,H,990,556,909,534],navy);
      g.clip();
      d.image("weather",0,0,W,H,0,2,1,3);
    });
    d.shade(0,0,W,H,["#012137ec","#0728474f","#00183644","#001028cb"]);
    rays(963,475);
    d.shape([1102,0,1141,0,946,517,1037,542,825,H,784,H,951,571,877,549],sun);
    person(0,449,959,847,.94,-.095);
    person(1,1499,954,832,-.99,.11);
    const { item }=c;
    if(item){
      d.group(()=>{
        g.translate(957,475);g.rotate(-.09);
        d.rect(-203,-213,414,461,edge,47);
        d.rect(-194,-228,400,462,paper,39,edge,13);
        d.rect(-171,-205,354,416,"#00000000",31,"#bc6f2b",7);
        d.item(item,2,c.word?-51:8,309);
        if(c.word)d.text(c.word,0,126,71,navy,"center","Display",319);
      });
    }else{
      person(2,855,590,253,.54,-.12);
      person(3,1086,578,275,-.64,.08);
      person(4,961,710,306,-.12);
    }
    text(c.top,951,107,134,1523,white);
  } else if(c.type==="lineup"){
    for(let i=0;i<5;i++) {
      const x=384*i;
      d.group(()=>{
        d.shape([x+53,0,x+461,0,x+320,H,x-86,H],palette[c.order[i]].dark+"8a");
        g.clip();
        person(i,x+191,827,658,(2-i)*.43,(i-2)*.043);
      });
      if(i>0)d.shape([x+53,0,x+73,0,x-64,H,x-86,H],edge);
    }
    d.shade(0,0,W,233,["#000a26cf","#15263200"]);
    text(c.top,W/2,116,168,1691,white);
  } else {
    d.shade(0,0,W,H,["#002337dc","#00608024","#031529bc"]);
    rays(935,504);
    person(0,221,693,481,.63,-.14,true);
    person(1,1662,697,496,-.83,.15);
    person(2,531,799,590,.58,-.15);
    person(3,1399,788,632,-.64,.15);
    person(4,979,823,716,-.15,-.02,true);
    text(c.top,949,111,157,1466,white);
  }
  d.shade(0,607,W,473,["#01132600","#0011276e","#01162adc"]);
  text(c.question,929,862,274,1743,sun,-.042);
  return d.canvas;
}
