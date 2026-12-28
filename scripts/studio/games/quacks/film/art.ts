import { createCanvas, Path2D } from "@napi-rs/canvas";
import { q } from "../game.js";

export const ink = "#143544",
  sub = "#44626a",
  jade = "#006960",
  fire = "#b93324",
  paper = "#fff8e9";
export const seatColor = ["#AF3823", "#135299", "#975100", "#00654A"];
const rim = ["#e95f48", "#498bea", "#f8b139", "#20ac80"];
export const pigment: Record<q.Color, string> = {
  白: "#fffefa",
  橙: "#ff9932",
  黒: "#344253",
  緑: "#38b66e",
  青: "#4191f2",
  赤: "#ef594c",
  黄: "#ffd455",
  紫: "#b577e5",
};
export const names: Record<string, string> = {
  bag: "袋",
  star: "勝利点",
  wallet: "予算",
  drop: "雫",
  gem: "ルビー",
  full: "薬ビン",
  empty: "空の薬ビン",
  basket: "買い物",
  die: "ダイス",
};
// 解説用の絵。実画面のボタンや小さな薬剤の本に依存せず、数値と色を独立して読めるようにする。
export function illustration(key: string) {
  const canvas = createCanvas(620, 620),
    g = canvas.getContext("2d");
  g.scale(3.1, 3.1);
  g.lineCap = "round";
  g.lineJoin = "round";
  const cream = "#fff6df",
    ivory = "#fffefa",
    none = "transparent",
    yellow = "#ffce4c",
    teal = "#20ae9c";
  const shape = (s: string, fill: string, stroke = ink, w = 5) => {
    const p = new Path2D(s);
    g.fillStyle = fill;
    g.fill(p);
    if (w) {
      g.lineWidth = w;
      g.strokeStyle = stroke;
      g.stroke(p);
    }
  };
  const paint = (fill: string, s = ink, w = 5) => {
    g.fillStyle = fill;
    g.fill();
    if (w) {
      g.lineWidth = w;
      g.strokeStyle = s;
      g.stroke();
    }
  };
  const oval = (x: number, y: number, rx: number, ry: number, f: string, s = ink, w = 5) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    paint(f, s, w);
  };
  const dot = (x: number, y: number, r: number, f: string, s = ink, w = 0) => oval(x, y, r, r, f, s, w);
  const rect = (x: number, y: number, w: number, h: number, r: number, f: string, s = ink, t = 5) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    paint(f, s, t);
  };
  const mark = (x: number, y: number, r: number, color = ivory) =>
    shape(
      `M${x} ${y - r}q2 ${r - 2} ${r} ${r}q${2 - r} 1 -${r} ${r}q-2 ${2 - r} -${r} -${r}q${r - 2} -1 ${r} -${r}`,
      color,
      none,
      0,
    );
  const eye = (x: number, y: number) => {
    oval(x, y, 5, 7.5, ink, none, 0);
    dot(x - 1.2, y - 2, 1.8, ivory);
  };
  const happy = (y: number, x = 100) => {
    eye(x - 23, y);
    eye(x + 23, y);
    oval(x - 36, y + 11, 8, 4, "#f67f708e", none, 0);
    oval(x + 36, y + 11, 8, 4, "#f67f708e", none, 0);
    shape(`M${x - 8} ${y + 8}q8 10 16 0`, none, ink, 3.5);
  };
  const big = (s: string, x = 100, y = 100, sz = 120, col = ink) => {
    g.font = sz + "px Digits, Heavy";
    g.fillStyle = col;
    g.textAlign = "center";
    const m = g.measureText(s);
    g.fillText(s, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  };
  const brow = (x: number, y: number) => shape(`M${x - 5} ${y}q5 -3 10 0`, none, ink, 3.3);
  if (q.isChip(key)) {
    const c = q.color(key),
      col = pigment[c],
      pale = ["白", "黄", "橙"].includes(c);
    oval(100, 108, 88, 86, "#83a299", ink, 6);
    oval(100, 96, 88, 86, col, ink, 6);
    oval(100, 96, 74, 72, none, c === "白" ? "#b6c9c6" : "#ffffff93", 3);
    shape("M29 77Q37 40 72 29", none, "#ffffffc0", 6);
    big(String(q.value(key)), 100, 94, 111, pale ? ink : ivory);
    if (!pale) {
      g.font = "111px Digits, Heavy";
      const m = g.measureText(key[1]);
      const yy = 94 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      g.lineWidth = 4;
      g.strokeStyle = ink;
      g.strokeText(key[1], 100, yy);
      g.fillStyle = ivory;
      g.fillText(key[1], 100, yy);
    }
    if (c === "白") {
      for (const [x, y] of [
        [48, 102],
        [57, 118],
        [62, 96],
      ])
        dot(x, y, 6, "#fdd36d", ink, 2.2);
    }
    if (c === "橙") {
      oval(158, 153, 32, 22, "#f88020", ink, 4);
      oval(158, 153, 14, 22, "#ffae37", ink, 3);
      shape("M155 133q0 -14 11 -17l4 6q-9 1 -9 12Z", "#5da647", ink, 3);
    }
    if (c === "赤") {
      rect(149, 149, 19, 31, 8, cream, ink, 3);
      shape("M129 155 C122 146 143 121 158 121 S193 144 188 153 Q165 164 129 155Z", "#db362a", ink, 4);
      for (const [x, y] of [
        [144, 144],
        [159, 131],
        [174, 146],
      ])
        dot(x, y, 5, ivory);
    }
    if (c === "紫") {
      shape("M133 180V149 C133 113 184 115 184 149 V180 L171 172 L158 181 L145 172Z", "#fff0fe", ink, 4);
      dot(150, 148, 3.5, ink);
      dot(166, 148, 3.5, ink);
    }
    if (c === "緑") {
      shape(
        "M155 140l-16 -9 -10 9 M161 140l16 -9 10 9M153 149H130M163 149H187M155 155l-19 7 -5 12 M161 155l19 7 5 12",
        none,
        ink,
        5,
      );
      oval(158, 151, 15, 21, ink, ink, 3);
      shape("M158 140v18M152 147h12", none, ivory, 4);
    }
    if (c === "黒") {
      shape(
        "M158 145 C112 103 108 153 136 153 C123 180 151 178 158 157 C172 182 190 176 183 153 C203 129 188 112 158 145 Z",
        "#c6d6d6",
        ink,
        4,
      );
      oval(158, 150, 5, 20, ink, ink, 1);
    }
    if (c === "黄") {
      shape("M154 143 C110 125 126 107 148 124 C149 98 166 104 163 127 C192 101 195 134 161 143Z", "#6dc263", ink, 3);
      shape("M147 179 Q121 137 157 138 Q186 132 177 174 L163 159 L160 180 L152 161Z", "#d69640", ink, 3);
      dot(146, 148, 3, ink);
      dot(165, 148, 3, ink);
    }
    if (c === "青") {
      shape("M129 180 Q133 165 139 155 Q131 131 161 128 C193 125 196 166 168 166 L152 162Z", ivory, ink, 4);
      dot(159, 145, 9, ink);
    }
  } else if (key.startsWith("coin")) {
    const i = Number(key.at(-1)),
      body = ["#ff9750", "#8cbef8", "#dc9653", "#fffcf1"][i];
    if (i === 2)
      for (const x of [39, 161]) {
        dot(x, 52, 27, body, ink, 5);
        dot(x, 52, 15, "#935a3c");
      }
    if (i === 3) {
      for (const sign of [-1, 1]) {
        g.save();
        g.translate(100 + sign * 34, 69);
        g.rotate(sign * 0.19);
        oval(0, -22, 23, 42, body);
        oval(0, -21, 10, 31, "#ffafa8", none, 0);
        g.restore();
      }
    }
    if (i < 2) {
      shape("M23 94 Q11 12 26 12 L75 50 M125 50 L174 12 Q184 12 177 94", body);
      shape("M34 68L34 34L63 59 M166 68L166 34L137 59", "#ffd4bb", none, 0);
    }
    rect(38, 141, 124, 43, 20, rim[i]);
    shape("M135 168Q157 152 168 184L142 179Z", rim[i], ink, 4);
    shape("M38 66 Q73 28 129 44 Q168 50 172 101 C195 144 151 164 100 164 C49 164 6 144 28 101 Q28 81 38 66Z", body);
    if (i < 2) {
      shape("M23 99L22 60L50 62M177 99L178 60L150 62", body, none, 0);
    }
    if (i === 0) shape("M27 109 Q64 95 100 134 Q136 95 173 109 Q186 160 100 161 Q14 160 27 109Z", cream, none, 0);
    if (i === 2) oval(100, 126, 38, 25, "#ffe7c4", none, 0);
    if (i === 1) {
      shape("M83 44l4 19 M100 41v27 M117 44l-4 19", none, "#4b83bc", 7);
      shape("M45 115l-36 -4M43 127l-36 5M155 115l36 -4M157 127l36 5", none, ink, 3.2);
    }
    for (const s of [-1, 1]) {
      eye(100 + s * 34, 103);
      oval(100 + s * 50, 119, 10, 6, "#f4816e88", none, 0);
    }
    if (i === 2) {
      shape("M55 80l18 6 M145 80l-18 6", none, ink, 5);
    } else {
      brow(66, 82);
      brow(134, 82);
    }
    shape("M92 115Q100 110 108 115L100 122Z", ink, ink, 3);
    shape("M100 121 Q96 136 85 127 M100 121 Q104 136 115 127", none, ink, 3.7);
    dot(100, 174, 13, yellow, ink, 3.4);
    mark(100, 174, 8);
  } else
    switch (key) {
      case "brew":
        oval(102, 176, 79, 10, "#2d383e17", none, 0);
        shape("M47 145L34 177L57 177L71 157 M153 145L166 177L143 177L129 157", ink);
        shape("M42 88C-13 63 1 128 34 126 M158 88C213 63 199 128 166 126", none, ink, 9);
        shape("M35 68C7 137 36 164 100 164 S193 137 165 68Z", "#d85743", ink, 6);
        shape("M32 104Q56 170 151 146Q109 176 51 148Z", "#ad392b", none, 0);
        oval(100, 70, 74, 26, "#ff9063", ink, 6);
        oval(100, 70, 64, 16, "#60dcc1", ink, 4);
        shape("M133 69L161 19Q169 9 177 18Q181 23 174 33L144 72Z", "#c57840", ink, 4);
        dot(63, 46, 14, "#5ce0c0", ink, 4);
        dot(93, 25, 10, "#89ebd5", ink, 4);
        dot(108, 53, 8, teal, ink, 3.5);
        mark(61, 43, 6);
        mark(101, 126, 21, "#ffdf77");
        mark(65, 121, 8, "#ffdf77");
        mark(136, 121, 8, "#ffdf77");
        break;
      case "bag":
        shape(
          "M67 64Q20 6 69 18 Q93 30 107 16 Q152 4 148 30 L129 66 Q214 179 135 181 L61 181 Q-13 173 67 64Z",
          "#346892",
          ink,
          6,
        );
        shape("M54 93C19 146 32 174 74 176H135Q164 176 165 140 C134 170 42 170 54 93Z", "#21496b", none, 0);
        shape("M80 42L88 60M118 35L112 60", none, ink, 5);
        rect(58, 54, 82, 17, 8, yellow, ink, 4);
        shape("M63 62Q20 39 24 65Q28 82 63 62L34 89 M60 64Q59 99 45 110", none, ink, 10);
        shape("M63 62Q20 39 24 65Q28 82 63 62L34 89 M60 64Q59 99 45 110", none, "#ffcf75", 5);
        mark(100, 122, 28, "#ffda7f");
        mark(126, 99, 10);
        mark(73, 140, 9);
        break;
      case "star":
        shape(
          "M100 10 Q105 10 111 23L132 65L178 73 Q199 75 183 92L150 126L157 171 Q160 189 144 181L100 160 L56 181 Q40 189 43 171 L50 126 L17 92 Q1 75 22 73 L68 65L89 23Q95 10 100 10Z",
          "#ffd34e",
          ink,
          6,
        );
        shape("M47 169L100 142 L149 171L146 180 L100 157 L51 180Z", "#ffb12e", none, 0);
        happy(104);
        mark(92, 59, 13);
        break;
      case "wallet":
        shape("M29 60L101 19Q113 11 119 20L144 57 M74 59L145 23Q155 20 162 32L176 65", "#87dfad", ink, 5);
        rect(15, 51, 162, 126, 22, "#188875", ink, 6);
        rect(16, 69, 161, 108, 19, "#34b6a4", ink, 5);
        rect(119, 96, 70, 49, 16, "#b8f1d5", ink, 5);
        dot(142, 120, 9, yellow, ink, 4);
        shape("M37 88 H104M37 157 H103", none, "#99e3cd", 4);
        mark(71, 121, 22, cream);
        break;
      case "basket":
        shape("M26 79H174L155 166Q152 177 140 177H60Q48 177 45 166Z", "#ffad47", ink, 6);
        rect(12, 64, 176, 32, 10, "#ffdb70", ink, 6);
        shape("M70 115L75 153 M100 115V153 M130 115 L125 153", none, "#ac5a2c", 9);
        shape("M46 78L86 22 M154 78L114 22", none, ink, 21);
        shape("M46 78L86 22 M154 78L114 22", none, "#61bea1", 10);
        break;
      case "stop":
        shape(
          "M54 176Q43 161 13 113C6 95 23 89 36 105 L50 123V48 C50 25 74 25 74 48V94 V27 C74 4 99 4 99 27 V92 V36 C99 12 124 12 124 36 V93 V57 C124 35 150 35 150 57 V126 Q147 166 126 180Z",
          "#ffbba3",
          ink,
          6,
        );
        shape("M69 104Q105 108 100 145", none, "#cb624b", 5);
        rect(54, 162, 84, 25, 9, "#d75240", ink, 5);
        shape("M164 46L180 28M170 72L189 69", none, ink, 6);
        break;
      case "gem":
        shape("M43 35H157L191 88L100 175L9 88Z", "#e7284e", ink, 6);
        shape("M44 38L68 86L99 39L137 86L155 38Z", "#ff8591", none, 0);
        shape("M13 86H187L101 174Z", "#bc1c47", none, 0);
        shape("M66 88H135L100 171Z", "#f94768", none, 0);
        shape("M13 87H187M46 38L65 86L100 37L135 86L155 38", none, ink, 4);
        mark(56, 66, 18);
        mark(133, 50, 9);
        break;
      case "full":
      case "empty":
        shape("M78 22H122V68 C122 80 164 87 164 129 C164 193 36 193 36 129 C36 88 78 80 78 68Z", "#ebfffc", ink, 6);
        if (key === "full") shape("M48 115C70 87 105 128 153 103Q173 172 100 171Q33 168 48 115Z", "#37bfd3", ink, 4);
        rect(82, 10, 36, 31, 4, "#be753c", ink, 4);
        rect(68, 29, 64, 17, 6, "#94e6e2", ink, 5);
        shape("M73 96Q54 106 57 130", none, ivory, 10);
        mark(120, 129, 18, key === "full" ? ivory : "#a5d9d4");
        break;
      case "rat":
        shape("M54 140Q12 151 12 121 Q12 104 29 110", none, ink, 7);
        shape("M44 146C5 56 118 40 151 88L182 123Q187 139 165 144Q114 165 44 146Z", "#91a7b7", ink, 6);
        dot(128, 69, 30, "#adc0ca", ink, 6);
        dot(128, 70, 21, "#ffaca2");
        dot(88, 79, 35, "#adc0ca", ink, 6);
        dot(88, 79, 22, "#ffb5a3");
        eye(140, 102);
        dot(179, 123, 8, ink);
        oval(140, 126, 9, 5, "#f7978e", none, 0);
        rect(62, 139, 28, 18, 9, "#ffb9ac", ink, 4);
        rect(124, 139, 28, 18, 9, "#ffb9ac", ink, 4);
        break;
      case "die":
        rect(20, 24, 159, 158, 34, "#c2d9d4", ink, 6);
        rect(20, 12, 159, 154, 31, ivory, ink, 6);
        big("?", 100, 91, 111);
        break;
      case "drop":
        shape("M100 9Q111 38 147 77C210 165 104 207 59 169C-13 116 82 54 100 9Z", "#18b8c7", ink, 6);
        shape("M75 86Q50 107 61 131", none, ivory, 10);
        mark(120, 124, 19, ivory);
        break;
      case "flag":
        shape("M52 184V21", none, ink, 10);
        shape("M52 35Q80 11 117 32Q144 49 174 29V106Q148 128 118 110Q80 87 52 111Z", "#f0443d");
        dot(51, 17, 9, yellow, ink, 4);
        mark(113, 70, 19);
        break;
      case "safe":
        dot(100, 100, 83, "#c4f2cd", ink, 6);
        shape("M51 106L89 140L152 62", none, jade, 19);
        break;
      case "burst":
        shape(
          "M100 5L121 47L171 25L156 77L194 102L146 123L175 178L119 156L99 192L70 151L20 174L41 119L6 99L45 76L26 29L80 48Z",
          "#ff774b",
          ink,
          6,
        );
        shape(
          "M94 42L110 71 L139 57L132 84L164 99L136 115 L146 140 L111 132L97 155 L81 130 L48 144L63 113L33 99 L71 79L58 63L85 74Z",
          yellow,
          none,
          0,
        );
        big("!", 99, 101, 78);
        break;
      case "eye":
        shape("M8 100Q100 -21 192 100Q100 221 8 100Z", ivory, ink, 6);
        dot(100, 100, 47, "#39abcc", ink, 5);
        dot(100, 100, 25, ink);
        dot(114, 87, 8, ivory);
        break;
      case "question":
      case "once":
      case "double":
      case "blank":
      case "none":
        dot(100, 100, 86, key === "blank" ? "#f7efdf" : cream, ink, 6);
        if (key === "none") shape("M64 64L136 136 M64 136L136 64", none, fire, 14);
        else if (key !== "blank") big(key === "once" ? "1" : key === "double" ? "2" : "?", 100, 100, 115);
        break;
      case "go":
      case "up":
      case "down":
      case "turn":
        if (key === "turn") {
          shape("M53 68Q130 -8 172 96Q192 181 68 170", none, jade, 19);
          shape("M83 85L16 105L29 30Z", jade, none, 0);
          break;
        }
        g.translate(100, 100);
        g.rotate(key === "go" ? 0 : key === "up" ? -Math.PI / 2 : Math.PI / 2);
        shape("M-86 -25H8V-76L88 0L8 76V25H-86Z", teal, ink, 6);
        break;
      case "gift":
        rect(33, 62, 134, 115, 9, "#f26851", ink, 5);
        shape("M99 68Q26 54 57 25Q83 11 99 68Q117 11 143 25Q174 54 99 68", yellow);
        rect(22, 57, 156, 36, 6, "#ff8e66", ink, 5);
        rect(84, 57, 32, 120, 1, yellow, ink, 4);
        break;
      default:
        throw Error("解説の絵がありません " + key);
    }
  return canvas;
}
