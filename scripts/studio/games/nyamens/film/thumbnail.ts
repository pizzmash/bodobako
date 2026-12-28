import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { loadImage } from "@napi-rs/canvas";
import { isPiece, type Piece } from "../../../core/film/cast.js";
import { loadFonts } from "../../../core/film/fonts.js";
import { gold, Paint, W, H } from "../../../core/film/paint.js";
import type { Replay } from "../replay.js";
import { artwork, graphic, bright, card, cog, deep, jade, mascot, paw, screw, stroke } from "./art.js";

interface Lineup {
  layout: "lineup";
  headline: string;
  accent: string;
}

interface Cover {
  layout?: undefined;
  turn: number;
  observer: Piece;
  headline: string;
  accent: string;
  // 伏せて集めた実際の公開札１枚、またはその試合のイベント３種。
  feature?: number;
  events?: boolean;
}

function canvas(){
  const d=new Paint();
  d.canvas.width=W*2;d.canvas.height=H*2;
  d.g.scale(2,2);
  d.g.lineJoin="round";d.g.lineCap="round";
  return d;
}

function save(d:Paint,root:string,quality:number){
  let data=d.canvas.toBuffer("image/jpeg",quality);
  if(data.length>2*1024*1024)data=d.canvas.toBuffer("image/jpeg",87);
  writeFileSync(root+"/thumbnail.jpg",data,{mode:0o600});
  console.log(root+"/thumbnail.jpg",data.length,"bytes");
}

// 役職の分からない５人の絵を固定し、背景と駒の間に角ゴシックの見出しを組む。
async function lineup(root:string,cover:Lineup){
  assert(cover.headline && cover.accent);
  const [background,players]=await Promise.all(["background","players"].map(key=>
    loadImage(readFileSync(root+"/art/cover-"+key+".png"))));
  assert(players.width===2*W && players.height===2*H,"５人の透過画像は3840×2160で用意してください");
  const d=canvas(), text=canvas(), g=text.g;
  g.font="229px Heavy";
  g.textAlign="left";g.textBaseline="alphabetic";
  // 全角の約物や仮名の左右の余白を除き、字面の間隔を揃える。
  const letters=[cover.headline,cover.accent].flatMap((part,i)=>[...part].map(ch=>{
    const m=g.measureText(ch);
    return {ch,color:i?"#ffdc29":"#fff8e2",width:m.actualBoundingBoxRight+m.actualBoundingBoxLeft,left:m.actualBoundingBoxLeft};
  }));
  const gap=21, natural=letters.reduce((n,t)=>n+t.width,0)+(letters.length-1)*gap;
  const width=Math.min(1738,natural*1.25);
  g.translate((W-width)/2,552);
  g.scale(width/natural,1);
  // 影と縁を全字分先に描き、隣の縁で字を隠さない。
  for(const [y,weight,ink] of [[12,40,"#050918"],[0,32,"#050d1c"],[0,.6,null]] as const){
    let offset=0;
    for(const t of letters){
      g.lineWidth=weight;g.fillStyle=g.strokeStyle=ink??t.color;
      g.strokeText(t.ch,offset+t.left,y);
      g.fillText(t.ch,offset+t.left,y);
      offset+=t.width+gap;
    }
  }
  d.g.drawImage(background,0,0,W,H);
  d.group(()=>{
    d.g.shadowColor="#ff174e";d.g.shadowBlur=60;
    d.g.drawImage(text.canvas,0,0,W,H);
  });
  d.g.drawImage(players,0,0,W,H);
  save(d,root,96);
}

