import { living } from "../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosAction, HellapagosBoard } from "../../../../packages/shared/src/games/hellapagos/types.js";
import { phaseLabel, weather } from "../../decisions.js";
import type { Director } from "../director.js";
import { W, H, ease, type Paint } from "../paint.js";
import { fps, isPiece, palette, captionLines, captionWindow, type Mood } from "../script.js";
import { piece, suit } from "../piece.js";

export const navy = "#09182b", paper = "#fff5d8", white = "#fffdf5", sun = "#ffda38",
  citrus = "#ffaf32", red = "#ff5858", aqua = "#75f4d8", pale = "#c9deec", panel = "#0c2236", edge = "#0b1525";
export const supply = [
  { key: "water", icon: "bottle", name: "水", color: "#65d8ff" },
  { key: "food", icon: "sandwich", name: "食料", color: "#ffb85e" },
  { key: "wood", icon: "wood", name: "木材", color: "#f4c17b" },
  { key: "rafts", icon: "rafts", name: "いかだ", color: aqua },
] as const;
export const top = 116, floor = 842;
export const middle = (top + floor) / 2;

export function player(id: string) {
  if (!isPiece(id)) throw Error("色駒の席を指定してください " + id);
  return id;
}

export function pawn(d: Director, id: string, x: number, y: number, size: number, face = 0,
  options: { out?: boolean; mood?: Mood; tilt?: number; signal?: boolean; mute?: boolean } = {}) {
  const on = !options.mute && (id === d.c.speaker || id === d.c.second?.speaker);
  piece(d, player(id), x, y, size, {
    time: d.clock, level: on ? d.level : 0, face, tilt: options.tilt, signal: options.signal,
    mood: options.out ? "out" : options.mood ?? (on && d.c.mood ? d.c.mood : d.expressions[d.c.event][id]),
  });
}

export function label(d: Paint, id: string, x: number, y: number, w: number, h: number, text = "", out = false) {
  const role = player(id), color = out ? "#9aaabd" : palette[role].color;
  d.rect(x, y - h/2 + 3, w, h, edge, h * .25, edge, 6);
  d.rect(x, y - h/2, w, h, color, h * .25, edge, 4);
  suit(d, role, x + h * .49, y, h * .41, edge);
  d.text(palette[role].ja + text, x + (w + .55*h) / 2, y - 1, h * .66, edge, "center", "Display", w - h);
}

export function tab(d: Paint, x: number, y: number, w: number, h: number, text: string, color = sun, font = .66) {
  d.rect(x, y-h/2, w, h, color, Math.min(16,h*.2));
  return d.text(text, x + w/2, y, h * font, edge, "center", "Heavy", w - 18);
}

export function plate(d: Paint, x: number, y: number, w: number, h: number, color = paper, radius = 18) {
  d.rect(x, y+5, w, h, "#030d1a90", radius);
  d.rect(x, y, w, h, color, radius, edge, 4);
}

export function lanyard(d: Paint, x: number, y: number, color: string, size = 1) {
  d.group(() => {
    d.g.translate(x, y);
    d.g.scale(size, size);
    d.rect(-10,-17,20,26,"#00000000",10,color,5);
    d.rect(-17,-3,34,25,color,4);
    d.circle(0,7,4,navy);
    d.rect(-2,8,4,8,navy);
  });
}

export function actionPicture(d: Paint, action: HellapagosAction, x: number, y: number, w: number, h: number) {
  const index = { fish: 0, water: 1, chop: 2, search: 3 }[action];
  d.image("actions", x, y, w, h, index % 2, Math.floor(index / 2), 2, 2, action === "chop" ? .43 : .5);
}

