import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import { piecePalette, type Piece } from "../../../core/film/cast.js";
import { piece, suit, type Pose } from "../../../core/film/piece.js";
import { Paint, H, W, clamp, gold } from "../../../core/film/paint.js";
import { loadFonts } from "../../../core/film/fonts.js";

export const deep = "#071929", edge = "#142031", bright = "#fff8e4", copper = "#ffaf61", jade = "#71f1c1", coral = "#ff6663";
export const palette = piecePalette;
const tau = 2 * Math.PI;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const name = (id: string) => id === "none" ? "無投票" : palette[id as Piece].ja;
export const col = (id: string) => id === "none" ? "#b6c5cd" : palette[id as Piece].color;
export const center = (i: number, n: number, gap: number, mid = 960) => mid + (i - (n - 1) / 2) * gap;
export const ink = "#102235";
const steel = "#a2c4cb";

export function stroke(d: Paint, pts: number[], color: string, w: number) {
  const { g } = d;
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j+1]);
  g.strokeStyle = color; g.lineWidth = w; g.stroke();
}

export function cog(d: Paint, x: number, y: number, r: number, angle: number, color: string, count = 10) {
  d.group(() => {
    const g = d.g;
    g.translate(x, y); g.rotate(angle);
    const ring = r * .82;
    for (let k = 0; k < count; k++) {
      g.rotate(tau / count);
      d.rect(-r * .13, -r, r * .26, .34 * r, color, .034 * r);
    }
    d.circle(0, 0, ring * .8, "transparent", color, ring * .45);
    d.circle(0, 0, ring * .28, "transparent", color, ring * .2);
    for (let k = 0; k < 5; k++) {
      g.rotate(tau / 5);
      d.rect(-r * .059, -.6 * r, r * .118, .36 * r, color);
    }
  });
}

export function paw(d: Paint, x: number, y: number, r: number, color: string) {
  d.group(() => {
    const g = d.g;
    g.translate(x, y); g.scale(r / 50, r / 50);
    for (const sign of [-1, 1]) {
      g.beginPath(); g.ellipse(35 * sign, -5, 9, 12, sign * .46, 0, tau); g.fillStyle = color; g.fill();
      g.beginPath(); g.ellipse(13 * sign, -25, 10, 14, sign * .18, 0, tau); g.fill();
    }
    g.beginPath(); g.moveTo(-28, 24);
    g.bezierCurveTo(-27, 14,-14,-4,0,-4); g.bezierCurveTo(14,-4,27,14,28,24);
    g.bezierCurveTo(28,48,10,34,0,34); g.bezierCurveTo(-10,34,-28,48,-28,24); g.fill();
  });
}

function wrench(d: Paint, t: number) {
  const g = d.g;
  g.rotate(-.38 + Math.sin(4 * t) * .04);
  g.beginPath(); g.moveTo(-4, 8); g.lineTo(-4,-20);
  g.bezierCurveTo(-12,-25,-12,-34,-5,-38);
  g.lineTo(-5,-29); g.lineTo(0,-26); g.lineTo(5,-29); g.lineTo(5,-38);
  g.bezierCurveTo(12,-34,12,-25,4,-20); g.lineTo(4,8); g.arc(0,8,4,0,Math.PI); g.closePath();
  g.lineJoin = "round"; g.fillStyle = steel; g.fill(); g.strokeStyle = deep; g.lineWidth = 2.5; g.stroke();
  stroke(d, [-1,-17,-1,-2], "#e5ffff", 1.9);
  d.circle(0,8,1.4,ink);
}

