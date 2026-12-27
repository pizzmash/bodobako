import type { Image } from "@napi-rs/canvas";
import { hellapagosCards } from "../../../../../packages/shared/src/games/hellapagos/cards.js";
import { actionNames, living, weatherName } from "../../../../../packages/shared/src/games/hellapagos/common.js";
import type { HellapagosBoard } from "../../../../../packages/shared/src/games/hellapagos/types.js";
import type { Moment, Replay } from "../replay.js";
import { summarize } from "../stats.js";
import { ledger, polls, trustHistory } from "./charts.js";
import { contestFrame } from "./contest/frame.js";
import { colorTable } from "./script.js";
import { drawBag, drawCard, drawing, landed } from "./props.js";
import { Paint, W, H, cream, dark, gold, ink, mint, ease, pop } from "./paint.js";
import { actor, actors, ja, display, fps, palette, subtitleLines, captionLines, votesPerSecond, type Clip, type Mood } from "./script.js";

function phaseName(b: HellapagosBoard) {
  if (b.interrupt) return b.interrupt.type === "shot" ? "射撃" : "毒ヘビ出現";
  return { dawn: "夜明け", act: "行動", rest: "行動後", camp: "配給の前に", discuss: "物資不足",
    individual: "個別に確保", confirm: "最終確認", vote: "秘密投票", crystal: "最後の一票",
    tie: "同票の裁定", rescue: "救済を待つ", dusk: "出航判定", finished: "対戦終了" }[b.phase];
}

export class Director extends Paint {
  c!: Clip;
  e!: Moment;
  b!: HellapagosBoard;
  t = 0;
  p = 0;
  clock = 0;
  level = 0;
  focus = "";
  readonly stats: ReturnType<typeof summarize>;
  readonly expressions: Partial<Record<string, Mood>>[];
  constructor(readonly replay: Replay, readonly boards = new Map<number, Image>()) {
    super();
    this.stats = summarize(replay);
    // 同じ日の直近の表情を聞き手にも反映する。以後の反応は先取りしない。
    const seen = new Map<string, { day: number; turn: number; mood: Mood }>();
    this.expressions = replay.timeline.map(e => {
      const day = replay.positions[e.position].state.board.day;
      if (e.stage === "interview") seen.clear();
      if (e.id && e.reply?.emotion) seen.set(e.id, { day, turn: e.turn, mood: e.reply.emotion });
      return Object.fromEntries([...seen].filter(([, v]) => day === v.day && e.turn - v.turn <= 5)
        .map(([id, v]) => [id, v.mood]));
    });
  }

  get state() { return this.replay.positions[this.e.position].state; }
  get look() { return palette[actor(this.focus)]; }
  get mood(): Mood { return this.c.mood || this.expressions[this.c.event][this.focus] || "calm"; }
  get speaking() { return this.c.speaker === actor(this.focus) && this.level > .22; }
  get sky() { return this.b.skies[this.b.day - 1]; }