// 比較時は判定前を表示し、結果が出てから在庫の数字を更新する。
export function header(d: Director, b: HellapagosBoard, title = phaseLabel(b), prev?: HellapagosBoard) {
  const { name, rain, sky } = weather(b);
  const danger = sky === "storm" || !!b.need || b.interrupt;
  const accent = danger ? "#ff7464" : sun;
  d.rect(0,0,W,top,navy);
  d.rect(0,top-5,W,5,"#395169");
  d.shape([0,0,245,0,209,top,0,top],accent);
  d.text(b.day,75,54,89,navy,"center","Digits",90);
  d.text("日目",157,61,39,navy);
  d.text(title,273,55,49,white,"left","Display",255);
  d.text(name + (rain === undefined ? "" : "　雨量 " + rain),583,32,34,sky === "storm" ? red : aqua,"left","Heavy",254);
  d.text("生存 " + living(b).length + " 人",583,77,33,white,"left","Heavy",250);
  for (const [i, item] of supply.entries()) {
    const x = 861 + 257*i;
    const value = b[item.key];
    const changed = prev && value !== prev[item.key];
    const color = !value && item.key !== "wood" && item.key !== "rafts" ? red : item.color;
    d.rect(x,18,2,77,"#42576d");
    if (changed) d.rect(x+8,9,241,94,color + "29",13);
    d.item(item.icon, x+56,55,68);
    d.text(item.name,x+102,54,33,white,"left","Heavy",item.key === "rafts" ? 87 : 73);
    d.text(value,x+239,55,64,changed ? sun : color,"right","Digits",item.key === "rafts" ? 47 : 58);
  }
}

// 視線を置く場所を揃える。常設する情報は日付に限り、数字は変化に意味がある時だけ出す。
export function sceneBase(d:Director,beside=""){
  d.shade(0,0,W,floor,["#031730ad","#0616268e","#051528dc"]);
  const danger=d.sky==="storm";
  d.ribbon(-67,43,433,106,danger?"#ff856d":sun);
  d.text(d.b.day+"日目",160,94,64,edge,"center","Display",287);
  if(beside)d.text(beside,399,94,54,white,"left","Display",1267,10,edge);
}

export function lineBand(d: Director) {
  const { c, e } = d;
  d.rect(0,floor,W,H-floor,"#071326");
  const range = captionWindow(c);
  const frame = Math.round(d.t*fps);
  if (!range || frame < range.begin || frame >= range.end) return;
  const voice = isPiece(c.speaker) ? c.speaker : undefined;
  const secret = c.source === "privateComment";
  const color = voice ? palette[voice].color : sun;
  const scope = secret ? "心の声" : c.source === "review" ? "振り返り" : e.stage === "salon" && voice ? "感想戦" :
    voice ? "全員へ" : "解説";
  if (secret) d.rect(0,floor,W,H-floor,"#1c1032");
  d.rect(0,floor,W,6,color);
  if (voice) {
    if(c.second) {
      for(const [i,id] of [voice,c.second.speaker].entries()){
        d.rect(46+i*114,877,104,81,palette[id].color,18);
        d.text(palette[id].ja,98+i*114,917,54,edge,"center","Display");
      }
    } else label(d,voice,60,919,190,77);
    const arrow=c.to?.length===1?c.to[0]:undefined;
    const caption=c.to?(arrow?palette[arrow].ja+"へ":c.to.length?c.to.map(id=>palette[id].ja).join("・")+"へ":"全員へ"):scope;
    d.text(caption,155,1003,arrow?51:c.to && c.to.length>=3?36:42,arrow?palette[arrow].color:secret?"#ffce76":white,
      "center","Heavy",215);
  } else {
    d.rect(63,905,183,96,"#ffffff0c",17,color,4);
    d.text(scope,154,951,47,sun,"center","Display",157);
  }
  const lines = captionLines(c);
  const x = 1062;
  lines.forEach((value, i) => {
    const size = d.text(value,x, (lines.length === 1 ? 952 : 908 + i*88),
      lines.length === 1 ? 75 : 69,secret ? "#fff0ce" : white,"center","Heavy",1564);
    d.minCaption = Math.min(d.minCaption,size);
  });
}

export function wipe(d: Director) {
  if (!d.c.transition || d.t >= .34) return;
  // 最初のフレームを覆ってから開く。次のカットが一瞬見えて消える点滅を避ける。
  const x = -140 + 2540 * ease(d.t / .34);
  d.shape([x,0,W+580,0,W+580,H,x-389,H],sun);
  d.shape([x+62,0,W+580,0,W+580,H,x-327,H],navy);
}
