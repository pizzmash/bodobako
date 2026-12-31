import { ZoomIn, ZoomOut } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Action } from "../../components/ui/Action";
import { useRoom } from "../../context/RoomContext";
import { BOARD_SVG_HEIGHT, BOARD_SVG_WIDTH } from "../blokus-trigon/constants";
import { BlokusField } from "./BlokusField";
import { BlokusLogo } from "./BlokusLogo";
import { BlokusPanel } from "./BlokusPanel";
import { BlokusCount } from "./BlokusPlayerSlot";
import { BlokusResult } from "./BlokusResult";
import { BLOKUS_COLORS, type TableState } from "./constants";
import { useBlokusDerivedState } from "./hooks/useBlokusDerivedState";
import type { PlacementControls } from "./hooks/usePlacement";
import "./board.css";
import "./compact.css";

interface Props {
  state: TableState;
  interaction: PlacementControls;
  children: ReactNode;
}

/** プレイヤータブを開かずに各色の残りマスと担当者を確認する。 */
function ColorStrip({ state }: { state: TableState }) {
  const { room, playerId } = useRoom();
  return (
    <ol aria-label="担当色と残りマス数" className="blk-colors">
      {state.colorOwner.map((owner, ci) => {
        const id = state.playerIds[owner];
        const name = owner === -1 ? "共用" : id === playerId ? "あなた" : room?.players.find(p => p.id === id)?.name;
        return (
          <li
            key={ci}
            className="blk-owner"
            aria-current={!state.finished && ci === state.currentColorIndex}
            style={{ "--piece-color": BLOKUS_COLORS[ci].fill } as CSSProperties}
          >
            <span className="blk-owner-name truncate" title={name}>{name}</span>
            <BlokusCount state={state} ci={ci} />
          </li>
        );
      })}
    </ol>
  );
}

export function BlokusTable({ state, interaction, children }: Props) {
  const { myColorIndices, turnPlayerName } = useBlokusDerivedState(state);
  const { isMyTurn, compact } = interaction;
  const trigon = "numColors" in state;
  const [zoom, setZoom] = useState(false);
  const { fill, label } = BLOKUS_COLORS[state.currentColorIndex];
  const turnMessage = isMyTurn ? `あなたの番です（${label}）` : `${turnPlayerName} の番です`;

  return (
    <>
      <main className={compact ? "blk-table blk-compact" : "blk-table blk-wide"}
        style={{ "--blk-ratio": trigon ? BOARD_SVG_WIDTH / BOARD_SVG_HEIGHT : 1 } as CSSProperties}>
        <div className="blk-layout">
          <div className="blk-heading">
            <BlokusLogo trigon={trigon} />
            {!state.finished && (
              <div role="status" aria-label={turnMessage} className="blk-turn">
                <span className="blk-swatch" style={{ background: fill }} />
                <span className="truncate">{isMyTurn ? "あなた" : turnPlayerName}</span>
                <span className="shrink-0">の番（{label}）</span>
              </div>
            )}
            {compact && (
              <Action
                kind="icon"
                className="blk-zoom"
                aria-label={zoom ? "盤面を全体表示" : "盤面を拡大"}
                aria-pressed={zoom}
                onClick={() => setZoom(!zoom)}
              >
                {zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
              </Action>
            )}
          </div>
          {compact && <ColorStrip state={state} />}
          <BlokusField zoom={compact && zoom} trigon={trigon} interaction={interaction}>
            {children}
          </BlokusField>
          <BlokusPanel state={state} myColorIndices={myColorIndices} interaction={interaction} />
        </div>
      </main>
      <BlokusResult />
    </>
  );
}
