import {
  CITYCHASE_BOARD_SIZE as SIZE, INTERSECTION_SIZE, citychaseDefinition, isSamePos, posKey,
  type BuildingPos, type CitychaseMove, type CitychasePlayerView,
} from "@bodobako/shared";
import clsx from "clsx";
import { ArrowUp, Check, Footprints, Plus, Search, X } from "lucide-react";
import type { CSSProperties } from "react";
import { HELI_COLORS } from "./constants";

export type MapMove = Exclude<CitychaseMove, { type: "assign-criminal" }>;

interface BoardGridProps {
  state: CitychasePlayerView;
  playerId: string;
  selected: MapMove | null;
  onSelect: (move: MapMove) => void;
}

function positions(width: number) {
  return Array.from({ length: width * width }, (_, i) => ({ row: Math.floor(i / width), col: i % width }));
}

const buildings = positions(SIZE);
const intersections = positions(INTERSECTION_SIZE);

function location({ row, col }: BuildingPos, offset: number) {
  return { left: (col + offset) * 100 / SIZE + "%", top: (row + offset) * 100 / SIZE + "%" };
}

export function coordinates(pos: BuildingPos) {
  return (pos.row + 1) + "行" + (pos.col + 1) + "列";
}

function Helicopter({ index, active }: { index: number; active: boolean }) {
  return (
    <span className="cc-heli" data-active={active} style={{ "--cc-unit": HELI_COLORS[index] } as CSSProperties}>
      <svg aria-hidden viewBox="0 0 64 64" stroke="#06142b" strokeWidth="2" fill="white" strokeLinejoin="round">
        <g transform="rotate(34 32 32)">
          <path d="M18 16v21M46 16v21M23 22H18m5 11H18m23-11h5m-5 11h5" stroke="white" strokeWidth="3" strokeLinecap="round"/>
          <path d="M28 31h8l-1 21 6 2v4H23v-4l6-2Z" fill="var(--cc-unit)" stroke="white"/>
          <path d="M32 4Q18 6 22 32l6 9h8l6-9Q46 6 32 4Z" fill="var(--cc-unit)" stroke="white" />
          <path d="M25 18q0-10 7-10t7 10ZM32 8v10" fill="#193148" stroke="#c8ecff" strokeWidth="1.5"/>
          <path d="M36 34h-8" stroke="white"/>
        </g>
        <g className="cc-blades" strokeLinecap="round">
          <path d="m11 13 41 32M15 49 47 9" strokeWidth="4" opacity=".64"/>
          <path d="m11 13 41 32M15 49 47 9" stroke="#deeeff" strokeWidth="2" opacity=".82"/>
          <circle cx="31" cy="29" r="3" />
        </g>
      </svg>
      <b>H{index + 1}</b>
    </span>
  );
}

/** 追跡中は本人に、対戦終了後は全員に届く経路だけで線を引く。 */
function Trail({ traces }: Pick<CitychasePlayerView, "traces">) {
  const route = buildings.filter(p => traces[posKey(p)]).sort((a, b) => traces[posKey(a)] - traces[posKey(b)]);
  if (route.length < 2) return null;
  const points = route.map(({ row, col }) => [col * 100 + 50, row * 100 + 50].join(",")).join(" ");
  return (
    <svg viewBox="0 0 500 500" className="absolute inset-0" aria-hidden>
      <polyline points={points} fill="none" stroke="#281627" strokeWidth="7" strokeLinejoin="round" />
      <polyline points={points} fill="none" stroke="#ff8581" strokeWidth="4" strokeDasharray="9 6" />
    </svg>
  );
}

export function BoardGrid({ state, playerId, selected, onSelect }: BoardGridProps) {
  const { phase, currentHelicopterIndex: helicopterIndex, lastSearchResult } = state;
  const police = phase === "police-turn" || phase === "police-setup";
  const briefing = phase === "criminal-setup";
  const mayChoose = (move: MapMove) => !state.finished && citychaseDefinition.validateMove(state, move, playerId);
  const picked = (move: MapMove) => selected?.type === move.type && isSamePos(selected.pos, move.pos);

  return (
    <section className="cc-map-grid" aria-label="市街地の地図">
      <Trail traces={state.traces} />
      {buildings.map(pos => {
        const key = posKey(pos);
        const move: MapMove = police
          ? { type: "search-building", pos, helicopterIndex }
          : { type: briefing ? "place-criminal" : "move-criminal", pos };
        const clickable = mayChoose(move);
        const target = isSamePos(state.criminalPos, pos);
        const trace = state.revealedTraces.find(t => isSamePos(t.pos, pos));
        const round = state.traces[key] ?? trace?.round;
        const empty = state.searchedEmpty.some(p => isSamePos(p, pos));
        const last = isSamePos(lastSearchResult?.pos ?? null, pos);
        const note = target ? "犯人の現在地" : round || trace ? "痕跡" + (round ? " ラウンド" + round : "") : empty ? "捜索済み、痕跡なし" : "";
        const address = "ビル " + coordinates(pos);
        const kind = police ? "捜索" : briefing ? "潜伏" : "移動";
        const from = state.criminalPos;
        const angle = from && !police ? Math.atan2(pos.col - from.col, from.row - pos.row) : 0;
        const Cell = clickable ? "button" : "div";
        return (
          <Cell key={key} style={location(pos, .5)}
            className={clsx("cc-block", clickable && "cc-building-clickable", clickable && (police ? "cc-search" : "cc-hideout"))}
            data-last={last} aria-pressed={clickable ? picked(move) : undefined}
            aria-label={address} aria-description={[clickable ? kind : "", note].filter(Boolean).join(" ")}
            role={clickable ? undefined : "img"} title={[address, note].filter(Boolean).join(" ")}
            onClick={clickable ? () => onSelect(move) : undefined}>
            {target ? <strong className="cc-target">T</strong> :
              trace || round ? <span className="cc-footprint"><Footprints />{round}</span> :
              empty ? <X className="cc-clear" /> : null}
            {clickable && (
              <span className="cc-site">
                {picked(move) ? <Check /> : police ? (!trace && !empty && <Search />) : !briefing && <ArrowUp style={{ transform: "rotate(" + angle + "rad)" }} />}
              </span>
            )}
          </Cell>
        );
      })}
      {intersections.map(pos => {
        const move: MapMove = phase === "police-setup"
          ? { type: "place-helicopter", pos } : { type: "move-helicopter", pos, helicopterIndex };
        const index = state.helicopters.findIndex(h => isSamePos(h, pos));
        const key = "road-" + posKey(pos);
        const address = "交差点 " + coordinates(pos);
        if (index >= 0) {
          return (
            <div key={key} className="cc-aircraft" style={location(pos, 1)} role="img" aria-label={address + " H" + (index + 1)}>
              <Helicopter index={index} active={police && !state.finished && index === helicopterIndex} />
            </div>
          );
        }
        return mayChoose(move) && (
          <button key={key} style={location(pos, 1)} className="cc-intersection-clickable"
            aria-label={address} aria-pressed={picked(move)} onClick={() => onSelect(move)}>
            <span>{picked(move) ? <Check /> : <Plus />}</span>
          </button>
        );
      })}
    </section>
  );
}
