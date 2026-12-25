import { hellapagosGear, supplies } from "./cards.js";
import { active, living, shortage, storm, unserved } from "./common.js";
import type { HellapagosCard, HellapagosMode, HellapagosView } from "./types.js";

export interface HellapagosOption {
  mode: HellapagosMode;
  targets: number[];
  min: number;
  count: number;
}

// サーバー検証と手札の操作パネルで同じ選択肢を使う。他の人の非公開情報に依存しない。
export function hellapagosOptions(v: HellapagosView, card: HellapagosCard): HellapagosOption[] {
  const { board: b, me, hand } = v;
  const { kind, key } = card;
  const options: HellapagosOption[] = [];
  function add(mode: HellapagosMode, targets: number[] = [], count = 0, min = count) {
    if (targets.length >= count) options.push({ mode, targets, count, min });
  }
  if (b.outcome || b.seats[me].death) return options;
  const healthy = active(b, me);
  const has = (k: HellapagosCard["kind"]) => hand.some((c) => c.kind === k);
  if (b.interrupt) {
    if (!healthy) return options;
    const { type, target } = b.interrupt;
    if (type === "shot" && target === me && kind === "shield") add("block");
    if (type === "snake" && kind === "venom" && b.interrupt.offeredBy === null)
      add(target === me ? "treat" : "offerVenom");
    return options;
  }

  const alive = living(b);
  const others = alive.filter((i) => i !== me);
  const supply = supplies[kind];
  if (supply) {
    const { resource, amount, unsafe } = supply;
    if (kind === "mill" && (!healthy || b.food < 2)) return options;
    const matches = healthy && unsafe && has("matches");
    const individual = b.need === resource && (b.phase === "individual" || b.phase === "confirm");
    const needs = unserved(b, resource);
    if (healthy && !individual && b[resource] < 36) {
      if (!unsafe) add("share");
      if (matches) add("safeShare");
    }
    if (b.phase === "dusk" && !storm(b) && kind !== "mill") {
      const held = hand.some(
        (c) => v.reservations.includes(c.key) && supplies[c.kind]?.resource === resource,
      );
      if (v.reservations.includes(key)) add("cancel");
      else if (!held && shortage(b, resource) > v.reserved[resource]) add("reserve");
    }
    let targets: number[] = [];
    if (individual) targets = needs;
    else if (b.phase === "rescue" && b.need === resource) targets = [b.nominee!];
    else if (b.voyage && storm(b) && shortage(b, resource)) targets = needs;
    if (targets.length) {
      const count = individual ? Math.min(amount, targets.length) : 1;
      // マヒ中に使えるのは自分の分だけ。複数人用の札でも本人を必ず含める。
      if (healthy || targets.includes(me)) add("save", targets, count, 1);
      if (matches) add("safeSave", targets, count);
    }
    return options;
  }
  if (!healthy) return options;
  if (hellapagosGear.includes(kind)) add("equip");
  switch (kind) {
    case "plank":
      if (b.rafts < 12) add("play");
      break;
    case "basket":
      if (b.need && !b.voyage) add("play");
      break;
    case "bbq":
      if (b.phase === "dusk" && b.seats.some((p) => p.death?.day === b.day)) add("play");
      break;
    case "gun":
      if (has("bullet")) add("shoot", others, 1);
      break;
    case "bullet":
      if (has("gun") || v.equipment[me].includes("gun")) add("shoot", others, 1);
      break;
    case "coffee":
      if (b.turns[0] === me && (b.phase === "act" || b.phase === "rest")) add("play");
      break;
    case "pendulum":
      if (b.phase === "act" && b.turns[0] !== me) add("play");
      break;
    case "pills": {
      const available = others.filter((i) => v.counts[i]);
      if (available.length) add("play", available, Math.min(3, available.length));
      break;
    }
    case "scope":
      add("play", others, 1);
      break;
    case "barometer":
      if (b.skies.length < 12) add("play");
      break;
    case "light":
      if (v.remaining) add("play");
      break;
    case "shell":
      add("play");
      break;
    case "clock":
      if (!storm(b)) add("play", alive, 1);
      break;
    case "doll":
      if (b.phase === "dawn")
        add(
          "play",
          b.seats.flatMap((s, i) => (s.death ? [i] : [])),
          1,
        );
      break;
  }
  return options;
}
