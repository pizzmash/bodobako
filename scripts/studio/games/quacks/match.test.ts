import { test } from "node:test";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { Match, verify, type RecordFile } from "./match.js";
import { game, q, type Cast } from "./game.js";
import { packet } from "./packet.js";
import { summarize, visible, writeReplay } from "./replay.js";
import {
  draft,
  framesFor,
  inShop,
  known,
  landings,
  previousMove,
  ratMarks,
  loadProduction,
  validate,
  type Clip,
  type Shot,
} from "./film/script.js";
import { capture, frameData } from "./film/capture.js";
import { readPieces } from "./film/pieces.js";
import { inspectStory } from "./film/audit.js";
import { segmentSeconds, selectClips } from "./film/export.js";
import { split } from "./film/ink.js";
import { bagFlight } from "./film/paint.js";
import { reading, stamp } from "./film/speech.js";
import { poster, roundTables, ruleLinks, watch } from "./film/watch.js";

function fixture(n = 4, seed = 1) {
  const cast: Cast = Object.fromEntries([..."WXYZ"].slice(0, n).map((id) => [id, { name: id, profile: "個別" + id }]));
  const draw = { epoch: 500, seed: seed.toString(16).padStart(64, "0"), entrants: Object.keys(cast) };
  const record: RecordFile = {
    format: 1,
    game: "quacks",
    version: "testing",
    model: "dummy",
    effort: "test",
    cast,
    draw,
    entries: [],
  };
  return new Match(record);
}
function reply(m: Match, id: string, action?: string) {
  const { turn } = m.offer(id);
  m.submit(id, turn, { ...(action ? { action } : {}), say: id + "のコメント" + m.turn });
}
function ready(m: Match) {
  for (const id of m.table.ids) reply(m, id);
  reply(m, m.waitingFor[0], "start");
}
function play(m: Match) {
  const id = m.waitingFor[0];
  const { view: v } = m.offer(id);
  const p = v.seats.find((s) => s.id === id)!;
  const prompt = v.prompt!;
  const keys = prompt.options.map((o) => o.key);
  let a = keys[0];
  if (prompt.kind === "buy") {
    const order: q.Chip[] = [];
    for (const t of ["青2", "黄1", "紫1", "赤1", "青1", "緑1", "橙1"] as const) {
      if (!q.purchaseBlock(v.board, p, order, t)) order.push(t);
    }
    a = ["buy", ...order].join(" ");
  } else if (keys.includes("draw") && keys.includes("stop") && p.white >= 6)
    a = keys.includes("bottle") ? "bottle" : "stop";
  else if (prompt.kind === "retry") a = "restart";
  else if (prompt.kind === "rights") a = v.board.round >= 7 ? "D" : "E";
  else if (prompt.kind === "place") a = keys.at(-1)!;
  else if (prompt.kind === "fortune" && keys.includes("remove")) a = "remove";
  reply(m, id, a);
}

test("卓からは本人の設定と選択だけを返し、乱数や他人の発言を送らない", () => {
  const m = fixture();
  const { ids } = m.table;
  const first = packet(m, ids[0]);
  const s = JSON.stringify(first);
  for (const id of ids.slice(1)) assert.ok(!s.includes("個別" + id));
  assert.ok(!s.includes(m.record.draw.seed));
  const turn = m.offer(ids[0]).turn;
  assert.throws(() => m.submit(ids[0], turn, { action: "start", say: "a" }));
  reply(m, ids[0]);
  assert.throws(() => m.submit(ids[0], turn, { say: "重複" }));
  for (const id of ids.slice(1)) reply(m, id);
  const id = m.waitingFor[0];
  const t = m.offer(id).turn;
  assert.throws(() => m.submit(id, t, { action: "start", say: "指定", settings: {} }));
  assert.throws(() => m.submit(id, t, { action: "draw", say: "先に引く" }));
  reply(m, id, "start");
  assert.deepEqual(m.state.board.settings, q.defaults);
});

