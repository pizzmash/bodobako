import { getHelicoptersForPlayer, type CitychasePlayerView, type Player } from "@bodobako/shared";
import { Crosshair, Radio } from "lucide-react";
import { type CSSProperties } from "react";
import { HELI_COLORS } from "./constants";

interface PanelProps {
  state: CitychasePlayerView;
  playerId: string;
  players: Player[];
  activeId: string | null;
}

/** 警察の操作順に機体と担当者を並べ、最後に犯人を表示する。 */
export function PlayerPanel({ state, playerId, players, activeId }: PanelProps) {
  const ids = state.criminalId ? [...state.policeIds, state.criminalId] : state.policeIds;
  return (
    <div className="cc-teams" role="group" aria-label="陣営と担当ヘリ" data-count={state.playerIds.length}>
      {ids.map(id => {
        const criminal = id === state.criminalId;
        const active = id === activeId;
        const name = players.find(p => p.id === id)?.name;
        return (
          <div key={id} className="cc-station" aria-current={active ? "step" : undefined} data-criminal={criminal}>
            <span className="cc-units">
              {criminal ? <Crosshair size={16} /> : getHelicoptersForPlayer(state.helicopterAssignments, id).map(index => (
                <span key={index} style={{ "--cc-unit": HELI_COLORS[index] } as CSSProperties}
                  aria-current={active && index === state.currentHelicopterIndex ? "true" : undefined}>
                  H{index + 1}
                </span>
              ))}
            </span>
            <b className="truncate" title={name}>{id === playerId ? "あなた" : name}</b>
            {active && <Radio size={16} aria-label="手番" />}
            <span>{criminal ? "犯人" : "警察"}</span>
          </div>
        );
      })}
    </div>
  );
}
