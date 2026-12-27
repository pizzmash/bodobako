import type { Replay } from "../../replay.js";
import type { Director } from "../director.js";
import { W } from "../paint.js";
import { fps, resultFrame, type Clip } from "../script.js";
import { edge, supply, white } from "./skin.js";

const shared = supply.filter(item => item.key !== "wood");
export const portionFrame = (c: Clip) => c.captionCuts?.length
  ? c.lead + c.captionCuts.at(-1)!.frame
  : Math.round(.83 * fps);

// 公開された共有在庫だけを数える。手札や、もし別の手を打ったらという仮定は含めない。
export function supplyPosition(replay: Replay, c: Clip, frame: number) {
  const e = replay.timeline[c.event];
  if (e.stage === "start" || e.stage === "interview" || e.stage === "salon" ||
      ["hook","title","cast","credits","ending","interview"].includes(c.scene)) return;
  if (c.scene === "recall" && c.recall) {
    const at = c.page === 1 ? c.recall.share : c.page === 2 ? c.recall.found : c.recall.shot;
    return replay.timeline[at].position;
  }
  if (c.scene === "roll" || c.scene === "action")
    return e.position - Number(frame < resultFrame(replay, c));
  if (c.scene === "rule" && c.rule === "portions" && c.page === 1 && e.move?.type === "advance")
    return e.position - Number(frame < portionFrame(c));
  return e.position;
}

// 大きな一覧表を出す画面には、すでに在庫入りの見出しがある。
export function supplyStrip(d: Director) {
  const { c, replay } = d;
  if (["profile","supply","roundup","ammunition","board","armory","compare","ledger","polls","trust"].includes(c.scene) ||
      (c.scene === "inventory" && !c.highlights?.length) ||
      (c.scene === "history" && !c.change)) return;
  const position = supplyPosition(replay, c, Math.round(d.t*fps));
  if (position === undefined) return;
  const board = replay.positions[position].state.board;
  const step = 174, x = W - 32 - step * shared.length;
  d.rect(x-8,14,step*shared.length+16,96,edge+"f2",27,"#bde6ff4a",3);
  for (const [i, item] of shared.entries()) {
    const left = x + step * i;
    if (i) d.rect(left-1,34,3,55,"#f8faff36");
    d.item(item.icon,left+47,62,88);
    d.text(board[item.key],left+126,61,72,white,"center","Digits",87);
  }
}
