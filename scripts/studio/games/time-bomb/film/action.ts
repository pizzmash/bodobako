import { clamp, ease, pop } from "../../../core/film/paint.js";
import type { Piece } from "../../../core/film/cast.js";
import type { Replay } from "../replay.js";
import { Art, cyan, deep, gold, ice, name, navy, palette, red, white } from "./art.js";
import { revealFrame, snipFrame, type Clip } from "./script.js";
import { halo, headline, mark, speechMarks } from "./stage.js";

const pi = Math.PI;
export function sideOf(ids: string[], a: string, b: string) {
  return ids.indexOf(a) < ids.indexOf(b) ? -1 : 1;
}
export function action(a: Art, r: Replay, c: Clip, f: number, t: number) {
  const prev = r.positions[c.turn-1], next = r.positions[c.turn];
  const cut = next.board.history.at(-1)!;
  const from = cut.cutterId as Piece, to = cut.targetId as Piece;
  const sign = sideOf(r.ids,from,to);
  const x1=960+sign*680, x2=960-sign*680;
  const close = c.scene === "cut", passing = c.scene === "pass";
  const open = revealFrame(c), hit = snipFrame(c);
  const exposed = close && f >= open;
  const amp = c.amplitude[f-c.lead] ?? 0;
  const pass = passing ? ease((f-4)/20) : 0;
  const time = t;
  const focused = close && !exposed;
  const pulse = Math.sin(pi*clamp((f-open)/18));
  for (const [x,id] of [[x1,from],[x2,to]] as const) {
    const active = c.speaker===id;
    const tilt = (x<960?1:-1) * (.04 + (active ? amp*.038 : 0));
    a.actor(id,x,662,(active?373:342) + (exposed && id===to ? 17*pulse:0), {
      face:x<960?.7:-.7, time, tilt, mood:active?c.mood:"calm", level:active?amp:0,
    });
    if(active && amp>.08) speechMarks(a,x+(x<960?197:-197),431,x<960?1:-1,palette[id].color,amp);
    if (passing) a.badge(id,x,731);
    else mark(a,id,x,731,.97,id===from?" が切る":" の札");
  }
  if (passing) {
    a.alpha(1-pass,() => a.card(960,466,252,cut.wire,cut.position,t));
    const x=x1+(x2-x1)*pass;
    a.pliers(x,180-Math.sin(pass*pi)*33,151,.83,sign*(.5-pass));
    a.alpha(ease((f-17)/8),() => {
      headline(a,"次に切るのは",960,400,68,720);
      headline(a,name(to)+"！",960,548,142,500,palette[to].color);
    });
    return;
  }
  halo(a,960,460,326,t);
  if (c.scene === "choice") {
    const cards = prev.seats.find(s => s.id===to)!.wires;
    const spacing=Math.min(248,951/cards.length);
    const w=spacing*.86;
    const y=466;
    const x=960+(cut.position-1-(cards.length-1)*.5)*spacing;
    const u = ease((f-(c.point!==undefined?c.cues[c.point].begin:3))/8);
    for(let i=0;i<cards.length;i++) {
      const selected=i===cut.position-1;
      const px=960+(i-(cards.length-1)*.5)*spacing;
      const up=selected?u:0;
      const card=cards[i];
      a.alpha(card.cut?.4:selected?1:1-.27*u,() => {
        if(up>0) a.rect(px-w*.57,y-42*up-w*.84,w*1.14,w*1.7,gold,21);
        a.card(px,y-42*up,w*(1+up*.03),card.cut ? card.kind : null,i+1,t);
      });
    }
    a.alpha(u,() => {
      const top=y-42-w*.86;
      a.shape([x-25,top-47,x+25,top-47,x,top-15],gold);
      a.pliers(744,650,132,.9,-.64);
      headline(a,name(to)+"の"+cut.position+"番",988,707,63,480,gold);
    });
    return;
  }

  const kind = cut.wire;
  const big = kind==="boom" || !!next.board.outcome;
  const k = ease(f/7);
  const y=455;
  const w=323+14*k;
  const size = exposed ? (big?370:340)*(1+.055*pulse) : w;
  if(exposed && kind!=="silent") {
    a.alpha(clamp((1-(f-open)/22)*.58),() => a.rays(960,y,528,kind==="boom"?red:cyan,.4+t*.08,19));
  }
  const flip = clamp((f-open+5)/10);
  a.at(960,y,1,() => {
    a.g.scale(Math.max(.025,Math.abs(Math.cos(flip*pi))),1);
    a.card(0,0,size,exposed?kind:null,cut.position,t,clamp((f-hit)/4),.04*(1-k));
  });
  if(focused){
    const approach = ease(f/Math.min(hit-6,14)), retire = ease((f-hit-2)/7);
    const x=960+61*w/202+(1-approach)*sign*312+sign*150*retire;
    const z=y+90*(1-approach)+112*retire;
    const angle = -sign*(.59+.14*(1-approach));
    const jaw=1-ease((f-hit+3)/3)+retire*.35;
    a.alpha(1-retire,() => a.pliers(x,z,315,jaw,angle));
    a.alpha(1-clamp((f-hit)/6),() => {
      if(f>=hit) a.rays(960+61*w/202,y,92,gold,.25,7);
    });
  } else {
    if(kind!=="silent") a.impact(960,y,f-open,kind==="defuse");
    if(kind==="silent") {
      for(let i=0;i<3;i++) a.at(898+i*62,760,pop((f-open-4-i*4)/5),() => a.circle(0,0,10,ice));
    }
  }
}

