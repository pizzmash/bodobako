import type { Paint } from "./paint.js";
import type { Piece } from "./script.js";
import { piece as drawPiece, type Pose } from "../../../core/film/piece.js";
export { suit } from "../../../core/film/piece.js";

const line = "#0c1829", milk = "#fff9e9";
export type Prop = "pistol" | "rod";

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

export function piece(d: Paint, id: Piece, x: number, bottom: number, size: number, pose: Pose & { prop?: Prop } = {}) {
  const { prop } = pose;
  drawPiece(d, id, x, bottom, size, { ...pose, accessory: prop ? () => hold(d, prop, pose.time ?? 0) : undefined });
}
