import type { Piece } from "../../../core/film/cast.js";
import { suit } from "../../../core/film/piece.js";
import { H, W, clamp, pop } from "../../../core/film/paint.js";
import { Art, cyan, deep, gold, ice, name, navy, palette, red, teal, white } from "./art.js";
import type { Clip } from "./script.js";
import { scope } from "./speech.js";

const pi = Math.PI;
export type Theme = "night" | "sun" | "plum" | "warm" | "safe" | "danger";
const schemes: Record<Theme, string[]> = {
  night: ["#204866","#112a48","#09152c"],
  sun: ["#fff8ce","#ffdc67","#ffb627"],
  plum: ["#49396c","#302757","#171730"],
  warm: ["#fffef3","#fff5d9","#ffeba6"],
  safe: ["#176695","#153d63","#091a36"],
  danger: ["#953146","#532039","#20162a"],
};

// 固定背景はあらかじめ描き、全フレームで同じ画素を使う。
const plates = new Map<Theme, Art["canvas"]>();
function plate(theme: Theme) {
  const old = plates.get(theme);
  if (old) return old;
  const a = new Art(), g = a.g;
  const light = theme === "sun" || theme === "warm";
  const gradient = g.createRadialGradient(919,413,90,960,410,1075);
  schemes[theme].forEach((c,i) => gradient.addColorStop(i/2,c));
  g.fillStyle = gradient;
  g.fillRect(0,0,W,H);
  for (const dx of [-1,1]) for (const dy of [-1,1]) a.group(() => {
    g.translate(dx===1?0:W,dy===1?0:847);
    g.scale(dx,dy);
    const circuit = light?"#b7701928":"#7ec3ea25";
    const pad = light?"#b7701942":"#92d0fc40";
    const paths = [
      [-20,190,77,190,117,150,248,150,269,129],
      [-20,209,84,209,125,168,297,168,359,106],
      [-20,228,91,228,133,186,306,186,321,201],
      [-20,380,56,304,104,304,182,226,208,226],
      [458,-20,458,48,425,81,425,133],
      [480,-20,480,57,545,122,618,122],
      [500,-20,500,48,556,104,651,104,710,45],
    ];
    for (const [i,p] of paths.entries()) {
      a.line(p,circuit,i%2?3:4);
      a.circle(p[p.length-2],p[p.length-1],i%2?6:8,pad);
    }
    a.shape([0,0,408,0,362,46,115,46,0,161],light?"#fff5c641":"#05112655");
    a.line([0,145,108,37,348,37,385,0],circuit,4);
    for(let i=0;i<14;i++) for(let j=0;j<13-i;j++) {
      a.circle(i*16+5,j*16+6,3.4-(i+j)*.18,light?"#98431928":"#accaf526");
    }
  });
  plates.set(theme,a.canvas);
  return a.canvas;
}

export function backdrop(a: Art, theme: Theme, time: number) {
  a.g.drawImage(plate(theme),0,0);
  const light = theme === "sun" || theme === "warm";
  for (let i=0;i<8;i++) {
    const side = i%2, j = Math.floor(i/2);
    const x = side ? W - [208,321,425,618][j] : [208,321,425,618][j];
    const y = [226,201,133,122][j];
    a.alpha(.09+.25*clamp(Math.sin(time*2+i*2)),() => {
      a.circle(x,y,6,light?navy:cyan);
      a.circle(x,847-y,5,light?navy:teal);
    });
  }
}

export function halo(a: Art,x:number,y:number,r:number,t:number,bright=false) {
  const color = bright ? "#82531526" : "#9adfff22";
  a.at(x,y,r/100,() => {
    a.arc(0,0,100,.2,2.1,color,1);
    a.arc(0,0,100,2.4,6,color,1);
    for(let i=0;i<60;i++) a.at(0,0,1,() => {
      a.line([0,-92,0,i%5===0?-85:-90],color,i%5===0?2:.8);
    },i*pi/30);
  },t*.085);
}

export function banner(a: Art, text:string, color=gold, dark=false) {
  const w=120+Math.max(text.length*43,200);
  a.ribbon(-35,43,w+6,81,deep);
  a.ribbon(-35,37,w+6,81,dark?navy:color);
  a.text(text,(w-13)/2,76,42,dark?white:navy,"center","Display",w-94);
}

export function score(a:Art, count:number, flash=0) {
  a.rect(1327,37,536,90,"#071426ed",45,"#4a708d",2.5);
  a.text("解除",1417,81,43,white,"center","Heavy");
  a.text(count,1509,80,58,cyan,"center","Digits");
  for (let i=0;i<5;i++) {
    const x=1577+60*i;
    const pulse = i===count-1 && flash>=0 && flash<20 ? Math.sin(pi*flash/20) : 0;
    if (pulse>0) a.circle(x,81,32+pulse*9,"#36cbff55");
    a.token(x,81,21+9*pulse,i<count);
  }
}

export function mark(a: Art, id: Piece, x: number, y: number, size: number, label?: string) {
  a.at(x,y,size,() => {
    const w=label?320:166;
    a.rect(-w/2,-37,w,77,palette[id].color,25,navy,5);
    suit(a,id,-w/2+44,0,32,navy);
    a.text(name(id)+(label??""),24,-2,48,navy,"center","Display",w-90);
  });
}

export function band(a: Art, c: Clip, frame: number) {
  const cue = c.cues.find(q => frame >= q.begin && frame < q.end);
  const color = c.speaker==="NARRATOR" ? gold : palette[c.speaker].color;
  a.rect(0,843,W,H-843,"#070f20");
  a.rect(0,843,W,4,cue?color:"#32445e");
  if (!cue) return;
  if (c.speaker === "NARRATOR") {
    a.rect(66,921,185,84,navy,22,gold,4);
    a.text("解説",158,960,46,gold,"center","Display");
  } else {
    mark(a,c.speaker,160,926,1.04);
    a.text(scope(c),160,1009,39,color,"center","Heavy",270);
  }
  a.rect(303,894,3,138,"#2a3952");
  for (const [i,line] of cue.lines.entries()) {
    const pair=cue.lines.length>1;
    const size=a.text(line,1091,pair?920+84*i:959,pair?65:72,white,"center","Heavy",1480,1.6,white);
    a.minCaption=Math.min(size,a.minCaption);
  }
}

export function headline(a: Art, text:string,x:number,y:number,size:number,width:number,color=white) {
  const edge = color===navy ? "#ffffff49" : "#050d1fb8";
  a.text(text,x,y+7,size,edge,"center","Display",width);
  return a.text(text,x,y,size,color,"center","Display",width);
}

export function speechMarks(a: Art, x:number,y:number, side:number,color:string,level:number) {
  a.group(() => {
    a.g.translate(x,y);
    a.g.scale(side,1);
    for (let j=-1;j<=1;j++) {
      const l = 27+22*level;
      a.line([0,j*29,l,j*(37+l*.26)],color,11);
    }
  });
}

export function roleCard(a: Art, police:boolean,x:number,y:number,w:number,frame:number) {
  const color=police?cyan:red;
  a.at(x,y,pop(frame/10),() => {
    a.rect(-w/2,-44,w,88,deep,21,color,4);
    a.text(police?"時空警察":"ボマー団",0,-3,49,color,"center","Display",w-40);
  });
}

export const themeText = (theme:Theme) => theme==="warm" || theme==="sun"?navy:white;
export const themeSub = (theme:Theme) => theme==="warm" || theme==="sun"?navy:ice;
