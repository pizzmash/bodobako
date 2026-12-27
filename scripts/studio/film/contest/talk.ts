import { atSeat } from "../../decisions.js";
import type { Director } from "../director.js";
import { pop, W } from "../paint.js";
import { palette } from "../script.js";
import { islandCard } from "./principles.js";
import { floor, sceneBase, label, pawn, player, tab, edge, white } from "./skin.js";

function idsIndex(d: Director,id: string) {
  const index=d.replay.ids.indexOf(id);
  if(index<0)throw Error("この席は対局に参加していません");
  return index;
}

export function interview(d: Director) {
  const {c,focus}=d;
  idsIndex(d,focus);
  const role=palette[player(focus)];
  d.rect(0,0,W,floor,"#0b192acc");
  d.shape([0,0,849,0,615,floor,0,floor],role.dark+"ba");
  tab(d,85,116,477,88,"１人ずつに質問",role.color,.56);
  pawn(d,focus,383,693,490,.76);
  label(d,focus,292,730,181,81);
  const q=c.reviewIndex ?? 0;
  const names=["自分のプレイは？","誰を一番信じた？","一番疑ったのは？","忘れられない一手は？","後悔していることは？","次はどうする？"];
  d.text(names[q]??"",858,430,93,white,"left","Display",983);
}

export function cardPlay(d: Director) {
  const { e,b,c }=d;
  if(e.move?.type !== "use"||!e.id||!e.position)throw Error("使用した札を指定してください");
  const {id,position,move}=e;
  const before=atSeat(d.replay,position-1,id);
  const played=before.cards.find(c=>c.key===move.key);
  if(!played || !played.modes.includes(move.mode))throw Error("札の使用前と合いません");
  const previous=d.replay.positions[position-1].state.board;
  const delta=(["food","water","rafts"] as const).find(k=>previous[k]!==b[k]);
  const verb={play:"使う",equip:"装備",share:"みんなに配る",safeShare:"みんなに配る",save:"救う",safeSave:"救う",
    reserve:"出航用に確保",cancel:"確保をやめる",shoot:"撃つ",offerVenom:"解毒を提案",treat:"解毒",block:"防ぐ"}[move.mode];
  const change=delta && ({food:"食料",water:"水",rafts:"いかだ"}[delta]+"　"+previous[delta]+" → "+b[delta]);
  const title=c.title ?? change ?? played.hint ?? verb;
  sceneBase(d);
  pawn(d,id,541,650,493,.68,{signal:true});
  label(d,id,436,719,210,85);
  const shift=58*(1-pop(d.t/.42));
  islandCard(d,played.kind,1252,388+shift,354,played.name);
  d.text(title,1252,708,73,white,"center","Display",1131,14,edge);
}
