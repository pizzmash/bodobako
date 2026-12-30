import { writeFileSync } from "node:fs";
import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { loadFonts } from "../../../core/film/fonts.js";
import { illustration, paper } from "./art.js";
import { chapters } from "../../../core/film/chapters.js";
import { fps } from "../../../core/film/format.js";
import { bagText, readMatch } from "../replay.js";
import { basename } from "node:path";
import { capture } from "./capture.js";
import { readPieces, type Pieces } from "./pieces.js";
import type { Clip, Production } from "./script.js";
import { speaker, stamp } from "./speech.js";

// YouTube の一覧で縮小されても、勝敗を伏せて「もう1枚引く？」だけで迷いどころが伝わる構図にする。
// 本編と同じ書体と図を使う。右下の再生時間や操作バーの位置に文字を置かない。
export function poster(chip: Canvas) {
  const c = createCanvas(1920, 1080);
  const g = c.getContext("2d");
  const b = g.createLinearGradient(0, 0, 1150, 1080);
  b.addColorStop(0, "#145b61");
  b.addColorStop(1, "#0b2c41");
  g.fillStyle = b;
  g.fillRect(0, 0, 1920, 1080);
  function circle(x: number, y: number, r: number, color: string) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  circle(1650, 529, 627, "#ffcd59");
  circle(1713, 505, 638, paper);
  function text(s: string, y: number, max: number, size: number, color: string) {
    g.font = size + "px Display";
    const m = g.measureText(s);
    const base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    g.fillStyle = "#001a2a8a";
    g.fillText(s, 96, base + 13, max);
    g.fillStyle = color;
    g.fillText(s, 96, base, max);
  }
  text("クアックサルバー", 178, 872, 103, "#97e7d3");
  text("もう1枚", 487, 870, 248, paper);
  text("引く？", 798, 880, 287, "#ffcf54");
  g.drawImage(illustration("brew"), 1102, 238, 762, 762);
  g.translate(1275, 207);
  g.rotate(-0.28);
  g.drawImage(chip, -135, -135, 270, 270);
  g.lineCap = "round";
  g.strokeStyle = "#e65d33";
  g.lineWidth = 20;
  for (const length of [227, 252, 227]) {
    g.beginPath();
    g.moveTo(180, -38);
    g.lineTo(length, -46);
    g.stroke();
    g.rotate(0.35);
  }
  return c.toBuffer("image/jpeg", 93);
}

export function savePoster(root: string, bank: Pieces) {
  writeFileSync(root + "/thumbnail.jpg", poster(bank.get("白2")!), { mode: 0o600 });
}

// 本編の描画を通らず、表紙だけを作り直す場合。
export async function thumbnail(root: string) {
  await loadFonts();
  const library = await capture(readMatch(basename(root)), [], root + "/film");
  savePoster(root, await readPieces(library.sheet));
}