// 顔と一緒に傾くニャー面。胸の印と配役は同じまま、まばたきと口の動きは共通の駒に任せる。
export function mascot(d: Paint, id: Piece, x: number, bottom: number, size: number, pose: Pose = {}, tool = false) {
  const { color, dark } = palette[id];
  const { g } = d, face = pose.face ?? 0, t = pose.time ?? 0;
  const detail = () => {
    g.translate(5.8 * face, 0);
    // 乳白の縁に、駒の色と同じ漆の猫面。ストラップと飾り鋲も描く。
    g.beginPath();
    g.moveTo(-39, -54);
    g.lineTo(-39, -91); g.quadraticCurveTo(-39,-98,-33,-94); g.lineTo(-12,-80);
    g.quadraticCurveTo(0,-83,12,-80);
    g.lineTo(33,-94); g.quadraticCurveTo(39,-98,39,-91);
    g.lineTo(39,-54); g.quadraticCurveTo(41,-35,24,-34);
    g.quadraticCurveTo(0,-29,-24,-34); g.quadraticCurveTo(-41,-35,-39,-54); g.closePath();
    g.fillStyle = bright; g.fill(); g.strokeStyle = edge; g.lineWidth = 3.5; g.stroke();
    g.beginPath(); g.moveTo(-35,-51); g.lineTo(-35,-88); g.lineTo(-13,-76);
    g.quadraticCurveTo(0,-79,13,-76); g.lineTo(35,-88); g.lineTo(35,-51);
    g.quadraticCurveTo(35,-40,23,-39); g.quadraticCurveTo(12,-38,5,-46);
    g.quadraticCurveTo(0,-51,-5,-46); g.quadraticCurveTo(-12,-38,-23,-39);
    g.quadraticCurveTo(-35,-40,-35,-51); g.fillStyle = color; g.fill();
    for (const side of [-1,1]) {
      d.shape([32*side,-82, 32*side,-69, 21*side,-74], dark);
      d.shape([32*side,-80,32*side,-72,25*side,-75],"#ffac9b");
      stroke(d,[28*side,-46,42*side,-48],edge,2.1);
      stroke(d,[28*side,-41,40*side,-37],edge,2.1);
    }
    suit(d, id, 0, -70, 8, dark);
    d.shape([-3+face*2,-47,3+face*2,-47,face*2,-44],edge);
  };
  piece(d, id, x, bottom, size, { ...pose, detail, accessory: tool ? () => wrench(d, t) : undefined });
}

export function tag(d: Paint, id: Piece, x: number, y: number, size = 55, arrow = false) {
  const w = size * (arrow ? 3.7 : 2.25);
  d.rect(x-w/2,y-size*.5,w,size, col(id), size*.22, deep, 4);
  suit(d,id,x-w*(arrow ? .365 : .29),y,size*.47,deep);
  d.text(name(id)+(arrow ? " 当番" : ""),x+size*(arrow ? .41 : .31),y-1,size*.68,deep,"center","Heavy", w-size*.9);
}

// 数札は実盤と同じ青、緑、銅の３帯。カード裏は提出者にかかわらず共通。
export function card(d: Paint, n: number | null, x: number, y: number, width: number, rot = 0, flip = 1,
  highlight?: string) {
  const g = d.g;
  d.group(() => {
    g.translate(x,y); g.rotate(rot);
    g.scale(Math.max(.018, Math.abs(flip)) * width / 150, width / 150);
    if (highlight) d.rect(-85,-113,170,229,highlight,21,deep,3);
    d.rect(-73,-95,150,212,"#05142062",14);
    d.rect(-75,-103,150,211,"#914f36",14,deep,5);
    d.rect(-75,-106,150,207,"#fff1c6",14,deep,4);
    const back = n === null || flip < 0;
    const [a,b] = back ? ["#32657b","#13344f"] : n! <= 10 ? ["#b3eeff","#62bbe9"] :
      n! <= 20 ? ["#bdf7cf","#60dcb3"] : ["#ffda97","#ffa558"];
    d.group(()=>{
      d.rect(-67,-98,134,190,a,9); g.clip();
      d.shade(-67,-98,134,190,[a,b]);
      d.shape([-69,21,25,-98,49,-98,-69,58],"#ffffff32");
      d.shape([-69,70,58,-98,65,-98,-66,87],"#ffffff28");
    });
    if (back) {
      g.setLineDash([3,9]);
      d.rect(-57,-87,114,167,"transparent",8,"#ffc768",2.7);
      g.setLineDash([]); paw(d,0,-1,48,gold);
    } else {
      if (n! <= 10) {
        const v = Array.from({ length: 6 }, (_,i) => [Math.sin(tau*i/6)*20,-62+Math.cos(tau*i/6)*20]).flat();
        stroke(d, [...v, v[0], v[1]], ink, 5); d.circle(0,-62,8,"transparent",ink,4);
      } else if (n! <= 20) cog(d,0,-62,24,0,ink,9);
      else {
        stroke(d,[-23,-71,23,-71],ink,4.8); stroke(d,[-23,-53,23,-53],ink,4.8);
        d.circle(-9,-71,6,a,ink,4); d.circle(9,-53,6,a,ink,4);
      }
      d.text(n!,0,19,113,ink,"center","Digits",120);
      stroke(d,[-24,73,24,73],"#142b4560",3.5);
    }
  });
}

export function screw(d: Paint, x: number, y: number, r: number, angle: number) {
  d.group(() => {
    d.g.translate(x,y); d.g.rotate(angle);
    d.circle(0,0,r,"#a6734c",deep,r*.31);
    d.circle(-.1*r,-.2*r,.9*r,"#edbc70");
    stroke(d,[-r*.52,0,r*.52,0],"#614439",r*.32);
  });
}

export function plate(d: Paint, x: number, y: number, w: number, h: number, color: string, line: string, radius=22) {
  d.rect(x,y+7,w,h,"#04121c8a",radius);
  d.rect(x,y,w,h,color,radius,line,4);
  d.rect(x+7,y+7,w-14,h-14,"transparent",radius-5,"#ffffff21",2);
}

