import { summarize } from "./stats.js";
import { checkPackets } from "./coverage.js";
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { finishedFixture, toInterview } from "./fixture.js";
import { buildReplay, project, writeReplay } from "./replay.js";

test("全手と初期状態から再生。観戦用ファイルには他者の手札・票・本音を収録しない", () => {
  assert.throws(() => buildReplay(toInterview().record));
  const record = finishedFixture();
  const replay = buildReplay(record);
  assert.equal(replay.positions.length, 1 + record.rounds.flatMap(r => r.moves).length);
  assert.equal(replay.result.reason, "全滅");
  const vote = replay.timeline.find(e => e.move?.type === "vote")!;
  const atVote = replay.positions[vote.position];
  assert(atVote.views[vote.id!].myVote !== null);
  assert(atVote.views[""].myVote === null);
  assert.equal(Object.keys(atVote.views[""].board.ballot!.revealed).length, 0);
  const spectator = JSON.stringify(project(replay, ""));
  const own = JSON.stringify(project(replay, "D"));
  for (const word of ["実は斧がある", "Dの振り返り", "coconut"]) {
    assert(!spectator.includes(word));
    assert(!JSON.stringify(project(replay, "A")).includes(word));
    assert(own.includes(word));
  }
  for (const word of ["serial", "privateComment", "seed", "perspectives", "deck", "review", "move"]) {
    assert(!spectator.includes('"' + word + '":'));
  }
  const corrupted = structuredClone(record);
  corrupted.draw.seed = "00".repeat(32);
  assert.throws(() => buildReplay(corrupted));
});

test("オフライン再生で、視点・日付・前後移動・スマホ幅と公開専用ファイルを検査", async t => {
  const path = mkdtempSync(join(tmpdir(), "bodo-player-"));
  t.after(() => rmSync(path, { recursive: true }));
  const record = finishedFixture();
  const { events } = writeReplay(record, path);
  const event = buildReplay(record).timeline.findIndex(e => e.reply?.privateComment);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(3500);
  await page.goto(pathToFileURL(join(path, "editor.html")).href + "#event=" + event);
  await page.waitForFunction(() => document.querySelectorAll("#lens option").length === 7);
  assert.equal(await page.locator("#source").inputValue(), String(event));
  assert.match(await page.innerText("#scene"), /実は斧がある/);
  await page.selectOption("#lens", "A");
  assert(!((await page.innerText("body")).includes("実は斧がある")));
  await page.selectOption("#lens", "D");
  assert.match(await page.innerText("#scene"), /実は斧がある/);
  assert.match(await page.innerText("#hand"), /ココナッツ/);
  await page.click("#next");
  await page.click("#back");
  assert.equal(await page.locator("#time").inputValue(), String(event));
  await page.selectOption("#days", { label: "2日目" });
  assert.match(await page.innerText("#title"), /2日目/);
  await page.locator("#time").fill(String(events - 1));
  assert.match(await page.innerText("#scene"), /全滅/);
  for (const width of [320,390,639,640,1440]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + "px");
  }
  await page.goto(pathToFileURL(join(path, "spectator.html")).href);
  await page.waitForSelector("#seats div");
  assert.equal(await page.locator("#lens option").count(), 1);
  assert.equal(await page.innerText("#hand"), "非公開");
  assert.deepEqual(errors, []);
});

test("票を開票時に一度だけ集計し、操作ごとの共有在庫への追加と脱落を数える", () => {
  const result = summarize(buildReplay(finishedFixture()));
  assert.equal(result.changes.length, 5);
  assert.equal(result.ballots.length, 9);
  assert.equal(result.ballots.filter(b => b.to === "A").length, 3);
  assert.equal(result.totals.A.water, 2);
  assert.equal(result.totals.A.waterAdded, 3);
  assert.equal(result.totals.D.waterAdded, 6);
  assert.equal(result.trust[0].level, 70);
});

test("収録全員の回答直前の画面を復元し、開示時点と各席の再検査数を照合", () => {
  const source = finishedFixture(true);
  const audit = checkPackets(source);
  assert.equal(audit.turnsChecked, source.rounds.flatMap(r => r.replies).length);
  assert.equal(audit.firstRevealTurn, audit.interviewTurn + 1);
  assert(Object.values(audit.counts).every(p => p.revealed === 1 && p.interview === 6 && p.voteViews > 0));
  assert.equal(audit.counts.D.privateLines, 1);
  assert.equal(audit.finalState, source.rounds.at(-1)!.digest);
  assert(!JSON.stringify(audit).includes(source.draw.seed));
});