const safe = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// 初めての人がルール名を知らなくても、対応する実戦例へ直接戻れる。
// 通し番号を保存せず、収録ごとの説明カットを探す。判断時の発言と結果は索引に使わない。
export function ruleLinks(clips: Clip[]) {
  const links: { title: string; hint: string; start: number }[] = [];
  const add = (title: string, hint: string, clip?: Clip) => {
    if (clip) links.push({ title, hint, start: clip.start });
  };
  const first = (scene: Clip["scene"], match: (c: Clip) => boolean = () => true) =>
    clips.find((c) => c.quote === undefined && c.scene === scene && match(c));
  const brew = (match: (c: Clip) => boolean) => first("pot", (c) => c.round === 1 && match(c));
  add(
    "どんなゲーム？",
    "9回の合計勝利点を競う",
    first("lesson", (c) => c.round === 0 && (c.view === "rounds" || c.region === "lamps" || c.text.includes("優勝"))),
  );
  add(
    "毎回の流れ",
    "引く、点をもらう、材料を買って次の袋へ",
    first(
      "lesson",
      (c) => c.round === 0 && c.figures?.length === 3 && c.figures[0].art === "bag" && c.figures[1].art === "star",
    ),
  );
  add("最初の袋", "白7枚、オレンジと緑が各1枚", first("bag"));
  add(
    "鍋の進み方",
    "直前のチップから数字の分だけ進む",
    brew((c) => c.text.includes("歩")),
  );
  add(
    "白はいくつまで？",
    "通常は合計7まで安全。8以上でバースト",
    first(
      "lesson",
      (c) => c.round === 0 && c.text.includes("白") && c.figures?.some(({ art }) => art.startsWith("白")) === true,
    ) ??
      brew((c) => c.text.includes("バースト")) ??
      first("white"),
  );
  add(
    "バーストすると？",
    "鍋の点か買い物、どちらか一つを選ぶ",
    first(
      "lesson",
      (c) => c.round === 0 && c.figures?.[0].art === "star" && c.figures?.[1]?.art === "wallet" && c.tone === "safe",
    ),
  );
  add(
    "薬ビンを使えるとき",
    "バースト前に、今置いた白を袋に戻す",
    brew((c) => /薬ビン.*戻/.test(c.text)),
  );
  add(
    "判定マスの読み方",
    "最後のチップの次のマスで判定",
    brew((c) => c.mark === "judge"),
  );
  add(
    "追いつく仕組み",
    "得点の間のしっぽで今回の起点が進む",
    first("score", (c) => c.region === "route") ?? first("score", (c) => /しっぽ/.test(c.text)),
  );
  add(
    "ネズミの置き方",
    "この回だけ、雫からしっぽの本数分だけ先へ",
    first("pot", (c) => c.lens === "start"),
  );
  const rewards = [
    ["ダイス", "バーストせずに最も先へ進んだ全員が振る"],
    ["材料の効果", "黒・緑・紫の順に処理。バーストしても有効"],
    ["ルビー印", "判定マスに印があれば1個"],
    ["勝利点", "通常はDとEの両方。バーストしたらどちらか"],
    ["材料の購入", "評価の範囲で違う色を合計2枚まで"],
    ["ルビーの使い方", "2個で雫を1歩進めるか、薬ビンを補充"],
  ];
  rewards.forEach(([name, hint], i) => {
    const step = "ABCDEF"[i];
    add(
      step + "　" + name,
      hint,
      first("steps", (c) => c.step === step),
    );
  });
  add(
    "初回の値段表と5色の効果",
    "チップの数字は歩数。値段は色と歩数で決まる",
    first("lesson", (c) => c.round === 1 && c.view === "market" && !c.offer),
  );
  add(
    "買い物の計算",
    "予算が同じでも、買う色で袋の育ち方が変わる",
    first("shop", (c) => c.round === 1 && c.view === "order"),
  );
  const seen = new Set<string>();
  for (const c of clips) {
    if (c.scene !== "book" || !c.key || seen.has(c.key) || c.quote !== undefined) continue;
    seen.add(c.key);
    add(c.title, [c.note, c.detail].filter(Boolean).join("。").replaceAll("|", " ").replace(/\s+/g, " "), c);
  }
  add(
    "最終回の合図",
    "引くか止めるかを伏せて選び、一斉に公開",
    first("board", (c) => c.round === 9 && c.text.includes("伏せ")) ?? first("compare", (c) => c.round === 9),
  );
  add("最終回の得点換算", "Eでは評価5ごとに1点、Fではルビー2個ごとに1点", first("total"));
  add(
    "同点のとき",
    "最終回の末尾を比べ、同じなら同順位",
    first("result", (c) => c.text.includes("同点")),
  );
  return links;
}
// 画面が小さくても読めるよう、本編で見せた集計だけを文字でも出す。
export function roundTables(p: Production, clips: Clip[]) {
  const options: string[] = [],
    tables: string[] = [];
  for (const { round, players } of p.stats) {
    const ledger =
      (round === 9 ? clips.find((c) => c.scene === "result" && !c.figures) : undefined) ??
      clips.find((c) => c.round === round && c.scene === "ledger");
    const bags = clips.find((c) => c.round === round && c.scene === "bags");
    if (!ledger || !bags) continue;
    options.push(`<option value="${round}">第${round}回</option>`);
    const seats = players
      .map((s, i) => {
        const name = safe(p.m.record.cast[s.id].name);
        const inventory = safe(bagText(s.bag).replaceAll("橙", "オレンジ"));
        const purchase = s.order.length
          ? s.order.join("・").replaceAll("橙", "オレンジ")
          : s.rights === "D"
            ? "権利なし"
            : "見送り";
        const action = round === 9 ? `評価換算 ＋${s.e}点　ルビー ＋${s.f}点` : "購入　" + safe(purchase);
        return `<article><strong>${"ABCD"[i]}　${name}</strong>　<b>${s.rank}位　${s.score}点（＋${s.gain}）</b>
      <span>${safe(s.stopped ?? "終了")}　判定${s.tail + 1}番　雫${s.drop}番</span><span>${action}</span>
      <p>袋${s.bag.length}枚　${inventory}</p></article>`;
      })
      .join("");
    tables.push(`<div data-round="${round}"${tables.length ? " hidden" : ""}>
      <div class="jump"><button data-start="${ledger.start / fps}">順位の解説を再生</button>
      <button data-start="${bags.start / fps}">袋の解説を再生</button></div><div class="seats">${seats}</div></div>`);
  }
  if (!tables.length) return "";
  return `<div id="rounds" hidden><label>ラウンド <select>${options.join("")}</select></label> <small>点数は累積、かっこは今回の加点</small>${tables.join("")}</div>`;
}

