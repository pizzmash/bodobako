import { piecePalette, type Piece } from "../../../core/film/cast.js";
import { Paint, clamp, ease, pop } from "../../../core/film/paint.js";
import { piece, suit, type Pose } from "../../../core/film/piece.js";
import type { Wire } from "../../../../../packages/shared/src/games/time-bomb/types.js";

export const navy = "#0b1830", deep = "#080f22", white = "#fffae9", gold = "#ffcf46";
export const cyan = "#70dfff", red = "#ff685d", ice = "#c7def4", teal = "#50edd4";
export const palette = piecePalette;
export const name = (id: Piece) => palette[id].ja;
const pi = Math.PI;

export class Art extends Paint {
  at(x: number, y: number, scale: number, draw: () => void, rotation = 0) {
    if (scale <= .0001) return;
    this.group(() => {
      this.g.translate(x,y);
      this.g.rotate(rotation);
      this.g.scale(scale,scale);
      draw();
    });
  }
  alpha(a: number, draw: () => void) {
    if (a <= 0) return;
    this.group(() => { this.g.globalAlpha *= clamp(a); draw(); });
  }
  line(points: number[], color: string, width: number) {
    const g = this.g;
    g.beginPath();
    g.moveTo(points[0],points[1]);
    for (let j=2; j<points.length; j+=2) g.lineTo(points[j],points[j+1]);
    g.strokeStyle = color;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.lineWidth = width;
    g.stroke();
  }
  arc(x: number, y: number, r: number, a: number, b: number, color: string, width: number) {
    const g = this.g;
    g.beginPath();
    g.arc(x,y,r,a,b);
    g.strokeStyle=color;
    g.lineCap="round";
    g.lineWidth=width;
    g.stroke();
  }
  disc(x: number, y: number, r: number, colors: string[]) {
    const g = this.g;
    const gradient = g.createRadialGradient(x-.33*r,y-.5*r,.03*r,x,y,r);
    colors.forEach((c,i) => gradient.addColorStop(i/(colors.length-1),c));
    g.fillStyle = gradient;
    g.beginPath();
    g.arc(x,y,r,0,pi*2);
    g.fill();
  }
  // 盤面の赤い導線。両端の接点と、切った直後の戻りを別々に描く。
  cable(p: number[], w: number, copper = false) {
    const g = this.g;
    const layers: [number,number,string][] = copper ?
      [[0,1.2,deep],[0,1,"#b96924"],[-.1,.7,"#ffbc45"],[-.24,.18,"#ffe797"]] :
      [[0,1.23,deep],[0,1,"#9b2333"],[-.11,.73,"#ff483a"],[-.28,.18,"#ffae74"]];
    for (const [offset,width,fill] of layers) {
      const dy = w*offset;
      g.beginPath();
      g.moveTo(p[0],p[1]+dy);
      for (let i=2; i<p.length; i+=6) g.bezierCurveTo(p[i],p[i+1]+dy,p[i+2],p[i+3]+dy,p[i+4],p[i+5]+dy);
      g.lineWidth=w*width;
      g.lineCap="round";
      g.strokeStyle=fill;
      g.stroke();
    }
  }
  rays(x: number, y: number, r: number, color: string, turn: number, n=15) {
    this.at(x,y,r,() => {
      for (let j=0; j<n; j++) {
        const s = j%3===1 ? .74 : j%3===2 ? .86 : 1;
        this.shape([0,-s,.047,-.48,0,-.35,-.048,-.48],color);
        this.g.rotate(2*pi/n);
      }
    },turn);
  }
  // 暗い青の時計と赤い導火線。秒針は演出用で参加者に時間制限はない。
  bomb(x: number, y: number, r: number, time: number, lit=true) {
    this.at(x,y,r/100,() => {
      this.cable([0,-112, 10,-170, 77,-105, 104,-147],11);
      if (lit) this.at(105,-147,1,() => {
        this.rays(0,0,40+4*Math.sin(time*14),gold,.3*Math.sin(time*6),8);
        this.star(0,0,26,"#fff8cb");
        this.circle(0,0,7,white);
      });
      this.rect(-24,-119,48,35,"#b66b20",7,deep,6);
      this.rect(-21,-115,42,16,gold,4);
      this.rect(-16,-114,12,14,"#fff1a7",2);
      this.circle(0,0,103,deep);
      this.disc(0,0,97,["#5977a2","#263b60","#131e38","#06142b"]);
      this.arc(0,0,88,3.7,4.36,"#c5deff",5);
      this.arc(0,0,87,3.44,3.55,"#c5deff",5);
      this.arc(0,0,93,.3,1.0,"#334f75",2.5);
      this.circle(0,2,73,"#aa7224",deep,4);
      this.circle(0,-1,69,gold);
      this.circle(0,-1,63,white,navy,3.6);
      for (let j=0; j<12; j++) this.at(0,-1,1,() => {
        this.line([0,-54,0,j%3===0?-42:-48],navy,j%3===0?5.8:3.4);
      },j*pi/6);
      this.line([-31,-18,0,0,23,-31],navy,8);
      const a = (Math.floor(time*2)+ease((time*2)%1*5))*pi/30;
      this.line([0,0,48*Math.sin(a),-48*Math.cos(a)],"#f03c34",3);
      this.circle(0,0,7,"#ff4941",navy,2);
    },.13);
  }
  shield(x: number,y: number,r: number) {
    this.at(x,y,r/100,() => {
      for (const [s,fill] of [[1,deep],[.93,white],[.83,"#1467bd"],[.72,"#2aa9fb"]] as const) {
        this.at(0,0,s,() => {
          const g=this.g;
          g.beginPath(); g.moveTo(0,-102); g.quadraticCurveTo(53,-72,88,-69);
          g.bezierCurveTo(88,12,86,64,0,108);
          g.bezierCurveTo(-86,64,-88,12,-88,-69);
          g.quadraticCurveTo(-53,-72,0,-102);
          g.fillStyle=fill; g.fill();
        });
      }
      this.shape([0,-71,-53,-45,-47,7,0,62],"#65cdff");
      this.line([-36,0,-10,26,41,-26],"#0c519b",24);
      this.line([-36,-3,-10,22,41,-30],white,16);
    });
  }
  blank(x: number, y: number, r: number) {
    this.at(x,y,r/100,() => {
      this.circle(0,0,99,navy,white,6);
      this.shape([-67,-18,-46,-18,-10,-50,-10,50,-46,18,-67,18],ice);
      this.line([14,-21,56,21],white,12);this.line([14,21,56,-21],white,12);
    });
  }
  // 刃先を原点に置く。左右が同じ軸を中心に閉じる。
  pliers(x:number,y:number,size:number,open=1,angle=-.44) {
    this.at(x,y,size/200,() => {
      this.g.translate(0,66);
      for(const dir of [-1,1]) this.group(() => {
        this.g.scale(dir,1);
        this.g.rotate(-clamp(open)*.275);
        this.line([0,0,23,46,32,117],deep,31);
        this.line([0,0,23,46,32,117],"#98afc5",22);
        this.line([19,35,27,66,34,119],deep,39);
        this.line([19,35,27,66,34,119],"#077875",30);
        this.line([18,35,24,65,31,115],"#13cabe",22);
        this.line([13,36,20,67,25,102],"#86fff1",5);
        this.g.rotate(clamp(open)*.55);
        const g=this.g;
        g.beginPath(); g.moveTo(-12,14); g.lineTo(0,-64); g.quadraticCurveTo(44,-38,23,-5);
        g.lineTo(10,13);g.closePath();g.fillStyle="#839bb2";g.fill();g.lineWidth=6;g.strokeStyle=deep;g.stroke();
        this.shape([2,-58,12,-44,9,-17,1,-9],white);
        this.line([20,-33,20,-22],"#d7e5ed",3);
      });
      this.circle(0,0,24,"#b4c8d7",deep,6);
      this.circle(0,0,13,"#617992",deep,3);
      this.line([-6,4,6,-4],deep,4);
    },angle);
  }
  back(no: number | null, split = 0) {
    this.rect(-101,-149,202,307,"#c5a776",20,deep,8);
    this.rect(-99,-149,198,297,"#fff4d8",19,white,5);
    this.line([-77,-34,-77,-101,-62,-116,43,-116,75,-84,75,-53],"#ceb788",4);
    this.line([-77,55,-77,100,-54,123,46,123,78,91,78,65],"#ceb788",4);
    const t = ease(split), dy = 16*t;
    if (!split) this.cable([-43,-122,-43,-43,61,-75,61,0,61,71,-43,50,-43,120],22);
    else {
      this.cable([-43,-122,-43,-43,61,-75,61+7*t,-dy],22);
      this.cable([61-12*t,dy,61,71,-43,50,-43,120],22);
    }
    for (const dir of [-1,1]) this.group(() => {
      this.g.scale(1,dir);
      this.rect(-62,110,38,24,"#73899f",2,navy,5);
      this.rect(-68,125,50,22,"#aec8d4",2,navy,5);
      this.rect(-59,129,14,13,white,1);
    });
    this.circle(-14,0,46,navy,white,5);
    this.text(no ?? "?",-14,-1,74,white,"center","Digits");
  }
  card(x: number, y: number, width: number, kind: Wire | null, no: number | null, time=0, split=0, tilt=0) {
    this.at(x,y,width/202,() => {
      this.rect(-103,-140,206,308,"#050c1d72",21);
      if (!kind) return this.back(no,split);
      const [light,base,edge] = kind==="defuse" ? ["#a8ecff","#268adf","#0b53a2"] :
        kind==="boom" ? ["#ffe2a0","#ff654f","#b22039"] : ["#f2f5fc","#ccd7e3","#869caf"];
      this.rect(-102,-150,204,310,edge,20,deep,8);
      this.rect(-99,-149,198,297,base,18,light,5);
      this.group(() => {
        this.g.clip();
        this.shade(-99,-149,198,297,[base,kind==="silent"?"#c1cfdd":edge]);
        this.shape([-99,-150,85,-150,-99,42],"#ffffff1c");
      });
      if (kind==="defuse") this.shield(0,-28,68);
      else if (kind==="silent") this.blank(0,-28,62);
      else this.bomb(-7,-14,58,time,false);
      this.text(kind==="defuse"?"解除":kind==="boom"?"BOOM":"し〜ん…",0,87,kind==="silent"?38:51,
        kind==="silent"?navy:white,"center","Display",176);
      if (no) this.text(no,-76,-122,30,kind==="silent"?navy:white,"center","Digits");
    },tilt);
  }
  token(x: number,y: number,r: number,defused: boolean) {
    this.circle(x,y+2,r*1.16,deep);
    this.disc(x,y,r,defused?["#b4f6ff","#36bcff","#1477d0"]:["#ffaca1","#ff5745","#ae2530"]);
    this.arc(x,y,r*.88,pi*1.1,pi*1.78,"#fff5dbbf",Math.max(1,r*.06));
    this.arc(x,y,r*.82,.4,2.45,"#13082340",r*.12);
    if (defused) this.line([x-.44*r,y-.02*r,x-.11*r,y+.31*r,x+.47*r,y-.31*r],white,r*.2);
  }
  // 既存の色駒は同じ表情と胸のマークを維持。両陣営とも共通のヘッドセットを着用。
  actor(id: Piece, x: number, y: number, size: number, options: Pose = {}) {
    const facing=(options.face ?? 0)<0 ? -1 : 1;
    piece(this,id,x,y,size,{ ...options, detail: () => {
      this.arc(0,-44,40.8,pi*1.025,pi*1.975,deep,7.4);
      this.arc(0,-44,40.8,pi*1.08,pi*1.93,"#50668b",3.1);
      this.line([-17,-81,-8,-84,9,-84,16,-81],deep,8);
      this.line([-15,-82,-7,-84,7,-84,14,-82],"#758aa8",2.8);
      for(const k of [-1,1]) this.group(() => {
        this.g.scale(k,1);
        this.rect(33,-61,14,26,"#273b5e",5,deep,3.4);
        this.rect(38,-57,8,17,"#516686",3);
        this.rect(40,-55,3,8,gold,1);
      });
      this.group(() => {
        this.g.scale(facing,1);
        this.line([-40,-44,-33,-36,-17,-34],deep,2.1);
        this.rect(-21,-37,10,5,"#435676",2.3,deep,1.8);
      });
    } });
  }
  badge(id: Piece, x: number, y: number, scale = 1) {
    this.at(x,y,scale,() => {
      this.rect(-91,-37,182,79,deep,26);
      this.rect(-91,-39,182,74,palette[id].color,23,deep,6);
      suit(this,id,-41,-1,30,navy);
      this.text(name(id),20,-3,51,navy,"center","Display");
    });
  }
  impact(x: number, y: number, elapsed: number, good: boolean) {
    const t=clamp(elapsed/25);
    if(t<=0||t>=1)return;
    this.alpha(1-clamp(t*1.8-.8),() => {
      for (let i=0;i<24;i++){
        const angle=2*pi*i/24+.21;
        const r=120+(180+(i*73)%179)*ease(t);
        const u=x+r*Math.cos(angle),v=y+r*.8*Math.sin(angle)+67*t*t;
        const color=[gold,white,good?cyan:red][i%3];
        this.at(u,v,pop(t*5),() => {
          if(i%4===0)this.star(0,0,24,color);
          else this.rect(-6,-13,12,26,color,3);
        },angle+5*t);
      }
    });
  }
}
