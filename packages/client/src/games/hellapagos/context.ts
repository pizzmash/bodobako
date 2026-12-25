import { createContext } from "react";
import type { HellapagosCommand, HellapagosView } from "@bodobako/shared";

export const Island = createContext<{
  v: HellapagosView;
  name: (seat: number) => string;
  photoURLs: Record<string, string | undefined>;
  send: (cmd: HellapagosCommand) => void;
}>(null!);

export function seatStatus(v: HellapagosView, i: number) {
  const { board: b } = v;
  const { death, recoverDay } = b.seats[i];
  if (death) return death.day + "日目 " + death.reason + "で脱落";
  const labels = [recoverDay ? recoverDay + "日目の行動終了までマヒ" : "健康", "手札" + v.counts[i] + "枚"];
  if (b.immune === i) labels.push("投票免除");
  if (b.tomorrow === i) labels.push("明日のリーダー");
  if (b.secured.water.includes(i)) labels.push("水確保");
  if (b.secured.food.includes(i)) labels.push("食料確保");
  if (b.conceded.includes(i)) labels.push("断念済み");
  if (b.ballot && !b.ballot.voters.includes(i)) labels.push("投票権なし");
  return labels.join(" · ");
}

export function selection(current: number[], i: number, max: number) {
  if (current.includes(i)) return current.filter((n) => n !== i);
  return max === 1 ? [i] : current.length < max ? [...current, i] : current;
}
