import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { readFileSync, writeFileSync } from "node:fs";
import { loadFonts } from "../../../core/film/fonts.js";
import type { Piece } from "../../../core/film/cast.js";
import type { Expression } from "../../../core/film/piece.js";
import type { Replay } from "../replay.js";
import { Art, deep, gold, navy, white } from "./art.js";
import { backdrop, halo } from "./stage.js";

type Scene = "choice" | "trust" | "cut";
type Cover = { title: string; question: string; dark?: boolean; turn?: number; rematch?: boolean } | { scene: Scene };

export function cover(r: Replay, s: Cover) {
  if ("scene" in s) return sceneCover(s.scene);
  assert(s.title && s.question);
  const a = new Art();
  a.canvas = createCanvas(3840, 2160);
  a.g = a.canvas.getContext("2d");
  a.g.scale(2, 2);
  const ids = r.ids as Piece[];
  const dark = s.dark;
  backdrop(a, dark ? "night" : "sun", 0.8);
  if (dark) {
    a.shape([1370, 0, 1920, 0, 1920, 1080, 1000, 1080], "#ffc932");
    a.line([1370, 0, 1000, 1080], white, 17);
  } else {
    a.shape([1370, 0, 1920, 0, 1920, 1080, 1000, 1080], "#153758");
    a.line([1370, 0, 1000, 1080], white, 17);
  }
  halo(a, 1458, 526, 487, 4, dark);
  a.rays(1460, 512, 529, dark ? "#fff3bc88" : "#4a9cc866", 0.1, 16);
  a.bomb(1428, 521, 291, 1.3);
  a.cable([1166, 1125, 1051, 879, 1131, 744, 1303, 803, 1490, 866, 1443, 1010, 1951, 987], 48);
  a.pliers(1266, 789, 478, 0.94, -1.41);
  a.group(() => {
    a.g.translate(625, 135);
    a.g.rotate(-0.04);
    a.ribbon(-526, -58, 1041, 126, dark ? gold : navy, 38);
    a.text("タイムボム", s.rematch ? -223 : -193, 0, 81, dark ? deep : white, "center", "Display", 561);
    a.text(
      s.rematch ? "AI５人 全２戦" : "AI ５人対戦",
      s.rematch ? 232 : 266,
      0,
      66,
      dark ? deep : gold,
      "center",
      "Display",
      440,
    );
  });
  function line(text: string, y: number, size: number, color: string, edge: string, max: number) {
    a.group(() => {
      a.g.translate(605, y);
      a.g.rotate(-0.045);
      a.text(text, 0, 19, size, "#08152c", "center", "Display", max, 40, "#08152c");
      a.text(text, 0, 0, size, color, "center", "Display", max, 33, edge);
      a.text(text, 0, 0, size, color, "center", "Display", max);
    });
  }
  line(s.title, 367, 229, white, navy, 1086);
  line(s.question, 625, 246, dark ? gold : "#ff493d", navy, 1086);
  if (s.turn) {
    assert(r.cuts.includes(s.turn));
    const move = r.positions[s.turn].board.history.at(-1)!;
    const pair = ids.filter((id) => id === move.cutterId || id === move.targetId);
    for (const [i, id] of pair.entries()) {
      a.actor(id, 274 + i * 430, 1121, 435, {
        face: i === 0 ? 0.58 : -0.58,
        tilt: i === 0 ? 0.065 : -0.065,
        mood: i === 0 ? "worried" : "surprised",
      });
    }
  } else {
    for (const [i, id] of ids.entries()) {
      a.actor(id, 154 + i * 212, 1015 + 7 * Math.abs(i - 2), 199 + 6 * (2 - Math.abs(i - 2)), {
        face: 0.5,
        tilt: 0.035,
        mood: i % 2 ? "worried" : "surprised",
      });
    }
  }
  return a.canvas;
}

export async function thumbnail(r: Replay, root: string) {
  await loadFonts();
  const input: Cover = JSON.parse(readFileSync(root + "/cover.json", "utf8"));
  const canvas = cover(r, input);
  const jpeg = canvas.toBuffer("image/jpeg", "scene" in input ? 96 : 94);
  assert(jpeg.length < 2_000_000, "表紙のファイルサイズを確認してください");
  writeFileSync(root + "/thumbnail.jpg", jpeg, { mode: 0o600 });
}

