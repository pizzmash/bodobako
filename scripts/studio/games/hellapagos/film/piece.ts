import type { Paint } from "./paint.js";
import { palette, type Mood, type Piece } from "./script.js";

const line = "#0c1829", milk = "#fff9e9";
type Expression = Mood | "out";
export type Prop = "pistol" | "rod";
interface Pose {
  mood?: Expression;
  time?: number;
  level?: number;
  face?: number;
  tilt?: number;
  signal?: boolean;
  shadow?: boolean;
  prop?: Prop;
}

// 手前の腕で持つ小道具。顔と一緒に呼吸させ、指す方向は二つの場面でそろえる。
function hold(d: Paint, prop: Prop, time: number) {
  const { g } = d;
  if (prop === "pistol") {
    g.translate(-4,3);
    g.rotate(.042 + .01*Math.sin(time*4));
    d.rect(-6,-25,12,29,"#ba6442",4,line,4);
    d.rect(-14,-22,19,18,"#271e2d",7,line,4);
    d.rect(-54,-26,46,10,"#afbccc",2,line,4);
    d.rect(-51,-31,7,5,"#ffce54",1,line,3);
    d.rect(-58,-29,6,16,"#eca851",2,line,3);
    d.rect(-27,-30,36,18,"#e6ab46",4,line,4);
    d.rect(-27,-27,27,5,"#fff1bf",2);
    d.rect(-29,-16,36,4,"#915039",2,line,2);
    d.circle(-7,-20,4,line);
    d.rect(1,-37,5,10,"#c9bcc1",2,line,3);
  } else {
    const drift = 1.3*Math.sin(time*4);
    g.translate(0,5);
    g.rotate(.02*drift);
    for (const [width,color] of [[6,line],[2.6,"#ffb945"]] as const) {
      g.beginPath();g.moveTo(5,11);
      g.quadraticCurveTo(-27,-63,-74,-52+drift);
      g.lineWidth=width;g.strokeStyle=color;g.stroke();
    }
    g.beginPath();g.moveTo(-74,-52+drift);
    g.quadraticCurveTo(-79,-28,-74+drift*3,5);
    g.lineWidth=.9;g.strokeStyle=milk;g.stroke();
    d.circle(-74+drift*3,5,5,milk,line,1.6);
    d.circle(-74+drift*3,3,3,"#f94e3e");
    d.circle(-14,-12,6,"#abccec",line,2.7);
    d.circle(-14,-12,2,line);
  }
}

// 色だけに頼らず、各駒の胸の印でも席を区別する。
export function suit(d: Paint, id: Piece, x: number, y: number, size: number, color: string) {
  d.group(() => {
    d.g.translate(x, y);
    d.g.scale(size / 2, size / 2);
    switch (id) {
      case "RED":
        d.shape([0,-1.1, .88,0, 0,1.1, -.88,0], color);
        break;
      case "YELLOW":
        d.shape([0,-1.08, 1,.76, -1,.76], color);
        break;
      case "BLUE":
        d.circle(0, 0, .83, color);
        break;
      case "GREEN":
        d.rect(-.85, -.85, 1.7, 1.7, color, .2);
        break;
      case "PURPLE":
        d.shape([0,-1.13, .34,-.37, 1.1,-.28, .50,.24, .68,1, 0,.60, -.68,1, -.50,.24, -1.1,-.28, -.34,-.37], color);
    }
  });
}