  frame(c: Clip, frame: number) {
    this.c = c;
    this.e = this.replay.timeline[c.event];
    this.b = this.state.board;
    this.focus = c.focus ?? this.e.id ?? this.b.seats[this.b.leader].id;
    this.t = frame / fps;
    this.p = frame / c.frames;
    this.clock = this.e.turn * .72 + this.t;
    this.level = c.amplitude[frame - c.lead] ?? 0;
    this.g.reset();
    this.g.imageSmoothingQuality = "medium";
    if (colorTable(this.replay.ids)) {
      contestFrame(this);
      return this.canvas;
    }
    if (c.scene !== "harbor" && c.scene !== "memento") this.backdrop();
    const headed = ["table", "aside", "duet", "vote", "action", "exit", "card", "roll"].includes(c.scene);
    if (c.scene === "hook" || (headed && this.e.stage === "salon")) {
      this.ribbon(-60, 40, 879, 88, gold);
      this.text(c.scene === "hook" ? "５人のＡＩと無人島" : "感想戦　／　全員の秘密を公開", 386, 83, 49, dark, "center", "Display", 724);
    } else if (headed) {
      const pending = c.scene === "roll" && this.t < landed(drawing(this.replay, c.event));
      this.header(pending ? this.replay.positions[this.e.position - 1].state.board : this.b);
    }
    switch (c.scene) {
      case "title": this.title(); break;
      case "cast": this.table(true); break;
      case "table": this.table(false); break;
      case "board": this.board(); break;
      case "ledger": ledger(this, this.replay.ids, this.stats.totals, c, this.t); break;
      case "polls": polls(this, this.replay.ids, this.stats.ballots, c, this.t); break;
      case "history": trustHistory(this, this.replay, c, this.focus, this.t); break;
      case "roll": case "card": {
        this.rect(0, 153, W, 682, "#021e32df");
        this.compass(341, 489, 258, this.clock, this.look.color + "a0");
        this.avatar(this.focus, 340, 788, 563 + 35 * ease(this.t / .45), this.mood);
        if (c.scene === "roll") drawBag(this, this.focus, drawing(this.replay, c.event), this.t);
        else drawCard(this, this.replay, c, this.t);
        break;
      }
      case "aside": this.aside(); break;
      case "hook": case "duet": this.duet(); break;
      case "vote": this.ballot(); break;
      case "exit": case "action": this.action(); break;
      case "profile": case "interview": this.profile(); break;
      case "rule": this.rule(); break;
      case "day": this.day(); break;
      case "result": case "stats": case "trust": this.summary(); break;
      case "credits": case "ending": this.ending(); break;
      case "harbor": this.harbor(); break;
      case "memento": this.memento(); break;
    }
    if (c.text) this.caption();
    else if (c.scene === "exit" || c.scene === "roll" || c.scene === "vote") this.note();
    if (c.transition && this.t < .34) {
      const x = W * ease(this.t / .34);
      this.shape([x - W * 1.4, 0, x + 200, 0, x - 40, H, x - W * 1.5, H], gold);
      this.shape([x - W * 1.4, 0, x + 155, 0, x - 85, H, x - W * 1.5, H], ink);
    }
    return this.canvas;
  }

  // 音声のない抽選、開票、脱落では、判定に必要な情報を字幕位置で補う。
  note() {
    const b = this.b;
    let title = "", detail = "";
    if (this.c.scene === "roll") {
      const r = drawing(this.replay, this.c.event);
      title = r.action === "fish" ? "釣り" : "伐採";
      detail = r.action === "fish" ? (r.balls.length === 2 ? "釣り竿あり　２つの数字の合計が食料に" :
        "引いた玉の数字が食料に") : "黒玉を引くと追加の木を失い、毒ヘビでマヒ";
    } else if (this.c.scene === "vote") {
      title = "リーダー";
      detail = ja(b.seats[b.leader].id) + "　／　同票のときに選ぶ人";
    } else {
      title = b.day + "日目";
      detail = b.outcome ? "出航判定　／　生存者 " + living(b).length + "人" :
        "残るのは、" + living(b).length + "人。";
    }
    this.rect(0, 836, W, H - 836, dark);
    this.ribbon(100, 883, 349, 96, gold);
    this.text(title, 274, 931, 59, ink, "center", "Display", 307);
    this.text(detail, 493, 931, 57, cream, "left", "Heavy", 1337);
  }

  memento() {
    const c = this.c;
    const zoom = .045 * (.5 - .5 * Math.cos(this.p * Math.PI));
    this.image(c.image!, -W * zoom * .62, -H * zoom * .43, W * (1 + zoom), H * (1 + zoom));
    this.shade(0, 0, W, 245, ["#0316259a", "#02162600"]);
    this.ribbon(-40, 49, 732, 90, ink);
    this.text("会話をもとにしたイメージ", 47, 93, 42, cream, "left", "Heavy", 605);
    this.text(c.title ?? "", 65, 225, 75, gold, "left", "Display", 812, 14);
    this.portrait(this.focus, 229, 613, 271 + 7 * this.level, this.look.color, this.mood);
  }