test("通常調合で他席が動いても提示時点を維持。途中検算と再開で判断は変わらない", () => {
  const m = fixture();
  ready(m);
  while (m.state.board.phase !== "brew") play(m);
  const [a, b] = m.waitingFor;
  const saved = packet(m, b);
  const t = m.offer(a).turn;
  reply(m, a, "draw");
  assert.throws(() => m.submit(a, t, { action: "draw", say: "二度押し" }));
  assert.deepEqual(packet(m, b), saved);
  const restored = verify(JSON.parse(JSON.stringify(m.record)));
  assert.deepEqual(packet(restored, b), saved);
  reply(m, b, "draw");
  reply(restored, b, "draw");
  assert.deepEqual(m.state, restored.state);
  assert.ok(m.record.entries.at(-1)!.seen < m.positions.length - 2);
  const fake = structuredClone(m.record);
  fake.entries[1].say = "後付け";
  assert.throws(() => verify(fake), /一致/);
});

test("全9回、同時公開、取材前後の公開範囲、各席の袋と得点、HTMLの分離", () => {
  const cards = new Set<number>();
  for (let seed = 1; seed <= 16; seed++) {
    const m = fixture(2 + (seed % 3), seed);
    ready(m);
    while (m.stage === "play") {
      assert.ok(m.turn < 1300);
      const actor = m.waitingFor[0];
      const current = m.offer(actor);
      const signal = current.view.prompt?.kind === "signal" && m.waitingFor.length > 1;
      const before = m.state.board.events;
      const next = m.waitingFor[1];
      const payload = JSON.stringify(packet(m, actor));
      assert.ok(!payload.includes(m.record.draw.seed));
      assert.ok(!payload.includes("のコメント"));
      play(m);
      if (signal) {
        assert.deepEqual(m.state.board.events, before);
        assert.equal(game.getPlayerView(m.state, next).submitted, null);
      }
    }
    assert.equal(m.stage, "interview");
    const [a, b] = m.waitingFor;
    reply(m, a);
    assert.ok(!JSON.stringify(packet(m, b)).includes(a + "のコメント"));
    for (const id of m.waitingFor) reply(m, id);
    assert.ok(JSON.stringify(packet(m, b)).includes(a + "のコメント"));
    for (const id of m.waitingFor) reply(m, id);
    assert.equal(m.stage, "done");
    assert.deepEqual(verify(JSON.parse(JSON.stringify(m.record))).state, m.state);
    const stats = summarize(m);
    assert.equal(stats.length, 9);
    for (const s of stats) cards.add(s.card);
    assert.ok(visible(m, "").every((x) => !x.mine));
    assert.ok(
      visible(m, a)
        .filter((x) => x.mine)
        .every((x) => !x.mine!.includes(b + "のコメント")),
    );
    if (seed === 2) {
      const root = mkdtempSync(join(tmpdir(), "quacks-"));
      try {
        writeReplay(m, root);
        const file = (id: string) => readFileSync(join(root, id + ".html"), "utf8");
        assert.doesNotMatch(file("spectator"), /のコメント|取材/);
        assert.ok(file("editor").includes(b + "のコメント"));
        assert.ok(!file(a).includes(b + "のコメント"));
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  }
  assert.equal(cards.size, 24);
});

function productionFixture(tmp: string) {
  const m = fixture(4, 2);
  ready(m);
  while (m.stage === "play") play(m);
  for (const id of m.waitingFor) reply(m, id);
  for (const id of m.waitingFor) reply(m, id);
  draft(m, tmp);
  const p = loadProduction(m, tmp);
  const frames = p.edit.shots.map((s, i) => ({
    ...s,
    start: i * 60,
    frames: 60,
    lead: 6,
    amplitude: Array(35).fill(0.4),
    music: "none" as const,
    audio: "",
  }));
  return { m, p, frames };
}

test("撮影時の席、判断前の盤面、発言の引用、注文、締めの時点を記録で制限", () => {
  const tmp = mkdtempSync(join(tmpdir(), "quacks-film-"));
  try {
    const { m, p, frames } = productionFixture(tmp);
    assert.throws(() => draft(m, tmp), /上書き/);
    const stats = inspectStory(p, frames);
    assert(!stats.warnings.some((s) => s.startsWith("冒頭")));
    assert(stats.warnings.includes("判定マスの勝利点"));
    assert(!stats.warnings.includes("判定マスの予算"));
    assert(
      inspectStory(
        p,
        frames.filter((c) => c.lens !== "award"),
      ).warnings.includes("判定マスの予算"),
    );
    const incomplete = inspectStory(
      p,
      frames.filter((c) => c.round > 0),
    );
    assert(incomplete.warnings.includes("冒頭の勝利条件"));
    assert(incomplete.warnings.includes("冒頭の1回の流れ"));
    assert(incomplete.warnings.includes("冒頭の白とバースト"));
    const shots = frames.flatMap((c) => framesFor(p, c));
    assert(shots.some((s) => "board" in s));
    assert(shots.some((s) => "seat" in s));
    assert.equal(frames.filter((c) => c.lens === "pour").length, 9);
    assert(frames.some((c) => c.view === "market"));
    assert(frames.some((c) => c.view === "order"));
    const html = roundTables(p, frames);
    assert.equal(html.match(/<article>/g)?.length, 4 * 9);
    assert.equal(html.match(/評価換算/g)?.length, 4);
    assert.ok(!html.includes(m.record.draw.seed));
    assert.ok(!html.includes("個別"));
    assert.equal(
      roundTables(
        p,
        frames.filter((c) => c.scene !== "bags"),
      ),
      "",
    );
    assert.equal(stats.result.length, 4);
    assert(stats.warnings.includes("判断時の一言 " + m.table.ids[0]));
    const test = selectClips(frames, "2-3,8");
    assert.deepEqual(
      test.map((c) => c.start),
      [0, 60, 120],
    );
    assert.throws(() => selectClips(frames, "9-2"), /範囲/);
    const entries = m.record.entries,
      quote = entries.findIndex((e) => e.action === "draw");
    const entry = entries[quote],
      seat = m.table.ids.indexOf(entry.id);
    const s: Shot = {
      scene: "pot",
      at: entry.seen,
      round: 1,
      title: "鍋を見る",
      seat,
      quote,
      text: entry.say,
      risk: true,
    };
    p.edit.shots = [s];
    validate(p);
    assert.equal(known(m, seat, s.at).bad, 0);
    s.text += "後付け";
    assert.throws(() => validate(p), /本人/);
    s.text = entry.say;
    s.seat = (seat + 1) % 4;
    assert.throws(() => validate(p), /本人/);
    s.seat = seat;
    s.at = entry.position;
    assert.throws(() => validate(p), /本人/);
    s.at = entry.seen;
    const buy = entries.find((e) => e.move?.type === "buy" && e.move.items.length > 0)!;
    assert(buy.move?.type === "buy");
    const shop: Shot = {
      scene: "shop",
      at: buy.seen,
      seat: m.table.ids.indexOf(buy.id),
      round: buy.move.round,
      title: "買い物",
      text: "材料を選ぶ",
      key: buy.move.items.join(" "),
    };
    p.edit.shots = [shop];
    validate(p);
    assert.deepEqual(framesFor(p, shop), []);
    assert.deepEqual(framesFor(p, { ...shop, scene: "dialog" }), []);
    assert.deepEqual(framesFor(p, s), []);
    p.edit.shots = [{ ...s, figures: [{ art: "白3" }] }];
    assert.throws(() => validate(p), /袋の内訳/);
    for (const view of ["spiral", "pot", "spot"] as const) {
      assert.deepEqual(framesFor(p, { ...s, risk: false, view }), [{ at: s.at, seat }]);
      p.edit.shots = [{ ...shop, view }];
      assert.throws(() => validate(p), /鍋の本人/);
    }
    p.edit.shots = [{ ...shop, figures: [{ art: "未登録の材料" }] }];
    assert.throws(() => validate(p), /図解/);
    p.edit.shots = [{ ...s, risk: false, view: "into" }];
    assert.throws(() => validate(p), /袋に入れる材料/);
    p.edit.shots = [{ ...s, risk: false, figures: [{ art: "bag" }, { art: "白3" }], reveal: [0.7, 0.3] }];
    assert.throws(() => validate(p), /登場順/);
    p.edit.shots = [shop];
    shop.key = "白1";
    assert.throws(() => validate(p), /注文/);
    p.edit.shots = [{ ...s, quote: undefined, risk: false, scene: "ledger", at: p.stats[0].start }];
    assert.throws(() => validate(p), /集計位置/);
    p.edit.shots = [{ ...s, quote: undefined, risk: false, scene: "result" }];
    assert.throws(() => validate(p), /終局前/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
test("初見用の解説から勝ち方、毎回の流れ、白、バーストを別々に頭出しする", () => {
  const intro: Clip = {
    scene: "lesson",
    at: 0,
    start: 12,
    round: 0,
    frames: 60,
    music: "none",
    audio: "",
    lead: 5,
    amplitude: [],
    title: "目的",
    text: "9回の勝利点が一番多ければ優勝です。",
  };
  const guides = ruleLinks([
    intro,
    {
      ...intro,
      start: 72,
      text: "引いて、点をもらい、買う",
      figures: [{ art: "bag" }, { art: "star" }, { art: "basket" }],
    },
    { ...intro, start: 132, text: "白の数字を数えます。", figures: [{ art: "白1" }] },
    { ...intro, start: 192, text: "安全なら両方。", figures: [{ art: "star" }, { art: "wallet" }], tone: "safe" },
    { ...intro, start: 252, round: 1, scene: "pot", text: "バーストの一例です。" },
  ]);
  assert.deepEqual(
    guides.map((g) => g.start),
    [12, 72, 132, 192],
  );
});
test("ルール早見は解説の開始位置から再生し、同じ本の繰り返しや判断中のコメントを使わない", () => {
  const scene: Clip = {
    scene: "pot",
    at: 1,
    start: 10,
    round: 1,
    frames: 48,
    music: "none",
    audio: "",
    lead: 5,
    amplitude: [],
    title: "白の上限",
    text: "白が7を超えるとバーストです。",
  };
  const book: Clip = {
    ...scene,
    scene: "book",
    start: 250,
    key: "赤",
    title: "赤の本",
    note: "カボチャ",
    detail: "1〜2枚|追加1歩",
  };
  const items = ruleLinks([{ ...scene, quote: 2 }, { ...scene, start: 70 }, book, { ...book, start: 400 }]);
  assert.deepEqual(
    items.map((e) => e.start),
    [70, 250],
  );
  assert.equal(items[1].hint, "カボチャ。1〜2枚 追加1歩");
});

test("買った材料は移動中も見出しの領域を避けて袋に入る", () => {
  for (let k = 0; k <= 200; k++) {
    const { y, side } = bagFlight(k / 200);
    assert.ok(y - side / 2 > 250, "見出しと重なる");
    assert.ok(y + side / 2 < 700, "下の説明と重なる");
  }
  assert.equal(bagFlight(0).alpha, 1);
  assert.equal(bagFlight(1).alpha, 0);
});
test("長編でカットの端数を積み上げても字幕と映像の開始時刻がずれない", () => {
  let start = 0,
    micros = 0;
  for (let i = 0; i < 300; i++) {
    const frames = 128 + (i % 7);
    micros += Math.round(Number(segmentSeconds({ start, frames })) * 1e6);
    start += frames;
    assert.equal(micros, Math.round((start * 1e6) / 30));
  }
});
test("字幕の時刻、句読点、白と歩数を区別する", () => {
  assert.equal(stamp(1825), "00:01:00,833");
  assert.equal(reading("白2で2歩、雫が1歩。"), "白のにでニホ、しずくがいっぽ。");
  assert.equal(reading("黄色と黄２。空の薬ビン。"), "きいろときいろのに。カラのくすりびん。");
  assert.equal(reading("白1枚"), "白1枚");
  assert.equal(reading("11分の1と1/11。残り11分の試合"), "11ブンノ1と11ブンノ1。残り11分の試合");
  const words = split(
    "シーは、判定マスの印を確認。印があればルビーをもらえます。こちらもバーストは関係ありません。",
    27 * 54,
    (t) => t.length * 54,
  );
  assert.ok(words.some((line) => line.includes("もらえます")));
  assert.deepEqual(
    split("もう一枚。引きますか？", 6, (t) => t.length),
    ["もう一枚。", "引きますか？"],
  );
});

test("表紙は録画や勝敗を参照せずフルHDのJPEGで作れる", async () => {
  const data = poster(createCanvas(240, 240));
  assert.deepEqual([...data.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  const image = await loadImage(data);
  assert.deepEqual([image.width, image.height], [1920, 1080]);
});

test("スマホの表紙は鍋の再生ボタンだけを見せ、本編と章のどちらからも再生できる", async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "quacks-watch-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const { m, p, frames } = productionFixture(tmp);
  watch(p, frames, tmp);
  assert.ok(!readFileSync(join(tmp, "watch.html"), "utf8").includes(m.record.draw.seed));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  page.setDefaultTimeout(4500);
  // 映像ファイルがなくても、再生を要求した時刻と操作バーの状態を検査できる。
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function () {
      this.dataset.playTime = String(this.currentTime);
    };
  });
  const start = page.getByRole("button", { name: "本編を再生" });
  const video = page.locator("video");
  for (const fromChapter of [false, true]) {
    await page.goto(pathToFileURL(join(tmp, "watch.html")).href);
    assert.ok(await start.isVisible());
    assert.equal(await video.getAttribute("controls"), null);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    let time = "0";
    if (fromChapter) {
      await page.getByRole("button", { name: "章から見る" }).tap();
      const target = page.locator("#toc button").nth(1);
      time = (await target.getAttribute("data-start"))!;
      assert.ok(Number(time) > 0);
      await target.tap();
    } else await start.tap();
    assert.equal(await video.getAttribute("data-play-time"), time);
    assert.notEqual(await video.getAttribute("controls"), null);
    assert.ok(await start.isHidden());
    assert.ok(await page.locator("#toc").isHidden());
  }
});

test("章へ移動して再生時刻が止まったときだけ、その時刻から一度開き直す", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "quacks-seek-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { p, frames } = productionFixture(dir);
  watch(p, frames, dir);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.clock.install();
  await page.goto(pathToFileURL(join(dir, "watch.html")).href);
  const video = page.locator("video");
  // 再生要求が成功しても、ブラウザの時刻が移動先で止まるケースを再現する。
  await video.evaluate((v: HTMLVideoElement) => {
    Object.defineProperties(v, {
      paused: { value: true, writable: true },
      currentTime: { value: 0, writable: true },
      error: { value: null },
    });
    v.play = async () => {
      Object.assign(v, { paused: false });
      v.dataset.starts = String(Number(v.dataset.starts ?? 0) + 1);
    };
    v.pause = () => Object.assign(v, { paused: true });
  });
  const seek = async () => {
    await page.getByRole("button", { name: "章から見る" }).click();
    const item = page.locator("#toc button").nth(1);
    const time = await item.getAttribute("data-start");
    await item.click();
    return time;
  };
  await seek();
  await video.evaluate((v: HTMLVideoElement) => v.pause());
  await page.clock.fastForward(3000);
  assert.equal(await video.getAttribute("src"), "film/movie.mp4");
  await seek();
  await video.evaluate((v: HTMLVideoElement) => (v.currentTime += 0.25));
  await page.clock.fastForward(3000);
  assert.equal(await video.getAttribute("src"), "film/movie.mp4");
  const time = await seek();
  await page.clock.fastForward(3000);
  assert.equal(await video.getAttribute("src"), "film/movie.mp4#t=" + time);
  await page.clock.fastForward(3000);
  assert.equal(await video.getAttribute("data-starts"), "4");
});

test("鍋の着地前後、複数回の効果音、値段表と注文は同じ局面を参照する", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "quacks-story-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { m, p, frames } = productionFixture(dir);
  const draw = frames.find((c) => c.lens === "pour")!;
  const seat = draw.seat!;
  const before = previousMove(m, seat, draw.at);
  assert(q.end(m.positions[before].seats[seat]) < q.end(m.positions[draw.at].seats[seat]));
  assert.deepEqual(framesFor(p, draw), [
    { seat, at: before },
    { seat, at: draw.at },
  ]);
  assert.throws(() => previousMove(m, seat, before), /材料/);
  assert.deepEqual(landings({ ...draw, lead: 6, amplitude: new Array(120), trail: [before], atSound: 0.6 }), [42, 102]);
  const first = frames.find((c) => c.view === "market")!;
  const state = m.positions[first.at],
    player = state.seats[first.seat!];
  const menu = inShop(state.board, player);
  assert.equal(menu.length, 11);
  assert.equal(
    menu.some((c) => ["白", "黄", "紫"].includes(q.color(c.chip))),
    false,
  );
  assert.deepEqual(
    menu.filter((c) => q.value(c.chip) === 1).map((c) => [c.chip, c.price]),
    [
      ["橙1", 3],
      ["緑1", 4],
      ["青1", 5],
      ["赤1", 6],
      ["黒1", 10],
    ],
  );
  for (const item of menu) assert.equal(!item.reason, item.price <= q.result(player).coins);
  assert(
    inShop(state.board, player, ["緑1"])
      .filter((i) => q.color(i.chip) === "緑")
      .every((i) => i.reason === "同色"),
  );
  const firstOrder = frames.find((c) => c.view === "order")!;
  assert.equal(firstOrder.at, first.at);
  assert.deepEqual(framesFor(p, first), []);
  assert.deepEqual(framesFor(p, firstOrder), []);
  p.edit.shots = [{ ...first, offer: "紫", fact: "まだ買えない色" }];
  assert.throws(() => validate(p), /並んでいない/);
  p.edit.shots = [{ ...first, at: draw.at, seat }];
  assert.throws(() => validate(p), /買い物の直前/);
  p.edit.shots = [{ ...draw, view: "duet", lens: undefined, pair: [seat, seat] }];
  assert.throws(() => validate(p), /2席/);
  p.edit.shots = [{ ...draw, lens: "next", mark: q.end(m.positions[draw.at].seats[seat]) }];
  assert.throws(() => validate(p), /次の判定/);
  const jumps = ruleLinks(frames);
  assert(jumps.some((j) => j.start === first.start && j.title.includes("値段表")));
  assert(jumps.some((j) => j.start === firstOrder.start && j.title.includes("計算")));
});

test("しっぽは点差ではなく実際の境目を数え、得点表の撮影には公開情報だけ渡す", (t) => {
  assert.deepEqual(ratMarks(1, 3), [1]);
  assert.deepEqual(ratMarks(2, 8), [4, 7]);
  assert.deepEqual(ratMarks(37, 43), [38, 40, 42]);
  assert.deepEqual(ratMarks(49, 53), [51]);
  assert.deepEqual(ratMarks(9, 9), []);
  const dir = mkdtempSync(join(tmpdir(), "quacks-score-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { m, p, frames } = productionFixture(dir);
  const tails = frames.find((c) => c.view === "tails")!;
  const start = frames.find((c) => c.lens === "start")!;
  assert.equal(tails.at, start.at);
  assert.equal(tails.seat, start.seat);
  assert.deepEqual(framesFor(p, tails), [{ at: tails.at, board: true }]);
  const f = frameData(m, { at: tails.at, board: true });
  assert(f.kind === "score");
  assert.deepEqual(Object.keys(f.view.board).sort(), ["phase", "round"]);
  assert(f.view.seats.every((player) => Object.keys(player).sort().join(" ") === "id index score"));
  const leader = f.view.seats.reduce((a, b) => (a.score > b.score ? a : b));
  p.edit.shots = [{ ...tails, seat: leader.index }];
  assert.throws(() => validate(p), /得点表で追う/);
  p.edit.shots = [{ ...start, mark: "last" }];
  assert.throws(() => validate(p), /ネズミの起点/);
});

test("本体の鍋、得点表、全種類の材料を透過で撮影し、図解と表紙に同じ材料を使える", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "quacks-capture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const m = fixture();
  ready(m);
  const requests = [
    { at: 1, seat: 1 },
    { at: 1, board: true },
  ] as const;
  const lib = await capture(m, [...requests, ...requests], dir);
  assert.equal(Object.keys(lib.files).length, 2);
  assert.equal(lib.centers.length, q.track.length);
  assert.equal(lib.ladder.length, 51);
  assert.equal(lib.zeros.length, 4);
  const bank = await readPieces(lib.sheet);
  const codes = new Set(q.chips.map((chip) => bank.get(chip)!.toBuffer("image/png").toString("base64")));
  assert.equal(codes.size, q.chips.length);
  for (const k of ["face2点", "drop1", "rat1", "seat1"]) assert(bank.has(k));
  const data = poster(bank.get("白2")!);
  const image = await loadImage(data);
  assert.deepEqual([image.width, image.height], [1920, 1080]);
  assert.deepEqual(await capture(m, [...requests], dir), lib);
});
