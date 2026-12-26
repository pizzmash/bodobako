import { atSeat } from "../../decisions.js";
import type { Director } from "../director.js";
import { pop, W } from "../paint.js";
import { ja, palette } from "../script.js";
import { strip } from "./deck.js";
import { floor, header, label, navy, pale, paper, pawn, plate, player, sun, tab, top, white } from "./skin.js";

function idsIndex(d: Director,id: string) {
  const index=d.replay.ids.indexOf(id);
  if(index<0)throw Error("この席は対局に参加していません");
  return index;
}

export function interview(d: Director) {
  const {b,c,focus}=d;
  const i=idsIndex(d,focus);
  const role=palette[player(focus)], escaped=b.outcome?.escaped.includes(i);
  d.rect(0,0,W,floor,"#0b192acc");
  d.shape([0,0,849,0,615,floor,0,floor],role.dark+"ba");
  tab(d,85,116,477,88,"個別インタビュー",role.color,.56);
  pawn(d,focus,383,693,490,.76);
  label(d,focus,292,730,181,81);
  const q=c.reviewIndex ?? 0;
  const names=["自分のプレイは？","誰を一番信じた？","一番疑ったのは？","忘れられない一手は？","後悔していることは？","次はどうする？"];
  d.text("情報を見せ合う前の回答",869,155,44,pale,"left","Heavy",940);
  d.rect(866,235,898,5,role.color);
  d.text(names[q]??"",858,430,93,white,"left","Display",983);
  const dead=b.seats[i].death;
  const summary=escaped ? "生還" : dead ? dead.day+"日目・"+dead.reason+"で脱落" : "島に残る";
  d.text("対戦結果　"+summary,868,710,45,role.color,"left","Heavy",923);
}

export function cardPlay(d: Director) {
  const { e,b,c }=d;
  if(e.move?.type !== "use"||!e.id||!e.position)throw Error("使用した札を指定してください");
  const {id,position,move}=e;
  const before=atSeat(d.replay,position-1,id);
  const played=before.cards.find(c=>c.key===move.key);
  if(!played || !played.modes.includes(move.mode))throw Error("札の使用前と合いません");
  const after=atSeat(d.replay,position,id);
  const color=palette[player(id)].color;
  header(d,b,c.label ?? "カード",d.replay.positions[position-1].state.board);
  d.rect(0,top,W,floor-top,"#06152ddd");
  d.shape([0,top,533,top,441,593,0,593],color+"4c");
  pawn(d,id,249,502,347,.8,{signal:true});
  label(d,id,163,541,179,71);
  const shift=44*(1-pop(d.t/.41));
  plate(d,563,169+shift,354,386,paper,21);
  d.item(played.kind,740,322+shift,239);
  d.text(played.name,740,490+shift,51,navy,"center","Display",323);
  const verb={play:"使用",equip:"装備",share:"全員に共有",safeShare:"マッチと共有",save:"救済",safeSave:"安全に救済",
    reserve:"出航用に予約",cancel:"予約を解除",shoot:"射撃",offerVenom:"解毒の提案",treat:"解毒",block:"防御"}[move.mode];
  d.text(verb,1000,232,59,color,"left","Display",811);
  const title=c.title ?? played.hint;
  d.text(title,991,361,72,white,"left","Display",841);
  const who=move.targets.map(i=>ja(d.replay.ids[i])).join("・");
  const detail=c.detail ?? (who?"対象　"+who:ja(id)+"の手札　"+before.cards.length+"枚 → "+after.cards.length+"枚");
  d.text(detail,997,489,48,sun,"left","Heavy",821);
  d.rect(47,602,1825,3,"#76899c80");
  d.text(ja(id)+"の手札",73,700,45,white,"left","Display",262);
  // 睡眠薬は次のカットで奪った札を開く。使用時点の手札からは結果を読ませない。
  const concealed=played.kind==="pills";
  const shown=concealed?before:after;
  d.text((concealed?"使用前":"処理後")+"　"+shown.cards.length+"枚",77,762,36,pale,"left");
  strip(d,shown,366,713,1473,178,true);
  return ja(id)+"が"+played.name+"を"+verb;
}