  backdrop() {
    const { scene } = this.c;
    const night = ["camp", "dusk", "rescue", "vote", "discuss", "individual", "confirm", "tie", "crystal"].includes(this.b.phase);
    const aftermath = this.e.stage === "salon" || ["ending", "result", "stats", "trust", "interview", "credits", "ledger"].includes(scene);
    const storm = this.sky === "storm" && !aftermath;
    const rain = !night && !!this.sky && !aftermath;
    const set = aftermath ? this.b.outcome?.escaped.length ? "voyage" : "sunset"
      : storm ? "storm" : night ? "sunset" : rain ? "rain" : "shore";
    const single = set === "shore" || set === "voyage";
    const h = ["day","title","ending","credits"].includes(scene) ? 1110 : 941;
    const x = .5 + .10 * Math.sin(this.clock * .12);
    this.rect(0, 0, W, H, dark);
    this.image(single ? set : "weather", -6, -4, W + 12, h, 0, single ? 0 : ["rain","sunset","storm"].indexOf(set),
      1, single ? 1 : 3, x);
    this.shade(0, 0, W, 354, ["#00172995", "#07183200"]);
    this.shade(0, 510, W, H - 510, ["#061f3500", "#00192896", dark, dark]);
    if (storm || rain) this.rain(storm ? 135 : 27 * Number(this.sky));
    else {
      for (let i = 0; i < 19; i++) {
        const s = 1 + Math.sin(i * 37 + this.clock * 3);
        this.star((i * 107 + this.clock * 14) % W, 405 + i * 61 % 340 - s * 6, s * 5, "#ffe5a9ba");
      }
    }
  }

  rain(count: number) {
    this.g.beginPath();
    for (let j = 0; j < count; j++) {
      const y = (j * 137.37 + this.clock * (709 + j % 7 * 61)) % 1040;
      const x = (j * 397.21 + 2130 - y * .19) % 2070;
      this.g.moveTo(x, y - 10);
      this.g.lineTo(x - 7, y + 26);
    }
    this.g.strokeStyle = "#cdedff66"; this.g.lineWidth = 2; this.g.stroke();
  }

  header(b: HellapagosBoard) {
    const weather = this.sky === undefined ? "夜明け" : weatherName(this.sky) + (this.sky === "storm" ? "　雨量 2" : "　雨量 " + this.sky);
    this.ribbon(-30, 32, 748, 105, "#051e30f5");
    this.ribbon(-60, 32, 301, 105, gold);
    this.text("DAY", 40, 87, 43, ink, "left", "Digits");
    this.text(String(b.day).padStart(2,"0"), 184, 86, 81, ink, "right", "Digits");
    this.text(weather, 254, 84, 42, cream, "left", "Heavy", 276);
    this.text(living(b).length + "人生存", 598, 86, 35, mint);
    for (const [i, key] of (["water","food","wood","rafts"] as const).entries()) {
      const x = 795 + i * 275;
      this.ribbon(x, 34, 283, 101, "#041d30f4");
      this.item((["bottle","sandwich","wood","rafts"] as const)[i], x + 65, 84, 73);
      this.text(["水","食料","木材","いかだ"][i], x + 149, 85, 32, cream, "center", "Heavy", 96);
      this.text(b[key], x + 223, 85, 61, gold, "center", "Digits", 61);
    }
  }

  caption() {
    const { speaker, source, frames, scene } = this.c;
    const lines = captionLines(this.c);
    const voice = speaker === "NARRATOR" ? null : palette[speaker];
    const secret = source === "privateComment";
    const color = voice?.color ?? gold;
    const narrator = scene === "credits" ? "制作" : "ナレーション";
    const name = voice ? voice.ja + (this.c.second ? " ＆ " + ja(this.c.second.speaker) :
      secret ? " の本音" : source === "review" ? "　個別取材" : "") : narrator;
    this.shade(0, 728, W, 352, ["#01162b00", "#011627f2", "#021826", "#031828"]);
    this.rect(70, 808, 1780, 3, "#cef5f64a");
    const width = this.c.second ? 540 : voice ? secret || source === "review" ? 450 : 315 : 341;
    this.ribbon(73, 765, width, 80, color);
    this.text(name, 73 + width / 2, 804, 44, dark, "center", "Heavy", width - 52);
    if (secret) this.text("仲間には聞こえない声", 563, 804, 35, cream, "left", "Heavy", 640, 6, dark);
    if (scene === "hook") this.text("このあと", 1812, 798, 41, gold, "right", "Heavy", 390, 7);
    else {
      for (let i = 0; i < 17; i++) {
        const height = 8 + 38 * this.level * Math.abs(Math.sin(i * 19 + this.clock * 10));
        this.rect(1670 + i * 10, 791 - height / 2, 5, height, color, 2);
      }
    }
    lines.forEach((line, i) => {
      const y = lines.length === 1 ? 931 : 888 + i * 88;
      const size = this.text(line, W / 2, y + 14 * (1 - ease(this.t / .18)),
        lines.length === 1 ? 77 : 70, secret ? "#fff2cc" : "#fffefa", "center", "Heavy", 1720, 3, dark);
      this.minCaption = Math.min(size, this.minCaption);
    });
    this.rect(70, 1047, 1780 * this.p, 3, color + "bc");
    if (!frames) throw Error("長さのないショット");
  }