// 丸い頭の輪郭を保ち、目、口、腕を別々に動かす。台詞の振幅は口にだけ反映。
export function piece(d: Paint, id: Piece, x: number, bottom: number, size: number, pose: Pose = {}) {
  const { mood = "calm", time = 0, level = 0, face = 0, tilt = 0, shadow = true } = pose;
  const eliminated = mood === "out";
  const { color, dark } = eliminated ? { color: "#8491a1", dark: "#536070" } : palette[id];
  const t = time + id.length * 2.47 + id.charCodeAt(0) * 5.3;
  const g = d.g;
  const blink = !eliminated && time !== 0 && Math.sin(t * 1.79) > .996;
  const breath = time && !eliminated ? Math.sin(t * 3.8) : 0;
  const shout = mood === "surprised";
  const sad = mood === "sad" || mood === "worried";
  function paint(fill: string, width = 4) {
    g.fillStyle = fill;
    g.fill();
    if (width) { g.strokeStyle = line; g.lineWidth = width; g.stroke(); }
  }
  function oval(cx: number, cy: number, rx: number, ry: number, fill: string, width = 0, turn = 0) {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, turn, 0, 2 * Math.PI);
    paint(fill, width);
  }
  function ink(x: number, y: number, x2: number, y2: number, bend: number, width = 3.1, fill = line) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x+x2)/2, (y+y2)/2 + bend, x2, y2);
    g.lineWidth = width;
    g.strokeStyle = fill;
    g.stroke();
  }
  d.group(() => {
    g.translate(x, bottom);
    g.scale(size / 105, size / 99);
    g.lineCap = "round";
    g.lineJoin = "round";
    if (shadow) oval(0, -3, 44, 6, "#08152648");
    g.rotate(tilt);
    g.scale(1 - .008 * breath, 1 + .016 * breath);
    g.translate(0, -2);
    if (eliminated) { g.translate(0, -1); g.scale(1.04, .83); }

    // 両足。全員が同じ鋳型で、顔の向きだけを変えられる。
    for (const dir of [-1, 1]) {
      oval(dir * 22, -9, 14, 8.2, dark, 4, -.08 * dir);
    }
    g.beginPath();
    g.moveTo(-42,-34);
    g.bezierCurveTo(-42,-64,-28,-84, 0,-84);
    g.bezierCurveTo(28,-84,42,-64,42,-34);
    g.bezierCurveTo(42,-13,30,-8,0,-8);
    g.bezierCurveTo(-30,-8,-42,-13,-42,-34);
    g.closePath();
    paint(dark, 0);
    d.group(() => {
      g.clip();
      oval(-4,-53,45,39,color);
      oval(-3,-62,38,23,"#ffffff0e");
      ink(-26,-66,-10,-76,-3.5,5,"#fff9eda0");
      oval(-31,-59,2.6,2.6,"#fff9eda0");
    });
    g.beginPath();
    g.moveTo(-42,-34);
    g.bezierCurveTo(-42,-64,-28,-84, 0,-84);
    g.bezierCurveTo(28,-84,42,-64,42,-34);
    g.bezierCurveTo(42,-13,30,-8,0,-8);
    g.bezierCurveTo(-30,-8,-42,-13,-42,-34);
    g.closePath();
    g.strokeStyle = line;
    g.lineWidth = 4.3;
    g.stroke();
    suit(d, id, 5 * face, -23, 11.5, "#131c35be");

    for (const dir of [-1,1]) {
      const up = !eliminated && (shout || (pose.signal && dir * face >= 0));
      const cy = up ? -50 - breath * 1.6 : -28 - breath * 1.5 + dir * 1.4;
      const cx = dir * (up ? 44 : 38);
      if (dir < 0 && pose.prop) {
        const prop = pose.prop;
        d.group(()=>{g.translate(cx,cy);hold(d,prop,time);});
      }
      oval(cx, cy, 7.9, 10.6, dark, 3.7, up ? -.45 * dir : .34 * dir);
      oval(cx - 1, cy - 1.5, 6.1, 7.5, color, 0, up ? -.45 * dir : .34 * dir);
    }

    d.group(() => {
      g.translate(face * 8, -52);
      for (const dir of [-1,1]) {
        const eye = dir * 15;
        if (eliminated) {
          ink(eye-5,-5,eye+5,5,0,4);
          ink(eye-5,5,eye+5,-5,0,4);
          continue;
        }
        if (mood === "happy" || blink) {
          ink(eye-5,1.3,eye+5,1.3,blink ? 0 : -10,4.3);
        } else if (mood === "confident") {
          ink(eye-5*dir,-1,eye+5*dir,-3,1.3,3.4);
          oval(eye,.8,4,3.5,line);
        } else {
          if (shout) oval(eye,-1,9.5,11.5,milk,2.6);
          oval(eye + face*1.6,0,shout ? 3.9 : 5.3,shout ? 6 : 8.3,line);
          oval(eye + face*1.6 - 1.6,-3,1.55,2,milk);
        }
        if (mood === "angry") ink(eye-7*dir,-5,eye+8*dir,-12,0,4.8);
        if (sad) ink(eye-6*dir,-14,eye+6*dir,-10,2.5,3.2);
        if (mood === "happy") oval(eye*1.36,8,5.7,2.8,"#ff624fa8");
      }
      const open = Math.min(1, level * 1.6);
      if (eliminated) ink(-4,12,4,12,0,2.8);
      else if (shout || open > .18 || mood === "happy") {
        const w = shout ? 4.3 : mood === "happy" ? 8 : 5.5 + 2 * open;
        const h = (shout ? 4.9 : mood === "happy" ? 5 : 1.8) + open * 3.3;
        oval(0,11,w,h,line);
        if (h > 4.2) oval(0,11+h*.39,w*.64,h*.36,"#ff887b");
      } else if (mood === "confident") {
        ink(-6,10,7,7,6,3.3);
      } else {
        ink(-5,11,5,11,sad || mood === "angry" ? -4 : 2.4,3);
      }
    });
    if (sad) {
      const side = face < 0 ? 1 : -1;
      g.translate(side * 34,-57 + 2 * breath);
      g.beginPath();
      g.moveTo(0,-10);
      g.bezierCurveTo(18,11,-18,11,0,-10);
      paint("#bdefff",2.3);
    }
  });
}
