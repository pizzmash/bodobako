import type { Director } from "../director.js";
import { ledger, polls, trustHistory } from "../charts.js";
import { focusHand, inventory } from "./deck.js";
import { lineBand, wipe } from "./skin.js";
import { day, roundup, supplyCheck, turn } from "./turn.js";
import { cast, finalBoard, finish, opening, rules } from "./intro.js";
import { conversation } from "./stage.js";
import { interview, cardPlay } from "./talk.js";
import { exit, exchange, shot, spoils, vote } from "./conflict.js";
import { armory, comparison, rescue, trustMatrix } from "./evidence.js";
import { ammunition, collision } from "./shots.js";
import { confidence, pledge, recall } from "./story.js";

export function contestFrame(d: Director) {
  const { c, replay, t, stats } = d;
  d.backdrop();
  let note = "";
  switch (c.scene) {
    case "title": opening(d); break;
    case "cast": cast(d); break;
    case "rule": rules(d); break;
    case "table": case "hook": case "duet": conversation(d); break;
    case "interview": interview(d); break;
    case "card": note = cardPlay(d); break;
    case "vote": note = vote(d); break;
    case "shoot": note = shot(d); break;
    case "collision": collision(d); break;
    case "ammunition": ammunition(d); break;
    case "pledge": pledge(d); break;
    case "recall": recall(d); break;
    case "spoils": spoils(d); break;
    case "exit": note = exit(d); break;
    case "exchange": note = exchange(d); break;
    case "armory": armory(d); note = c.prompt ?? ""; break;
    case "rescue": rescue(d); break;
    case "compare": comparison(d); break;
    case "trust": trustMatrix(d); break;
    case "result": finalBoard(d); break;
    case "credits": case "ending": finish(d); break;
    case "profile": case "aside": focusHand(d); break;
    case "inventory": inventory(d); break;
    case "roundup": roundup(d); break;
    case "day": note = day(d); break;
    case "supply": note = supplyCheck(d); break;
    case "action": case "roll": note = turn(d); break;
    case "board": d.board(); break;
    case "ledger": ledger(d,replay.ids,stats.totals,c,t); break;
    case "polls": polls(d,replay.ids,stats.ballots,c,t); break;
    case "history": if(c.change)confidence(d);else trustHistory(d,replay,c,d.focus,t); break;
    default: throw Error("色駒用の画面がありません " + c.scene);
  }
  if (c.text || note) lineBand(d,note);
  wipe(d);
}
