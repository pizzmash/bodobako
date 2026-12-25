import type { Director } from "../director.js";
import { ledger, polls, trustHistory } from "../charts.js";
import { focusHand, inventory } from "./deck.js";
import { lineBand, wipe } from "./skin.js";
import { day, supplyCheck, turn } from "./turn.js";

export function contestFrame(d: Director) {
  const { c, replay, t, stats } = d;
  d.backdrop();
  let note = "";
  switch (c.scene) {
    case "profile": case "aside": focusHand(d); break;
    case "inventory": inventory(d); break;
    case "day": note = day(d); break;
    case "supply": note = supplyCheck(d); break;
    case "action": case "roll": note = turn(d); break;
    case "board": d.board(); break;
    case "ledger": ledger(d,replay.ids,stats.totals,c,t); break;
    case "polls": polls(d,replay.ids,stats.ballots,c,t); break;
    case "history": trustHistory(d,replay,c,d.focus,t); break;
    default: throw Error("色駒用の画面がありません " + c.scene);
  }
  if (c.text || note) lineBand(d,note);
  wipe(d);
}
