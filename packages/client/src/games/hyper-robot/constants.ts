import type { Direction, Position, RobotColor, TargetColor } from "@bodobako/shared";
import type { LucideIcon } from "lucide-react";
import {
  Anchor, Aperture, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bell, Crown, Droplet,
  Flame, Flower2, Gem, Heart, Leaf, Lightbulb, Snowflake, Sprout, Star, Sun, TreePine, Zap,
} from "lucide-react";

export const BOARD_SIZE = 16;
export const ROBOT_ORDER: RobotColor[] = ["red", "yellow", "green", "blue", "silver"];
export const ROBOT_COLORS: Record<RobotColor, string> = {
  red: "#ff717a", yellow: "#ffcf54", green: "#59e299", blue: "#65baff", silver: "#d7e2ef",
};
export const ROBOT_LABELS: Record<RobotColor, string> = {
  red: "赤", yellow: "黄", green: "緑", blue: "青", silver: "銀",
};
export const TARGET_COLORS: Record<TargetColor, string> = { ...ROBOT_COLORS, rainbow: "#c4a5ff" };
export const RAINBOW_COIN_BG = "conic-gradient(#ff7884, #ffcf54, #59e299, #65baff, #c4a5ff, #ff7884)";

// 同色の目標を ID 順に割り当てる。盤面・目標表示・獲得履歴で共通。
export const TARGET_ICONS: Record<TargetColor, LucideIcon[]> = {
  red: [Star, Heart, Flame, Crown],
  yellow: [Sun, Zap, Lightbulb, Bell],
  green: [Leaf, Flower2, Sprout, TreePine],
  blue: [Snowflake, Anchor, Gem, Droplet],
  silver: [],
  rainbow: [Aperture],
};
export const TARGET_NAMES: Record<TargetColor, string[]> = {
  red: ["星", "ハート", "炎", "王冠"],
  yellow: ["太陽", "雷", "電球", "ベル"],
  green: ["葉", "花", "芽", "木"],
  blue: ["雪", "いかり", "宝石", "しずく"],
  silver: [],
  rainbow: ["虹"],
};
export const DIRECTIONS: Direction[] = ["left", "up", "down", "right"];
export const DIRECTION_LABELS = { left: "左", up: "上", down: "下", right: "右" } as const;
export const DIRECTION_ICONS = { left: ArrowLeft, up: ArrowUp, down: ArrowDown, right: ArrowRight };

export function coordinates({ row, col }: Position) {
  return String.fromCharCode(65 + col) + (row + 1);
}