  nameTag(id: string, x: number, y: number, on: boolean, status?: string) {
    const { color, ja } = palette[actor(id)];
    this.ribbon(x - 157, y - 37, 314, 74, ink);
    this.ribbon(x - 152, y - 32, 304, 64, on ? color : "#0c3044");
    this.ribbon(x - 151, y - 32, 26, 64, color);
    this.text(ja, x + 4, y, 41, on ? dark : cream, "center", "Heavy", 250);
    if (status) this.text(status, x, y + 65, 34, cream, "center", "Heavy", 320, 8, ink);
  }

  table(intro: boolean) {
    const c = this.c, b = this.b;
    const ids: readonly string[] = intro ? actors : this.replay.ids;
    const title = c.title || phaseName(b);
    if (intro) this.text(c.label ?? "BODOBAKO   /   ASTRA", W/2, 79, 44, gold, "center", "Digits", 1380, 6);
    this.text(title, W/2, intro ? 190 : 219, intro ? 88 : 60, cream, "center", "Display", 1630, 16);
    for (const [i, id] of ids.entries()) {
      const p = intro || this.e.stage === "salon" ? null : b.seats[i];
      const on = c.speaker === actor(id);
      const x = 228 + i * 366;
      const entrance = ease((this.t - i * (intro ? .07 : 0)) / (intro ? .55 : .3));
      const height = (intro ? 395 : on ? (i === 2 ? 372 : 393) : 333) + (on ? this.level * 12 : Math.cos(this.clock * 2 + i) * 3);
      const bottom = 649 + (1 - entrance) * (intro ? 350 : 29);
      const { color, dark: back } = palette[actor(id)];
      if (on) {
        this.circle(x, 464, 194 + this.level * 8, back + "bf", color, 6);
        this.star(x + 145, 320, 26 + this.level * 10, gold);
      }
      this.group(() => {
        if (p?.death) { this.g.filter = "grayscale(100%)"; this.g.globalAlpha = .58; }
        const expression = intro ? "calm" : this.expressions[c.event][id];
        this.avatar(id, x, bottom, height, p?.death ? "sad" : on ? this.mood : expression, on && this.level > .22);
      });
      const status = !p ? undefined : p.death ? "脱落" : [
        b.leader === i ? "リーダー" : "", p?.recoverDay ? "マヒ" : "", "手札 " + this.state.hands[i].length + "枚",
      ].filter(Boolean).join("  ");
      this.nameTag(id, x, 638, on || intro, status);
    }
  }

  board() {
    const img = this.boards.get(this.c.event);
    if (!img) throw Error("ゲーム画面の撮影が必要です " + this.c.event);
    const w = 1868 + 42 * ease(this.p), h = w * img.height / img.width;
    const x = (W - w) / 2;
    this.rect(0, 0, W, 804, ink);
    this.g.drawImage(img, x, 20, w, h);
    if (this.c.title) {
      const y = 329 + 45 * (1 - ease(this.t / .45));
      this.ribbon(452, y - 67, 1016, 132, "#031324df");
      this.text(this.c.title, W / 2, y, 62, gold, "center", "Display", 890);
    }
    const supply = ["水", "食料", "木材", "いかだ"].indexOf(this.c.label ?? "");
    if (supply >= 0) {
      const cx = x + w * (.03 + .235 * (supply + .5));
      const y = 20 + h * .66 - 7 * Math.sin(this.clock * 6);
      this.shape([cx - 34, y - 43, cx + 34, y - 43, cx, y], ink);
      this.shape([cx - 22, y - 38, cx + 22, y - 38, cx, y - 10], gold);
    }
  }