// 表紙にも本編の駒・導線・ニッパーを使い、非公開の札や役職には依存しない。
function sceneCover(scene: Scene) {
  const a = new Art(),
    g = a.g;
  function base(theme: "danger" | "sun" | "night", x: number, y: number, col: string) {
    backdrop(a, theme, 0);
    const grad = g.createRadialGradient(x, y, 40, x, y, 1100);
    grad.addColorStop(0, col);
    grad.addColorStop(1, col + "00");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1920, 1080);
    a.at(x, y, 1, () => {
      for (let i = 0; i < 58; i++) {
        g.rotate(Math.PI / 29);
        a.shape([0, -(230 + ((i * 71) % 530)), -22, -2100, 55, -2100], i % 3 ? "#ffffff18" : "#fff7c73c");
      }
    });
  }
  function glow(fn: () => void, c = "#fffacd", n = 36) {
    a.group(() => {
      g.shadowColor = c;
      g.shadowBlur = n;
      fn();
      g.shadowBlur = 0;
      g.shadowColor = "#00000000";
      fn();
    });
  }
  function heading(t: string, x: number, y: number, s: number, c: string, w: number, angle = 0, b = 28) {
    a.at(
      x,
      y,
      1,
      () => {
        for (const [dy, edge] of [
          [13, b + 6],
          [0, b],
          [0, 0],
        ])
          a.text(t, 0, dy, s, c, "center", "Display", w, edge, deep);
      },
      angle,
    );
  }
  function logo(x: number, y: number) {
    a.at(
      x,
      y,
      1,
      () => {
        a.ribbon(-373, -55, 746, 110, deep, 27);
        a.text("タイムボム", -114, 0, 72, gold, "center", "Display", 432);
        a.text("AI５人", 228, 0, 62, white, "center", "Display", 216);
      },
      -0.03,
    );
  }
  function actor(id: Piece, x: number, y: number, size: number, mood: Expression, face: number, tilt: number) {
    glow(() => a.actor(id, x, y, size, { mood, face, tilt, level: 0.41, shadow: false }), "#fffbd7", 20);
  }

  switch (scene) {
    case "choice":
      base("danger", 1300, 680, "#ff3921");
      a.shape([0, 0, 892, 0, 499, 1080, 0, 1080], "#123967");
      a.line([892, 0, 499, 1080], gold, 17);
      a.rays(365, 732, 902, "#64cfff45", 0.5, 20);
      actor("BLUE", 378, 1135, 735, "worried", 0.9, -0.085);
      logo(427, 91);
      heading("片方は", 505, 293, 216, white, 855, -0.05);
      heading("爆弾！", 1260, 223, 268, gold, 959, -0.05);
      a.bomb(1729, 238, 124, 1.2);
      glow(
        () => {
          a.card(1010, 723, 397, null, 1, 0, 0, -0.13);
          a.card(1498, 704, 397, null, 2, 0, 0, 0.12);
        },
        "#ffc43c",
        53,
      );
      a.rays(1124, 725, 158, "#ffbf18", 0, 9);
      a.rays(1124, 725, 114, "#fff7a8", 0, 9);
      a.pliers(1104, 701, 498, 1, -0.57);
      break;
    case "trust":
      base("sun", 975, 650, "#ff8b00");
      a.shape([1210, 0, 1920, 0, 1920, 1080, 844, 1080], "#102047");
      a.rays(1570, 650, 852, "#5388dc55", 0.3, 18);
      a.line([1210, 0, 844, 1080], white, 22);
      actor("YELLOW", 359, 1122, 744, "confident", 0.85, 0.06);
      actor("PURPLE", 1564, 1145, 713, "worried", -0.92, -0.06);
      a.at(
        615,
        222,
        0.9,
        () => {
          a.rect(-610, -161, 1220, 301, white, 90, deep, 22);
          a.shape([-270, 121, -344, 224, -107, 121], deep);
          a.shape([-252, 113, -308, 195, -138, 113], white);
          a.text("こっち切って！", 5, -9, 167, deep, "center", "Display", 1132);
        },
        -0.053,
      );
      a.at(1570, 92, 0.82, () => logo(0, 0));
      heading("本当？", 1596, 286, 161, gold, 579, 0.055, 22);
      a.bomb(1011, 697, 244, 2.3);
      a.cable([509, 1133, 482, 817, 861, 1024, 993, 937, 1136, 840, 1278, 993, 1340, 1114], 43);
      a.pliers(880, 914, 371, 0.96, -0.99);
      break;
    case "cut":
      base("night", 988, 666, "#009dff");
      a.shape([1088, 0, 1920, 0, 1920, 1080, 800, 1080], "#dc2132");
      a.rays(1098, 641, 1271, "#ffb02f66", 0, 22);
      a.line([1088, 0, 800, 1080], white, 16);
      actor("GREEN", 263, 1140, 581, "surprised", 0.94, -0.12);
      actor("RED", 1644, 1141, 585, "worried", -0.97, 0.1);
      glow(
        () => {
          a.card(685, 631, 361, "defuse", null, 0, 0, -0.13);
          a.card(1234, 631, 361, "boom", null, 0, 0, 0.13);
        },
        "#fff1b0",
        40,
      );
      heading("解除か", 518, 193, 220, white, 975, -0.055);
      heading("爆発か", 1380, 192, 222, gold, 804, -0.055);
      a.pliers(960, 614, 365, 1, 0.05);
      logo(967, 995);
      break;
    default:
      throw Error("未対応のサムネイルです");
  }
  return a.canvas;
}
