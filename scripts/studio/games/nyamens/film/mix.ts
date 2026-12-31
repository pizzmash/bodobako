import { mixTracks } from "../../../core/film/mix.js";
import type { Clip, Effect } from "./script.js";

// 各効果音の打点までの実測秒数。録音の頭にある無音をカットして動きに合わせる。
const hit: Record<Effect, number> = { card:.265, wood:.034, bell:.027, vote:.154,
  thud:.263, dice:.305, lock:.343, toast:.08 };

export function mix(root: string, ids: string[], clips: Clip[], file: string) {
  return mixTracks(root, ids, clips, file, {
    hit,
    level: effect => effect === "bell" ? .59 : effect === "lock" ? .66 : 1,
    overlap: music => music === "workshop" ? 2.4 : 2,
  });
}