  title() {
    this.shade(0, 0, W, H, ["#031625eb", "#032c4599", "#06263900"], true);
    this.compass(1477, 433, 359, this.clock);
    this.ribbon(-60, 126, 941, 84, gold);
    this.text("ボド箱　／　ヘルパゴス", 91, 167, 48, ink, "left", "Display", 782);
    const x = 87 - 140 * (1 - ease(this.t / .42));
    this.text(this.c.title || "５人のＡＩを", x, 342, 139, cream, "left", "Display", 1140, 20);
    this.text(this.c.detail || "無人島へ。", x, 543, 181, gold, "left", "Display", 1142, 22);
    this.text(this.c.label || "ASTRA    /    SURVIVAL  LOG     01", 102, 700, 48, cream, "left", "Digits", 1050);
    for (const [i, id] of actors.entries()) {
      const x = 1465 + [-198,198, -179,191,0][i];
      const y = [418,409,720,705,606][i] + 28 * (1 - ease((this.t - i * .035) / .5));
      this.avatar(id, x, y, i === 4 ? 390 : 340, i === 1 ? "worried" : i === 2 ? "happy" : i === 4 ? "surprised" : "calm");
    }
  }

  aside() {
    const { color, dark: accent } = this.look;
    this.shape([0, 154, W, 154, W, 839, 0, 839], "#041329e6");
    this.shape([0, 154, 805, 154, 621, 840, 0, 840], accent + "ce");
    this.compass(369, 480, 296, this.clock);
    this.avatar(this.focus, 362, 808, 641 + this.level * 8, this.mood, this.speaking);
    this.text("PRIVATE", 841, 217, 49, color, "left", "Digits");
    if (this.c.echo) {
      const e = this.replay.timeline[this.c.echo.event];
      const day = this.replay.positions[e.position].state.board.day;
      this.text(day + "日目　仲間に伝えた言葉", 1065, 216, 41, cream, "left");
      this.rect(815, 279, 1026, 222, cream, 24);
      const quote = "「" + this.c.echo.text + "」";
      const lines = subtitleLines(quote, 16);
      lines.forEach((line, n) => {
        this.text(line, 1326, lines[1] ? 350 + n * 81 : 389, 58, dark, "center", "Heavy", 958);
      });
    } else this.hand();
    const trust = this.e.trust[this.focus] ?? {};
    this.text("この時点の信頼度", 821, 569, 38, color, "left");
    for (const [i, id] of this.replay.ids.filter(id => id !== this.focus).entries()) {
      const x = 821 + 252 * i;
      this.text(ja(id), x, 642, 33, cream, "left", "Heavy", 159);
      this.text(trust[id] ?? "—", x + 213, 641, 47, gold, "right", "Digits");
      this.rect(x, 693, 213, 12, "#2c4154", 6);
      if (trust[id]) this.rect(x, 693, 2.13 * trust[id] * ease(this.t / .58), 12, palette[actor(id)].color, 6);
    }
  }

  hand() {
    const color = this.look.color;
    const cards = this.state.hands[this.replay.ids.indexOf(this.focus)];
    this.text(this.look.ja + "の手札　" + cards.length + "枚", 1065, 216, 41, cream, "left");
    const kinds = [...new Set(cards.map(c => c.kind))];
    const n = Math.min(kinds.length, 6);
    const w = Math.min(219, 1070 / Math.max(n, 1));
    for (const [i, kind] of kinds.slice(0, 6).entries()) {
      const x = 814 + i * w, y = 279 + 38 * (1 - pop((this.t - i * .04) / .4));
      this.rect(x, y, w - 13, 221, cream, 18, color, 4);
      const count = cards.filter(c => c.kind === kind).length;
      const name = kind === "venom" ? "解毒剤" : kind === "pendulum" ? "振り子" : hellapagosCards[kind].name;
      const lines = name.length > 6 ? subtitleLines(name, 5) : [name];
      this.item(kind, x + (w - 13) / 2, y + (lines[1] ? 73 : 86), lines[1] ? 126 : 146);
      if (count > 1) {
        this.rect(x + w - 87, y - 6, 81, 50, color, 13);
        this.text("×" + count, x + w - 47, y + 18, 39, dark, "center", "Heavy", 75);
      }
      lines.forEach((line, k) => this.text(line, x + (w - 13) / 2, y + (lines[1] ? 157 + k * 38 : 181),
        34, ink, "center", "Heavy", w - 21));
    }
    if (kinds.length > n) this.text("ほか" + kinds.slice(n).length + "種類", 1825, 540, 29, cream, "right");
    if (!n) this.text("手札なし", 1260, 388, 66, cream);
  }

