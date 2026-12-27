import { basket, bridge, costs, origin } from "./last-day.js";
import { armor, mill, risk, seatsLeft, stock } from "./stakes.js";
import { closeUp, instruction, principle } from "./principles.js";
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
  switch (c.scene) {
    case "title": opening(d); break;
    case "cast": if (c.page) instruction(d); else cast(d); break;
    case "rule":
      if (c.rule==="risk") risk(d);
      else if (c.rule==="armor") armor(d);
      else if (c.rule==="stock") stock(d);
      else if (c.rule==="surplus") seatsLeft(d);
      else if (c.rule==="mill") mill(d);
      else if (c.rule==="costs") costs(d);
      else if (c.rule==="basket") basket(d);
      else if (c.rule==="origin") origin(d);
      else if (c.rule==="bridge") bridge(d);
      else if (!principle(d)) rules(d);
      break;
    case "hook": if (c.prop) closeUp(d); else conversation(d); break;
    case "table": case "duet": if (c.prop) closeUp(d); else conversation(d); break;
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
  lineBand(d);
  wipe(d);
}
