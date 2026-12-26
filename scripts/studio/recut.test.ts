import { strict as assert } from "node:assert";
import { test } from "node:test";
import { colorFixture } from "./fixture.js";
import { buildReplay } from "./replay.js";
import { participants, seatX } from "./film/contest/stage.js";
import { sourceText, type Shot } from "./film/script.js";

test("話者・宛先が入れ替わっても、駒の座標と残された席を固定する",()=>{
  const {ids}=buildReplay(colorFixture());
  assert.deepEqual(ids.map(id=>seatX(ids,id)),[192,576,960,1344,1728]);
  const a=participants({speaker:"GREEN",to:["PURPLE"]});
  const b=participants({speaker:"PURPLE",to:["GREEN"]});
  const layout=(v:string[])=>v.map(id=>seatX(ids,id));
  assert.deepEqual(layout(a.to),layout(b.from));
  assert.deepEqual(layout(a.from),layout(b.to));
  assert.throws(()=>seatX(ids,"VEGA"));
  assert.deepEqual(participants({speaker:"GREEN",to:[]}),{from:["GREEN"],to:[]});
  assert.deepEqual(participants({speaker:"GREEN",second:{speaker:"YELLOW",audio:""},partner:"YELLOW",to:["BLUE"]}),
    {from:["GREEN","YELLOW"],to:["BLUE"]});
});

test("呼びかけは公開発言だけに付けられ、同時提出は当該の巡の記録だけを採用する",()=>{
  const r=buildReplay(colorFixture());
  const a:Shot={event:2,scene:"table",source:"publicSpeech",text:"今日は雨だね。",to:["RED","YELLOW"]};
  assert.equal(sourceText(r,a),"GREEN");
  assert.throws(()=>sourceText(r,{...a,to:["GREEN"]}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,to:["RED","RED"]}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,to:["BLUE"],partner:"RED"}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,scene:"aside",source:"privateComment"}),/宛先/);
  assert.throws(()=>sourceText(r,{...a,simultaneous:[2,2]}),/同時/);
  const other={...r.timeline[2],id:"BLUE"};
  r.timeline.push(other);
  const index=r.timeline.length-1;
  assert.equal(sourceText(r,{...a,simultaneous:[2,index]}),"GREEN");
  other.turn++;
  assert.throws(()=>sourceText(r,{...a,simultaneous:[2,index]}),/同時/);
});