  duet() {
    const { partner, title, detail } = this.c;
    if (this.c.second) {
      this.rect(0, 149, W, 653, "#031e33b3");
      for (const [i, id] of [this.focus, this.c.second.speaker].entries()) {
        const look = palette[actor(id)], x = i ? 1484 : 436;
        this.circle(x, 468, 291, look.dark + "c9", look.color, 6);
        this.avatar(id, x, 773, 616 + this.level * 10, this.mood, this.level > .22);
        this.nameTag(id, x, 702, true);
      }
      this.text(title ?? "同時に発言", W / 2, 413, 80, gold, "center", "Display", 437, 12);
      this.text(detail ?? "", W / 2, 527, 47, cream, "center", "Heavy", 431, 8);
      return;
    }
    const single = !partner;
    this.shade(0, 137, W, 700, ["#031727aa", "#00102016", "#03172799"], true);
    if (partner) {
      const right = palette[actor(partner)];
      this.circle(1470, 520, 252, right.dark + "a6", right.color, 4);
      this.avatar(partner, 1470, 770, 526, this.expressions[this.c.event][partner]);
      this.nameTag(partner, 1480, 686, false);
    }
    this.circle(445, 480, 308, this.look.dark + "cb", this.look.color, 6);
    this.avatar(this.focus, 439, 803, 645 + this.level * 9, this.mood, this.speaking);
    const x = single ? 1290 : 972;
    const max = single ? 1052 : 530;
    this.text(title || phaseName(this.b), x, 414, 82, gold, "center", "Display", max, 17);
    this.text(detail || "", x, 535, 53, cream, "center", "Heavy", max, 12);
  }

  action() {
    const c = this.c, m = this.e.move;
    const a = m?.type === "act" ? m.action : null;
    const exit = c.scene === "exit";
    this.rect(0, 153, W, 672, "#021926a6");
    if (a) {
      const n = ["fish", "water", "chop", "search"].indexOf(a);
      this.group(() => {
        this.shape([688, 170, W, 170, W, 770, 534, 770], "#032e38");
        this.g.clip();
        this.image("actions", 508, 161, 1440, 638, n % 2, Math.floor(n / 2), 2, 2);
        this.shade(532, 162, 1388, 615, ["#011a3199", "#011a3100", "#001825ee"]);
      });
    }
    if (exit) this.shade(0, 154, W, 663, ["#201023e8", "#400e14af", "#1d0717ef"], true);
    this.compass(375, 493, 274, this.clock, this.look.color + "9f");
    this.group(() => {
      if (exit) this.g.filter = "grayscale(" + Math.round(100 * ease(this.t / 1.4)) + "%)";
      this.avatar(this.focus, 375, 805, 598 + 31 * ease(this.t / .5), exit ? "worried" : this.mood);
    });
    const x = 1250;
    this.ribbon(772, 242, 490, 78, this.look.color);
    this.text(this.look.ja, 1017, 280, 48, dark, "center", "Heavy", 440);
    this.text(c.title ?? (exit ? "脱落" : a ? actionNames[a] : "カード使用"), x, 472, 109, cream, "center", "Display", 1114, 19);
    this.text(c.detail ?? "", x, 638, 78 + 12 * pop(this.t / .45), gold, "center", "Display", 1110, 16);
    if (m?.type === "use" && this.e.position) {
      const hands = this.replay.positions[this.e.position - 1].state.hands[this.replay.ids.indexOf(this.e.id!)];
      const card = hands.find(card => card.key === m.key);
      if (card) this.item(card.kind, 1595, 286, 185);
    }
  }

  ballot() {
    const b = this.b, ids = this.replay.ids, ballot = b.ballot;
    const entries = Object.entries(ballot?.revealed ?? {});
    this.rect(0, 152, W, 668, "#1d1226de");
    this.text(this.c.title ?? (entries.length ? "開票" : "秘密投票"), 424, 351, 102, gold, "center", "Display", 717);
    this.text(this.c.detail ?? "第" + b.round + "回", 422, 490, 56, cream, "center", "Heavy", 731);

    const scores = ids.map(() => 0);
    const show = this.c.label === "一斉開票" ? Math.min(entries.length, Math.floor(this.t * votesPerSecond) + 1) : entries.length;
    if (b.nominee !== null && show === entries.length)
      this.text("指名先　" + ja(ids[b.nominee]), 418, 624, 57, "#ff9b85", "center", "Heavy", 717);
    entries.slice(0, show).forEach(([from, to]) => { scores[to] += +from === ballot?.double ? 2 : 1; });
    const voters = entries.length ? entries.map(([i]) => +i) : ballot?.voters ?? living(b);
    for (const [i, seat] of voters.entries()) {
      const y = 243 + i * 105;
      const from = ids[seat], to = entries[i]?.[1];
      this.rect(842, y - 46, 990, 90, "#ffffff14", 16);
      this.portrait(from, 901, y, 77, palette[actor(from)].color);
      this.text(ja(from), 972, y, 43, cream, "left", "Heavy", 236);
      this.text("→", 1251, y, 54, mint);
      if (i < show) {
        this.portrait(ids[to], 1364, y, 77, palette[actor(ids[to])].color);
        this.text(ja(ids[to]), 1425, y, 43, palette[actor(ids[to])].color, "left", "Heavy", 240);
        this.text(+seat === ballot?.double ? "2 票" : "1 票", 1754, y, 36, gold);
      } else this.text("？", 1551, y, 48, cream);
    }
    if (entries.length && voters.length < 5 && show === entries.length)
      this.text(scores.map((s, i) => s ? ja(ids[i]) + " " + s + "票" : "").filter(Boolean).join("　"),
        1332, 697, 37, gold, "center", "Heavy", 987);
  }