export async function thumbnail(r:Replay, root:string) {
  const cover:Cover|Lineup=JSON.parse(readFileSync(root+"/cover.json","utf8"));
  await loadFonts();
  if(cover.layout==="lineup")return lineup(root,cover);
  const action=r.rounds[cover.turn-1].steps[0];
  assert(isPiece(action.playerId));
  const actor=action.playerId, target=action.move.type==="place-card"?action.move.destination:null;
  const number=action.move.type==="place-card"?action.move.card:cover.feature;
  if(cover.events) {
    const found=new Set(r.positions.map(s=>s.drawnCard));
    assert((["okami","shirokuma","tuning"] as const).every(k=>found.has(k)),"３種類が出た回を指定してください");
  }else if(!target){
    assert(action.move.type==="confirm-submission" && number && r.positions[cover.turn].revealedCards?.includes(number),
      "表紙の札を公開した turn を指定してください");
  }
  const observer=cover.observer;
  assert(isPiece(observer) && actor!==observer && cover.headline && cover.accent);
  const box=target==="recycle";
  const icons=cover.events?await artwork(root):undefined;
  const d=canvas(),g=d.g;
  const bg=g.createRadialGradient(981,792,120,960,698,1175);
  const dark=!target&&!cover.events;
  bg.addColorStop(0,dark?"#f7834e":"#359884");bg.addColorStop(.56,dark?"#8e324b":"#106170");
  bg.addColorStop(1,dark?"#301d47":"#072039");
  g.fillStyle=bg;g.fillRect(0,0,W,H);
  d.group(()=>{
    g.translate(960,822);
    for(let i=0;i<29;i++){
      g.rotate(Math.PI*2/29);
      d.shape([0,0,-80,-1480,86,-1480],"#ffc55514");
    }
  });
  for(const side of [-1,1]){
    cog(d,960+side*853,245,324,.33,"#d1ffc629",13);
    cog(d,960+side*609,31,123,.5,"#fecd722d",11);
    for (let i=0;i<4;i++)d.star(960+side*[715,254,438,876][i],[834,506,713,291][i],
      [40,25,33,45][i],i%2?bright:gold);
  }
  // 本編と同じニャー面と数字札。役職・勝者や裏向きの手札は載せない。
  const pieces=[observer,actor];
  for (const [i,id] of pieces.entries()){
    const side=i===0?-1:1;
    mascot(d,id,960+side*(cover.events?676:dark?643:566),cover.events?1086:1143,cover.events?550:dark?615:676,{mood:i===0?"surprised":"worried",face:-side*.62,tilt:side*.068,
      signal:i===1,level:i===0?.66:0,shadow:false},i===1&&!cover.events);
  }
  if(icons) {
    for(const [i,id] of (["shirokuma","tuning","okami"] as const).entries())d.group(()=>{
      const mid=i===2, sign=mid?0:i?1:-1;
      g.translate(960+sign*320,mid?784:724);
      g.rotate(sign*.13);g.scale(.85,.85);
      d.rect(-165,-213,330,426,bright,33,deep,15);
      d.rect(-148,-197,296,394,"transparent",22,"#ecab4e",8);
      graphic(d,icons,id,0,-37,236);
      d.text(["シロクマ","チューニング","オオカミ"][i],0,127,50,deep,"center","Display",265);
    });
  }else if(!target){
    for(const k of [-2,2,-1,1]){
      card(d,null,960+k*98,855+Math.abs(k)*28,264,k*.26,-1,bright);
    }
    card(d,number!,960,737,360,-.043,1,gold);
    for(const sign of [-1,1]){
      d.text("？",960+sign*267,564,135,gold,"center","Display",151,23,deep);
      d.star(960+sign*380,697,38,bright);
    }
  }else{
    d.group(()=>{
      g.translate(960,865);
      d.rect(-267,-52,534,192,deep,31,deep,13);
      d.rect(-249,-38,498,149,"#5d382c",30,"#f8b85e",16);
      d.rect(-218,-12,436,81,deep,22,"#321a1c",7);
    });
    for(const side of [-1,1]){
      const x=960+side*193;
      stroke(d,[x,596,x-side*28,764],deep,22);stroke(d,[x,596,x-side*28,764],gold,11);
      d.star(x,738,42,bright);
    }
    card(d,number!,960,709,304,.15,1,gold);
    d.rect(687,932,546,183,"#d58743",18,deep,18);
    d.rect(695,939,530,158,"#edad58",14,"#ffe5aa",8);
    screw(d,737,1008,20,1.2);screw(d,1183,1008,20,-.67);
    d.text(box?"リサイクル箱":target==="up"?"↑ アップ":"↓ ダウン",960,1001,66,deep,"center","Display",381);
  }
  d.group(()=>{
    g.translate(960,86);g.rotate(-.015);g.scale(.88,.85);
    d.ribbon(-574,-69,1148,139,deep,35);
    d.ribbon(-556,-56,1112,109,gold,34);
    paw(d,-474,-2,39,deep);
    d.text("ニャーメンズ", -170,-7,78,deep,"center","Display",466);
    d.ribbon(106,-56,450,109,"#0d2e41",34);
    d.text(cover.events?"実戦で解説":"ＡＩ５人対戦",327,-8,56,jade,"center","Display",351);
  });
  d.group(()=>{
    g.translate(960,308);g.rotate(-.024);
    const base=224;
    g.font=base+"px Display, Heavy";
    const a=g.measureText(cover.headline).width,b=g.measureText(cover.accent).width;
    const k=Math.min(1.03,1630/(a+b));
    for(const [i,txt] of [cover.headline,cover.accent].entries()){
      const x=k*(i?a:-b)/2+(i?16:-16);
      d.text(txt,x,21,base*k,deep,"center","Display",1850,48,deep);
      d.text(txt,x,0,base*k,i?gold:bright,"center","Display",1850,39,deep);
    }
  });
  save(d,root,94);
}
