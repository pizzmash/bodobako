import { strict as assert } from "node:assert";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { digest } from "./digest.js";
import { checkpoint, recover } from "./host.js";
import { prepareSpeech } from "./film/voice.js";
import { chapters } from "./film/chapters.js";

test("共通の保存と復元はゲーム固有の盤面や履歴を要求しない", t => {
  const dir = mkdtempSync(join(tmpdir(), "studio-record-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "table.bin");
  const key = randomBytes(32);
  const record = { game: "test", turn: 2, scores: [1, 3] };
  checkpoint(path, key, record);
  assert.deepEqual(recover(path, key), record);
});

test("既存の音声キーで保存した WAV を再合成せずフレームに変換する", async t => {
  const dir = mkdtempSync(join(tmpdir(), "studio-speech-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const engine = { version: "test", async synthesize(): Promise<Buffer> { throw Error("再合成"); } };
  const input = { text: "テスト", speaker: 1, speedScale: 1, pitchScale: 0, intonationScale: 1,
    prePhonemeLength: 0, postPhonemeLength: 0, volumeScale: 1, outputSamplingRate: 48000, outputStereo: false };
  const file = join(dir, digest([engine.version, input]).slice(0, 32) + ".wav");
  const wav = Buffer.alloc(44 + 6400);
  wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(48000, 24); wav.writeUInt32LE(96000, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(6400, 40);
  wav.fill(1, 44);
  writeFileSync(file, wav);
  const speech = await prepareSpeech(engine, dir, input);
  assert.equal(speech.audio, file);
  assert.equal(speech.amplitude.length, 2);
});

test("章の時刻はゲームの局面情報がなくても算出できる", () => {
  assert.deepEqual(chapters([{ start: 0, frames: 90 }, { start: 90, frames: 30, chapter: "結果" }]), [
    { start: 0, stop: 90, time: "00:00", title: "オープニング" },
    { start: 90, stop: 120, time: "00:03", title: "結果" },
  ]);
});
