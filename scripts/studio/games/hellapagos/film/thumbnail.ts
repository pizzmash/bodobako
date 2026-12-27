import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { Paint, W, H, cream, dark, gold, ink, loadAssets } from "./paint.js";
import { actors, palette, type Actor, type Mood } from "./script.js";
import { contestCover, proofs, type ColorCover } from "./contest/cover.js";
import { colorTable } from "./script.js";

interface Cover {
  type: "cast" | "pair" | "group";
  top: string;
  question: string;
  order: Actor[];
  eyes: Mood[];
}

const variants: Cover[] = [
  { type: "pair", top: "無人島にＡＩが５人", question: "誰を信じる？",
    order: ["VEGA", "SIRIUS", "RIGEL", "ALTAIR", "SPICA"], eyes: ["worried", "confident", "angry", "happy", "surprised"] },
  { type: "cast", top: "全員、同じＡＩ", question: "何人帰れる？",
    order: ["ALTAIR", "RIGEL", "VEGA", "SIRIUS", "SPICA"], eyes: ["happy", "angry", "worried", "confident", "surprised"] },
  { type: "group", top: "５人のＡＩを", question: "無人島へ。",
    order: ["RIGEL", "SPICA", "SIRIUS", "VEGA", "ALTAIR"], eyes: ["angry", "surprised", "calm", "worried", "happy"] },
];

function make(c: Cover) {
  if (c.order.length !== 5 || c.eyes.length !== 5 || !actors.every(id => c.order.includes(id)))
    throw Error("サムネイルの配役を確認してください");
  const d = new Paint(), g = d.g;
  d.canvas.width = W * 2; d.canvas.height = H * 2;
  g.scale(2, 2); g.imageSmoothingQuality = "high";
  d.image("shore", 0, 0, W, H);
  const person = (n: number, x: number, y: number, size: number) => d.group(() => {
    g.shadowColor = "#001e38d9"; g.shadowOffsetY = 27; g.shadowBlur = 28;
    d.avatar(c.order[n], x, y, size, c.eyes[n]);
  });
  const title = (label: string, x: number, y: number, size: number, max: number, color: string, deg: number) => d.group(() => {
    g.translate(x, y); g.rotate(deg * Math.PI / 180);
    d.text(label, 0, 16, size, ink, "center", "Display", max, 48, dark);
    d.text(label, 0, 0, size, color, "center", "Display", max, 33, "#06182a");
  });
  if (c.type === "pair") {
    d.group(() => {
      d.shape([1210, 0, W, 0, W, H, 812, H, 1023, 559, 969, 539], dark); g.clip();
      d.image("weather", 0, 0, W, H, 0, 2, 1, 3, .8);
    });
    d.shape([1197, 0, 1225, 0, 1001, 530, 1060, 544, 811, H, 786, H, 1006, 567, 944, 550], gold);
    d.shade(0, 0, W, 340, ["#061e30ef", "#061e3000"]);
    const x = [432, 1495];
    for (let i = 0; i < 2; i++) {
      d.compass(x[i], 505, 411, 8, palette[c.order[i]].color);
      person(i, x[i], 1005, 930);
    }
    d.shade(0, 700, W, 380, ["#021a2f00", "#021a2fdc", "#061b2e"]);
    for (const i of [2,4,3]) {
      const cx = 960 + (i - 3) * 206, y = i === 3 ? 500 : 610;
      d.portrait(c.order[i], cx, y, 268, palette[c.order[i]].color, c.eyes[i]);
    }
    title(c.top, W / 2, 103, 128, 1390, cream, 0);
    title(c.question, W / 2 - 15, 875, 274, 1710, "#ffdc4c", -2.5);
  } else if (c.type === "cast") {
    d.shade(0, 0, W, H, ["#051f30bf", "#004c5b55", "#031423"]);
    for (const [n, id] of c.order.entries()) {
      const x = n * 384;
      d.group(() => {
        d.shape([x + (n ? 68 : 0), 0, x + 455, 0, x + (n === 4 ? 384 : 313), H, x - 74, H], palette[id].dark + "6b");
        g.clip();
        d.compass(x + 190, 482, 287, 8);
        person(n, x + 191, 904, 745);
      });
      if (n) d.shape([x + 63, 0, x + 76, 0, x - 65, H, x - 78, H], cream);
    }
    d.shade(0, 0, W, 365, ["#001728ef", "#00172800"]);
    d.shade(0, 653, W, 430, ["#00172800", "#001728f2", "#001728"]);
    title(c.top, 960, 115, 158, 1700, cream, 0);
    title(c.question, 951, 865, 281, 1764, gold, -2);
  } else {
    d.shade(0, 0, W, H, ["#03243ddd", "#05547b00", "#02263b8a"], true);
    for (const [i, x] of [166, 1745, 550, 1364, 966].entries()) {
      const y = [817, 827, 740, 740, 688][i];
      person(i, x, y, i === 4 ? 720 : 681);
    }
    d.shade(0, 479, W, 601, ["#00172e00", "#001526cf", "#022632eb"]);
    title(c.top, 923, 661, 153, 1474, cream, -4);
    title(c.question, 961, 869, 253, 1678, gold, -4);
  }
  return d.canvas;
}

async function main() {
  const name = process.argv[2];
  if (!/^[\w-]+$/.test(name ?? "")) throw Error("収録名を指定してください");
  const root = ".studio/" + name;
  const config = root + "/cover.json";
  const path = root + "/record.json";
  const contest = existsSync(path) && colorTable(JSON.parse(readFileSync(path,"utf8")).draw.entrants);
  const options: (Cover|ColorCover)[] = existsSync(config) ? [JSON.parse(readFileSync(config, "utf8"))] : contest ? proofs : variants;
  const output = root + "/covers";
  mkdirSync(output, { recursive: true, mode: 0o700 });
  await loadAssets(contest);
  const proof = createCanvas(640, options.length * 360);
  for (const [i, cover] of options.entries()) {
    const image = contest ? contestCover(cover as ColorCover) : make(cover as Cover);
    const file = options.length === 1 ? root + "/thumbnail" : output + "/" + cover.type;
    if (options.length > 1) writeFileSync(file + ".json", JSON.stringify(cover, null, 2));
    const jpeg = image.toBuffer("image/jpeg", 93);
    writeFileSync(file + ".jpg", jpeg);
    console.log(file + ".jpg", image.width, image.height, jpeg.length);
    proof.getContext("2d").drawImage(image, 0, 360 * i, 640, 360);
  }
  writeFileSync(output + "/proof.jpg", proof.toBuffer("image/jpeg", 94));
}
void main();
