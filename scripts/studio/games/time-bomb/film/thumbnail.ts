import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { readFileSync, writeFileSync } from "node:fs";
import { loadFonts } from "../../../core/film/fonts.js";
import type { Piece } from "../../../core/film/cast.js";
import type { Replay } from "../replay.js";
import { Art, deep, gold, navy, white } from "./art.js";
import { backdrop, halo } from "./stage.js";

type Cover = { title: string; question: string; dark?: boolean; turn?: number; rematch?: boolean };

export function cover(r: Replay, s: Cover) {
  const a=new Art();
  a.canvas=createCanvas(3840,2160);
  a.g=a.canvas.getContext("2d");
  a.g.scale(2,2);
  const ids=r.ids as Piece[];
  const dark=s.dark;
  backdrop(a,dark?"night":"sun",.8);
  if (dark) {
    a.shape([1370,0,1920,0,1920,1080,1000,1080],"#ffc932");
    a.line([1370,0,1000,1080],white,17);
  } else {
    a.shape([1370,0,1920,0,1920,1080,1000,1080],"#153758");
    a.line([1370,0,1000,1080],white,17);
  }
  halo(a,1458,526,487,4,dark);
  a.rays(1460,512,529,dark?"#fff3bc88":"#4a9cc866",.1,16);
  a.bomb(1428,521,291,1.3);
  a.cable([1166,1125,1051,879,1131,744,1303,803,1490,866,1443,1010,1951,987],48);
  a.pliers(1266,789,478,.94,-1.41);
  a.group(() => {
    a.g.translate(625,135);
    a.g.rotate(-.04);
    a.ribbon(-526,-58,1041,126,dark?gold:navy,38);
    a.text("タイムボム",s.rematch?-223:-193,0,81,dark?deep:white,"center","Display",561);
    a.text(s.rematch?"AI５人 全２戦":"AI ５人対戦",s.rematch?232:266,0,66,dark?deep:gold,"center","Display",440);
  });
  function line(text:string, y:number, size:number, color:string, edge:string, max:number) {
    a.group(() => {
      a.g.translate(605,y);
      a.g.rotate(-.045);
      a.text(text,0,19,size,"#08152c","center","Display",max,40,"#08152c");
      a.text(text,0,0,size,color,"center","Display",max,33,edge);
      a.text(text,0,0,size,color,"center","Display",max);
    });
  }
  line(s.title,367,229,white,navy,1086);
  line(s.question,625,246,dark?gold:"#ff493d",navy,1086);
  if(s.turn){
    assert(r.cuts.includes(s.turn));
    const move=r.positions[s.turn].board.history.at(-1)!;
    const pair=ids.filter(id=>id===move.cutterId||id===move.targetId);
    for(const [i,id] of pair.entries()){
      a.actor(id,274+i*430,1121,435,{face:i===0?.58:-.58,tilt:i===0?.065:-.065,mood:i===0?"worried":"surprised"});
    }
  } else {
    for(const [i,id] of ids.entries()){
      a.actor(id,154+i*212,1015+7*Math.abs(i-2),199+6*(2-Math.abs(i-2)),
        {face:.5,tilt:.035,mood:i%2?"worried":"surprised"});
    }
  }
  return a.canvas;
}

export async function thumbnail(r: Replay, root: string) {
  await loadFonts();
  const input:Cover=JSON.parse(readFileSync(root+"/cover.json","utf8"));
  assert(input.title && input.question);
  const canvas=cover(r,input);
  const jpeg=canvas.toBuffer("image/jpeg",94);
  assert(jpeg.length<2_000_000,"表紙のファイルサイズを確認してください");
  writeFileSync(root+"/thumbnail.jpg",jpeg,{mode:0o600});
}