  profile() {
    const c = this.c;
    const interview = c.scene === "interview";
    this.shade(0, 0, W, H, [this.look.dark + "ec", "#071b30ce", "#05263894"], true);
    this.compass(510, 461, 395, this.clock, this.look.color + "90");
    this.avatar(this.focus, 477, 889, 781 + this.level * 11, this.mood, this.speaking);
    this.ribbon(936, 157, 728, 78, this.look.color);
    this.text(interview ? "個別インタビュー" : c.label ?? "漂流者", 1302, 195, 44, dark, "center", "Heavy", 683);
    this.text(actor(this.focus), 969, 309, 69, this.look.color, "left", "Digits");
    this.text(this.look.ja, 948, 449, 145, cream, "left", "Display", 887, 9, dark);
    this.text(c.title ?? "", 961, 619, 72, gold, "left", "Display", 880);
    this.text(c.detail ?? "", 964, 713, 39, cream, "left", "Heavy", 875);
  }

  rule() {
    const c = this.c;
    this.rect(0, 0, W, H, "#022639a9");
    this.ribbon(-60, 54, 589, 78, gold);
    this.text(c.label || "ヘルパゴスの遊び方", 254, 92, 37, ink, "center", "Display", 452);
    this.text(c.title ?? "島を脱出せよ", 939, 233, 90, cream, "center", "Display", 1680, 10);
    if (c.rule === "action") {
      ["釣り", "水汲み", "伐採", "船あさり"].forEach((label, i) => {
        const x = 106 + 435 * i, y = 363 + 38 * (1 - ease((this.t - i * .055) / .45));
        this.rect(x - 5, y - 5, 410, 270, cream, 7);
        this.image("actions", x, y, 400, 183, i % 2, Math.floor(i / 2), 2, 2);
        this.text(label, x + 200, y + 224, 50, ink, "center", "Heavy");
      });
    } else if (c.rule === "goal" || c.rule === "ration" || c.rule === "wood") {
      const list = c.rule === "goal" ? (["bottle", "sandwich", "rafts"] as const) :
        c.rule === "wood" ? (["wood", "rafts"] as const) : (["bottle", "sandwich"] as const);
      list.forEach((k, i) => {
        const x = 960 - 278 * (list.length - 1) + 556 * i;
        this.circle(x, 446, 114, gold);
        this.item(k, x, 446, 218);
        this.text(c.items?.[i] || ({ bottle: "水", sandwich: "食料", wood: "木材", rafts: "いかだ" })[k],
          x, 610, 50, cream, "center", "Heavy", 525, 8);
        if (i) this.text(c.rule === "wood" ? "→" : "＋", x - 278, 451, 93, gold);
      });
    } else {
      if (c.rule === "storm") this.image("weather", 322, 322, 1276, 298, 0, 2, 1, 3);
      else if (c.rule === "ballot") {
        this.portrait(this.replay.ids[0], 564, 462, 245, mint);
        this.text("？", 957, 466, 170, gold, "center", "Display");
        this.portrait(this.replay.ids[1], 1340, 462, 245, gold);
      } else (c.items ?? []).forEach((t, i) => this.text(t, 960, 356 + i * 103, 61, cream, "center", "Heavy", 1580, 7));
    }
    this.text(c.detail ?? "", 960, 700, 55, gold, "center", "Heavy", 1680, 10);
  }

