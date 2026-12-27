import { basket, bridge, costs, dirty, origin } from "./last-day.js";
import { supplyStrip } from "./supplies.js";
import { armor, mill, risk, seatsLeft, stock } from "./stakes.js";
import { closeUp, instruction, principle, requestBullet } from "./principles.js";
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
import { confidence, pledge, raftMemory, recall } from "./story.js";

function explain(d:Director) {
  switch (d.c.rule) {
    case "risk": return risk(d);
    case "armor": return armor(d);
    case "stock": return stock(d);
    case "surplus": return seatsLeft(d);
    case "mill": return mill(d);
    case "costs": return costs(d);
    case "basket": return basket(d);
    case "dirty": return dirty(d);
    case "origin": return origin(d);
    case "bridge": return bridge(d);
    default: if (!principle(d)) rules(d);
  }
}

export function contestFrame(d: Director) {
  const { c, replay, t, stats } = d;
  d.backdrop();
  switch (c.scene) {
    case "title": opening(d); break;
    case "cast": if (c.page) instruction(d); else cast(d); break;
    case "rule": explain(d); break;
    case "hook": case "table": case "duet":
      if (c.jointRaft) raftMemory(d);
      else if (c.prop) closeUp(d);
      else if (c.scene === "hook" && c.topicCard === "bullet") requestBullet(d);
      else conversation(d);
      break;
    case "interview": interview(d); break;
    case "card": cardPlay(d); break;
    case "vote": vote(d); break;
    case "shoot": shot(d); break;
    case "collision": collision(d); break;
    case "ammunition": ammunition(d); break;
    case "pledge": pledge(d); break;
    case "recall": recall(d); break;
    case "spoils": spoils(d); break;
    case "exit": exit(d); break;
    case "exchange": exchange(d); break;
    case "armory": armory(d); break;
    case "rescue": rescue(d); break;
    case "compare": comparison(d); break;
    case "trust": trustMatrix(d); break;
    case "result": finalBoard(d); break;
    case "credits": case "ending": finish(d); break;
    case "profile": case "aside": focusHand(d); break;
    case "inventory": inventory(d); break;
    case "roundup": roundup(d); break;
    case "day": day(d); break;
    case "supply": supplyCheck(d); break;
    case "action": case "roll": turn(d); break;
    case "board": d.board(); break;
    case "ledger": ledger(d,replay.ids,stats.totals,c,t); break;
    case "polls": polls(d,replay.ids,stats.ballots,c,t); break;
    case "history": if(c.change)confidence(d);else trustHistory(d,replay,c,d.focus,t); break;
    default: throw Error("色駒用の画面がありません " + c.scene);
  }
  supplyStrip(d);
  lineBand(d);
  wipe(d);
}
