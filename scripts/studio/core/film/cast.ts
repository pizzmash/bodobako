export const pieces = ["RED", "BLUE", "YELLOW", "GREEN", "PURPLE"] as const;
export type Piece = typeof pieces[number];
export const isPiece = (id: string): id is Piece => pieces.includes(id as Piece);
export const colorTable = (ids: string[]) => ids.length === pieces.length && pieces.every(id => ids.includes(id));

export const piecePalette = {
  RED: { ja: "赤", color: "#ff5b56", dark: "#af2040" },
  BLUE: { ja: "青", color: "#54baff", dark: "#1a62c8" },
  YELLOW: { ja: "黄", color: "#ffda43", dark: "#ed8f13" },
  GREEN: { ja: "緑", color: "#56df97", dark: "#069060" },
  PURPLE: { ja: "紫", color: "#bb8bff", dark: "#7341b7" },
};

export const pieceVoices = {
  RED: { style: 10007, name: "女声2", speed: 1.29, pitch: .013, tone: 1.11 },
  BLUE: { style: 10000, name: "男声2", speed: 1.16, pitch: -.022, tone: 1.05 },
  YELLOW: { style: 10002, name: "男声3", speed: 1.18, pitch: .046, tone: 1.16 },
  GREEN: { style: 10003, name: "女声4", speed: 1.20, pitch: -.022, tone: .98 },
  PURPLE: { style: 10004, name: "女声3", speed: 1.19, pitch: .028, tone: 1.15 },
  NARRATOR: { style: 10001, name: "男声1", speed: 1.055, pitch: -.005, tone: 1.1 },
};