// 盤面の端に歯車と配線を残し、文字と札の下は暗いフェルト地に揃える。
function felt(red: boolean) {
  const d = new Paint(), g = d.g;
  const bg = g.createRadialGradient(900,342,56,900,372,1090);
  bg.addColorStop(0,red ? "#523340" : "#22595a");
  bg.addColorStop(.55,red ? "#312737" : "#124145");
  bg.addColorStop(1,red ? "#131928" : "#081f2d");
  g.fillStyle = bg; g.fillRect(0,0,W,H);
  let seed = 78031;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2**32);
  const tile = createCanvas(320,270), t = tile.getContext("2d");
  for (let i=0;i<14000;i++) {
    t.fillStyle = i%2 ? "#ceebde10" : "#08142521";
    t.fillRect(random()*320,random()*270,random()*2.1,random()*2.4);
  }
  for (let y=0;y<H;y+=270) for (let x=0;x<W;x+=320) g.drawImage(tile,x,y);
  for (const side of [-1,1]) d.group(() => {
    if (side===1) {g.translate(W,0);g.scale(-1,1);}
    g.lineJoin = "round"; g.lineCap="round";
    const shape=[0,0,351,0,273,79,153,79,40,184,40,640,160,770,280,770,345,850,0,850];
    d.shape(shape,"#071620b0");
    stroke(d,shape,"#d6b07455",4);
    stroke(d,[406,0,301,110,177,110,72,215,72,598,205,736,304,736,406,840],"#d7f1ec20",3);
    for (const [x,y] of [[185,110],[72,372],[215,736]]) d.circle(x,y,6,"#92b9bc");
    for (const y of [187,660]) screw(d,23,y,11,random()*Math.PI);
    d.rect(0,276,18,282,"#0a141f",8,"#36535d",3);
    for (let i=0;i<12;i++) d.shape([1,286+22*i,15,279+22*i,15,290+22*i,1,297+22*i],i%2 ? "#ffb74f88" : "#674739");
    for (let i=0;i<12;i++) stroke(d,[240+i*122,836,272+i*122,836],"#ffffff1c",3);
  });
  return d.canvas;
}

export async function artwork(folder: string) {
  await loadFonts();
  const icons: Record<string, Image> = {};
  for (const id of ["nyamens","assassin","okami","shirokuma","tuning"]) icons[id]=await loadImage(folder+"/art/"+id+".svg");
  return { icons, green: felt(false), red: felt(true) };
}
export type Art = Awaited<ReturnType<typeof artwork>>;

export function backdrop(d: Paint, art: Art, sec: number, alarm: boolean, repaired: number) {
  const g=d.g;
  g.drawImage(alarm ? art.red : art.green,0,0);
  g.lineCap="round";g.lineJoin="round";
  for (const side of [-1,1]) d.group(()=>{
    g.translate(side===1 ? W : 0,side===1 ? 772 : 65);
    g.scale(side===1 ? -1 : 1,side===1 ? -1 : 1);
    g.globalAlpha=.23;
    cog(d,52,10,158,sec*.12,"#8ba9af",14);
    cog(d,240,-71,88,-sec*.21,"#fbc67b",8);
  });
  d.rect(0,849,W,231,deep);
  d.rect(0,844,W,5,alarm ? "#f67d63" : "#e4ae5b");
  if (repaired>=0) {
    const gap=36;
    for (let i=0;i<30;i++) {
      const x=center(i,30,gap);
      d.rect(x-15,817,30,10,i<repaired ? (alarm ? "#f99070" : jade) : "#031a24",4,"#ffffff15",2);
    }
  }
}

export function graphic(d: Paint, art: Art, key: string, x: number, y: number, w: number) {
  const img=art.icons[key];
  if (!img) throw Error("図版を確認してください " + key);
  const h=w*img.height/img.width;
  d.g.drawImage(img,x-w/2,y-h/2,w,h);
}

export function arrow(d:Paint,x:number,y:number,x2:number,y2:number,color:string,size=13){
  d.group(()=>{
    const a=Math.atan2(y2-y,x2-x), len=Math.hypot(y2-y,x2-x);
    if(len<size*2.5)return;
    d.g.translate(x,y);d.g.rotate(a);
    stroke(d,[0,0,len-size*1.6,0],deep,size*1.62);
    d.shape([len+4,0,len-size*2.93,-size*1.92,len-size*2.93,size*1.92],deep);
    stroke(d,[0,0,len-size*1.65,0],color,size);
    d.shape([len,0,len-size*2.68,-size*1.53,len-size*2.68,size*1.53],color);
  });
}
