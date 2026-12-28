import { type Paint, clamp } from "../../../core/film/paint.js";
import { deep } from "./art.js";
import { rollFrame } from "./script.js";

const dots = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
type Point = [number,number,number];
function rotate([x,y,z]: Point, ax: number, ay: number, az: number): Point {
  const a=x*Math.cos(ay)+z*Math.sin(ay), b=-x*Math.sin(ay)+z*Math.cos(ay);
  const c=y*Math.cos(ax)-b*Math.sin(ax);
  return [a*Math.cos(az)-c*Math.sin(az),a*Math.sin(az)+c*Math.cos(az),y*Math.sin(ax)+b*Math.cos(ax)];
}

// ３軸回転した立方体のカメラ側だけを描く。着地ごとに跳ねる高さと次の滞空時間を減らす。
export function die(d: Paint, value: number, frame: number, x: number, y: number, size: number) {
  const g=d.g, f=Math.min(frame,rollFrame), t=f/rollFrame;
  const times=[0,6,14,19,23,26,29], height=[115,90,38,16,7,2];
  let bounce=0;
  for(let i=0;i<height.length;i++){
    const p=clamp((f-times[i])/(times[i+1]-times[i]));
    bounce+=4*p*(1-p)*height[i];
  }
  const half=size/2, pos=x-280*(1-t)**2;
  d.group(()=>{
    g.translate(pos,y+half+24);
    g.beginPath();g.ellipse(0,0,half*1.12,half*.23,0,0,Math.PI*2);
    g.globalAlpha=.66-bounce/230;g.fillStyle=deep;g.fill();
  });
  d.group(()=>{
    g.translate(pos,y-bounce);
    const remaining=(1-t)**1.42;
    const rot=(p:Point)=>rotate(p,Math.PI*3*remaining+.16,Math.PI*3.8*remaining-.27,Math.PI*1.3*remaining-.06);
    const sides: Point[]=[[1,0,0],[0,1,0],[0,0,1]];
    const order=[1,2,3].filter(i=>i!==value&&7-i!==value);
    const values=[...order,value];
    for(let i=0;i<3;i++)for(const sign of [-1,1]) {
      const normal=rot(sides[i]), a=rot(sides[(i+1)%3]), b=rot(sides[(i+2)%3]);
      if(sign*normal[2] < .001) continue;
      d.group(()=>{
        g.transform(a[0]*half,a[1]*half,b[0]*half,b[1]*half,sign*normal[0]*half,sign*normal[1]*half);
        const n=sign===1?values[i]:7-values[i];
        d.rect(-1,-1,2,2,normal[2]*sign>.75?"#fff4cf":normal[1]*sign<0?"#f2cc8a":"#dfa767",.07,"#6b4728",.034);
        d.rect(-.955,-.95,1.91,1.91,"transparent",.12,"#ffffeb88",.028);
        for(const dot of dots[n]){
          const dx=(dot%3-1)*.57,dy=(Math.floor(dot/3)-1)*.57;
          d.circle(dx,dy+.035,n===1?.36:.184,"#c18a58");
          d.circle(dx,dy,n===1?.33:.17,n===1?"#ee4b41":"#1b2c39");
        }
      });
    }
  });
}