// このHTMLには公開する発話と章、表だけを含める。記録のパスも非採用のコメントも不要。
export function watch(p: Production, clips: Clip[], root: string) {
  const tables = roundTables(p, clips);
  const nav = chapters(clips)
    .map((c) => `<button data-start="${c.start / fps}"><time>${c.time}</time> ${safe(c.title)}</button>`)
    .join("");
  const guide = ruleLinks(clips)
    .map(
      (t) =>
        `<button data-start="${t.start / fps}"><time>${stamp(t.start).slice(3, 8)}</time><strong>${safe(t.title)}</strong><span>${safe(t.hint)}</span></button>`,
    )
    .join("");
  const lines = clips
    .map((c) => {
      const { name, tag } = speaker(p, c);
      return `<button data-start="${c.start / fps}" data-topics="${safe([c.title, c.note, c.detail].join(" "))}"><time>${stamp(c.start).slice(3, 8)}</time>
    <strong>${safe(name)}</strong> <small>${safe(c.quote === undefined ? c.title : tag)}</small>
    <span>${safe(c.text)}</span></button>`;
    })
    .join("");
  writeFileSync(
    root + "/watch.html",
    `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>クアックサルバー　4人のAIと学ぶ遊び方</title>
<style>
*{box-sizing:border-box}body{color:#fff6de;background:#061e28;margin:0;font:16px/1.6 system-ui,sans-serif}
header,main{max-width:1500px;padding:0 2%;margin:auto}header{display:flex;gap:14px;align-items:baseline}
h1{font-size:clamp(17px,2vw,23px)}small{color:#aacfc4}header a{margin-left:auto;color:#ffcf68}
.player{position:relative;margin:auto;width:100%;max-width:calc((100svh - 141px)*16/9)}video{display:block;width:100%;aspect-ratio:16/9;background:#020d12}
aside{max-width:880px;margin:14px auto 0;padding-bottom:1em}main:has([aria-pressed=true]) .player{max-width:calc(52svh*16/9)}
#start{position:absolute;inset:0;padding:0;border:0;border-radius:0;background:#061e28 url("thumbnail.jpg") center/contain no-repeat}
#start svg{position:absolute;top:66%;left:77%;width:clamp(46px,14%,138px);transform:translate(-50%,-50%);fill:#082835;stroke:#fff9e8;stroke-width:4}
#start:is(:hover,:focus-visible) svg{fill:#005e56}#start:focus-visible{outline:3px solid #ffcf68;outline-offset:2px}
h2{font-size:18px;margin:0 0 .55em}input,button{border-radius:8px;font:inherit;padding:10px 12px;text-align:left}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(315px,100%),1fr));gap:6px;margin:14px 0}
input{background:#fffbe9;width:100%;color:#062525;border:1px solid #6aa59a}
button{display:block;width:100%;color:inherit;background:#10383b;cursor:pointer;border:2px solid transparent}button:hover,button:focus-visible{background:#164e4a;border-color:#85eed2}
button[aria-current]{border-color:#ffcf68;background:#204340}time{font-variant-numeric:tabular-nums;color:#ffcf68;margin-right:9px}
strong{color:#85eed2}section{max-height:42vh;overflow:auto;margin:10px 0 0;scrollbar-color:#67998e transparent}section button{margin-bottom:6px}span{display:block;margin-top:3px}
[hidden]{display:none}p{margin:5px 0;font-size:14px;color:#b1d7c9}
.modes{display:flex;justify-content:center;gap:8px;margin:14px auto}.modes button{text-align:center;width:auto;padding:7px 22px;min-height:44px}
.modes [aria-pressed=true]{background:#ffcf68;color:#061e28;font-weight:bold}
#rules span{color:#d7e8e3;font-size:14px}#rules button{align-content:start}
#rounds{margin:14px 0}.jump,.seats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px}
.jump button{text-align:center}.seats article{padding:12px 14px;background:#10383b;border-radius:8px;overflow-wrap:anywhere}
.seats p{padding-top:6px;border-top:1px solid #365b5d;word-break:keep-all;overflow-wrap:anywhere}
.seats b{color:#ffcf68}select{font:inherit;padding:7px 11px;border:1px solid #6aa59a;background:#fffbe9;color:#062525;border-radius:6px}
@media(max-width:920px){header small{display:none}button{font-size:14px}nav button{padding:9px}nav time{display:block}}
@media(max-width:620px){.seats{grid-template-columns:1fr}#rules time{display:inline}.modes{display:grid;grid-template-columns:1fr 1fr;gap:6px}.modes button{padding:8px 3px}#rounds small{display:block;margin-top:6px}}
@media(max-height:540px) and (orientation:landscape){.player,main:has([aria-pressed=true]) .player{max-width:160svh}nav{max-height:none}header{display:none}}
</style>
<header><h1>クアックサルバー</h1><small>基本面・薬剤セット1　4人対戦</small><a href="film/movie.mp4">本編を開く</a></header>
<main><div class="player"><video controls playsinline preload="metadata" poster="thumbnail.jpg" src="film/movie.mp4"></video>
<button id="start" aria-label="本編を再生" hidden><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><path d="M40 28L74 50L40 72Z" style="fill:#fff9e8;stroke:none"/></svg></button></div>
<div class="modes" role="group" aria-label="見たい場面を選ぶ"><button aria-controls="toc" aria-pressed="false">章から見る</button><button aria-controls="rules" aria-pressed="false">ルール早見</button>${tables ? '<button aria-controls="rounds" aria-pressed="false">各回の表</button>' : ""}<button aria-controls="words" aria-pressed="false">字幕を探す</button></div>
<nav id="toc" aria-label="章から見る" hidden>${nav}</nav><nav id="rules" aria-label="ルール早見" hidden>${guide}</nav>${tables}
<aside id="words" hidden><h2>説明や発言を探す</h2><input type="search" aria-label="字幕を検索" placeholder="薬ビン、ルビー、判定など">
<p>字幕や章を選ぶと、その場面から再生します。</p><p id="empty" role="status" hidden>一致する場面がありません。</p>
<section aria-label="発言から見る">${lines}</section></aside></main>
<script>
const movie=document.querySelector("video"),search=document.querySelector("input");
const buttons=selector=>Array.from(document.querySelectorAll(selector));
const calls=buttons("section button"),chapters=buttons("#toc button");
const modes=buttons(".modes button");
const picker=document.querySelector("#rounds select");
if(picker)picker.onchange=()=>{
 for(const row of buttons("[data-round]"))row.hidden=row.dataset.round!==picker.value;
};
function openPanel(mode){
 for(const b of modes){
   b.setAttribute("aria-pressed",String(b===mode));
   document.getElementById(b.getAttribute("aria-controls")).hidden=b!==mode;
 }
}
for(const mode of modes)mode.onclick=()=>{
 const show=mode.getAttribute("aria-pressed")!=="true";
 openPanel(show?mode:null);
 if(show){movie.pause();if(mode.getAttribute("aria-controls")==="words")search.focus();}
};
const list=document.querySelector("section");
const tidy=t=>t.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/(青|白|赤|黄|緑|黒|紫|おれんじ)の(?=[1-4])/g,"$1");
// 小画面の表紙は操作バーで文字が隠れるため、再生前だけ鍋の上にボタンを出す。
const start=document.querySelector("#start");
movie.controls=false;
start.hidden=false;
let retry;
function playFrom(time){
 clearTimeout(retry);
 start.hidden=true;
 movie.controls=true;
 movie.currentTime=time;
 openPanel(null);
 movie.focus({preventScroll:true});
 window.scrollTo(0,0);
 movie.play().catch(()=>{});
 // WebKitで連続して頭出しすると、再生中のまま時刻が止まることがある。
 // 進んだときや自分で止めたときは触らず、停止した場合だけ同じ位置を一度開き直す。
 if(time>0)retry=setTimeout(()=>{
   if(document.hidden||movie.paused||movie.ended||movie.error||Math.abs(movie.currentTime-time)>.002)return;
   movie.src="film/movie.mp4#t="+time;
   movie.play().catch(()=>{});
 },1700);
}
start.onclick=()=>playFrom(0);
for(const item of buttons("button[data-start]"))item.onclick=()=>playFrom(Number(item.dataset.start));
search.oninput=()=>{
 const words=tidy(search.value).trim().split(/\\s+/);
 for(const b of calls)b.hidden=!words.every(w=>tidy(b.textContent+" "+b.dataset.topics).includes(w));
 document.querySelector("#empty").hidden=calls.some(b=>!b.hidden);
 list.scrollTop=0;
};
function highlight(rows){
 const active=rows.findLast(b=>Number(b.dataset.start)<=movie.currentTime);
 const previous=rows.find(b=>b.hasAttribute("aria-current"));
 if(!active||previous===active)return;
 if(previous)previous.removeAttribute("aria-current");
 active.setAttribute("aria-current","true");
 if(rows===calls && !document.querySelector("#words").hidden && !search.value && !list.matches(":hover,:focus-within")){
   const gap=active.getBoundingClientRect().top-list.getBoundingClientRect().top;
   if(gap<0||gap+active.offsetHeight>list.clientHeight)list.scrollTop+=gap-10;
 }
}
movie.ontimeupdate=()=>{highlight(calls);highlight(chapters)};
highlight(calls);highlight(chapters);
</script></html>`,
    { mode: 0o600 },
  );
}