  day() {
    const sky = this.sky;
    this.shade(0, 0, W, H, ["#031525e0", "#0315257b", "#041d3a00"], true);
    this.compass(429, 413, 322, this.clock);
    this.text("DAY", 421, 233, 102, gold, "center", "Digits");
    this.text(String(this.b.day).padStart(2, "0"), 424, 475 + 42 * (1 - ease(this.t / .45)), 453, cream, "center", "Digits");
    this.text(this.c.title ?? (sky === undefined ? "夜明け" : weatherName(sky)), 893, 343, 142, cream, "left", "Display", 936, 16);
    this.ribbon(883, 484, 873, 108, gold);
    this.text(this.c.detail ?? ("雨量 " + (sky === "storm" ? 2 : sky ?? "？") + "　" + living(this.b).length + "人生存"),
      1316, 537, 57, ink, "center", "Heavy", 762);
    this.text("リーダー　" + ja(this.b.seats[this.b.leader].id), 912, 659, 48, cream, "left", "Heavy", 866, 9);
  }

  summary() {
    const c = this.c, ids = this.replay.ids, b = this.b;
    this.rect(0, 0, W, H, "#032333ce");
    this.text(c.title || "漂流の記録", 105, 111, 73, cream, "left", "Display", 1510, 7);
    this.text(c.detail ?? "", 117, 213, 40, gold, "left", "Heavy", 1670);
    for (const [i, id] of ids.entries()) {
      const y = 311 + i * 96;
      const { color } = palette[actor(id)];
      this.rect(97, y - 43, 1720, 86, i % 2 ? "#e8f5fb23" : "#031b2c8a", 16);
      this.portrait(id, 164, y, 82, color, b.seats[i].death ? "worried" : "calm");
      this.text(ja(id), 234, y, 44, color, "left", "Heavy", 267);
      const dead = b.seats[i].death;
      const status = b.outcome?.escaped.includes(i) ? "生還" : dead ? dead.day + "日目　" + dead.reason + "で脱落" : "出航できず";
      const trust = this.e.trust[id] ?? {};
      const values = ids.filter(k => k !== id && trust[k] !== undefined).map(k => ja(k) + " " + trust[k]).join("　");
      this.text(c.items?.[i] ?? (c.scene === "trust" ? values || "記録なし" : status),
        563, y, 45, cream, "left", "Heavy", 1199);
    }
  }

  ending() {
    this.shade(0, 0, W, H, ["#001a2bea", "#03232c8c", "#02263230"], true);
    this.text(this.c.label ?? "BODOBAKO   /   HELLAPAGOS", 106, 144, 56, mint, "left", "Digits", 1257);
    this.text(this.c.title || "漂流の記録", 91, 321, 115, cream, "left", "Display", 1711, 14);
    this.text(this.c.detail ?? "", 108, 487, 65, gold, "left", "Heavy", 1690, 9);
    (this.c.items ?? []).forEach((s, i) => this.text(display(s), 118, 584 + i * 67, 42, cream, "left", "Heavy", 1639, 7));
  }

  // 感想戦で語られた港のイメージ。五つのグラスの縁の反射を順に光らせる。
  harbor() {
    const zoom = this.c.text ? 1 : 1 + .042 * (1 - Math.cos(this.p * Math.PI)) / 2;
    this.g.save();
    this.g.translate(W / 2, 641);
    this.g.scale(zoom, zoom);
    this.g.translate(-W / 2, -641);
    this.image("HARBOR", 0, 0, W, H);
    for (const [i, [x, y]] of [[364,523], [694,503], [1047,503], [1397,510], [1748,532]].entries()) {
      const glow = Math.max(0, Math.sin((this.t - .19 * i) * 3.6)) ** 5;
      this.star(x, y, (i === 2 ? 28 : 23) * glow, "#fffbda");
    }
    this.g.restore();
    if (this.c.title) {
      this.shade(0, 0, W, 362, ["#021926d6", "#02192692", "#02192600"]);
      this.text(this.c.title, W / 2, 139, 80, cream, "center", "Display", 1634, 9);
      this.text(this.c.detail ?? "", W / 2, 248, 44, cream, "center", "Heavy", 1570, 8);
    }
    if (!this.c.text) {
      const remaining = this.c.frames / fps - this.t;
      if (remaining < .85) this.rect(0, 0, W, H, "rgba(1,9,14," + (1 - remaining / .85) + ")");
    }
  }
}