export function deal(a: Art, r: Replay, c: Clip, f: number, time: number) {
  const s=r.positions[c.position];
  const count = s.seats[0].wires.length;
  const prev = r.positions[c.position-1];
  const before = prev && prev.board.round !== s.board.round ? prev : undefined;
  const source = before?.seats.flatMap((seat,i) => seat.wires.flatMap((w,j) => {
    if(w.cut) return [];
    const last = s.board.history.at(-1)!;
    return last.targetId===seat.id && last.position===j+1 ? [] : [i];
  }));
  const start = c.hide?Math.max(0,(c.cues[c.point??1]?.begin ?? 38)-20):0;
  dealTable(a,r.ids as Piece[],count,f-start,time,c.title,source);
}

export function dealTable(a:Art, ids:Piece[], count:number, t:number, time:number,
  title="残った札を混ぜる", source?:number[], light=false) {
  const collect = ease(t/13);
  const x=(j:number)=>960+(j-2)*341;
  for (const [i,id] of ids.entries()) {
    a.actor(id,x(i),477,244,{ time,face:(2-i)*.2 });
    a.badge(id,x(i),518,.8);
  }
  const total=ids.length*count;
  // 背面だけを動かす。合流点で並びを切り替え、他席の内訳や移動先を示さない。
  for(let j=0;j<total;j++) {
    const k=(j*7)%total;
    const row=Math.floor(k/count), column=k%count;
    const u=ease((t-18-row*1.5-column*1.1)/13);
    const base = x(source?.[j]??row);
    const px=base+(960-base)*collect+Math.cos(j*1.3+t*.16)*collect*31;
    const end = x(row)+(column-(count-1)/2)*52;
    const size = 95+Math.sin(u*pi)*16;
    a.card(px+(end-px)*u,685+Math.sin(j*.45)*11*(1-u)-Math.sin(u*pi)*52,size,null,null,time,0,
      (1-u)*.12*Math.sin(k+t*.18)+(column-(count-1)/2)*.08*u);
  }
  const reveal=clamp((t-21)/9);
  a.alpha(1-reveal,() => headline(a,title,960,185,67,1190,light?navy:white));
  a.alpha(reveal,() => headline(a,(count===5?"まずは":"今度は")+"１人"+count+"枚",960,185,72,1040,light?navy:gold));
}

export function compare(a: Art, r: Replay, c: Clip, f:number, time:number) {
  const left = [c.focus!,c.partner!].sort((p,q) => r.ids.indexOf(p)-r.ids.indexOf(q));
  const u = c.point === undefined || f>=c.cues[c.point].begin;
  const title = c.title ?? "どっちを信じる？";
  headline(a,title,960,209,70,1430,gold);
  for (const [i,id] of left.entries()) {
    const x=960+(i?435:-435);
    const highlight = u && id===c.focus;
    if (highlight && !c.hide) halo(a,x,478,214,time);
    a.actor(id,x,618,350,{time,face:i?-.6:.6,level:c.speaker===id?c.amplitude[f-c.lead]:0,mood:c.speaker===id?c.mood:undefined});
    a.badge(id,x,700);
  }
  if (c.relay) {
    const fraction = clamp(f / Math.max(1,c.frames - 12));
    const x = 960 - 164*Math.cos(fraction*2*pi);
    a.line([746,557,1174,557],ice,8);
    a.shape([721,557,766,532,766,582],ice);
    a.shape([1199,557,1154,532,1154,582],ice);
    a.pliers(x,336-35*Math.sin(pi*fraction*2)**2,174,.7,-.35*Math.cos(fraction*pi*2));
  } else if (c.detail) {
    a.alpha(u?1:0,() => {
      a.rect(702,396,516,140,navy,28,ice,3);
      a.text(c.detail!,960,464,58,white,"center","Display",480);
    });
  } else {
    a.circle(960,465,69,deep,ice,4);
    a.text("?",960,461,98,gold,"center","Digits");
  }
}
