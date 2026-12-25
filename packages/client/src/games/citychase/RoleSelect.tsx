import type { CitychasePlayerView, Player } from "@bodobako/shared";
import { ChevronRight, Crosshair, ScanSearch } from "lucide-react";

interface RoleProps {
  state: CitychasePlayerView;
  playerId: string;
  players: Player[];
  onAssign: (id: string) => void;
}

export function CityTitle() {
  return (
    <h2 className="cc-title" aria-label="シティチェイス">CITY <span>CHASE</span></h2>
  );
}

export function RoleSelect({ state, playerId, players, onAssign }: RoleProps) {
  const isHost = playerId === state.hostId;
  const Seat = isHost ? "button" : "li";
  const List = isHost ? "div" : "ul";
  return (
    <div className="cc-briefing">
      <section className="cc-poster">
        <CityTitle />
        <p>シティチェイス</p>
      </section>
      <section className="cc-assignment">
        <h3><Crosshair size={19} />{isHost ? "犯人役のプレイヤーを選んでください" : "ホストが犯人を選んでいます..."}</h3>
        <List className="cc-roster">
          {state.playerIds.map((id,i) => (
            <Seat key={id} className={isHost ? "cc-role-btn" : undefined}
              onClick={isHost ? () => onAssign(id) : undefined}>
              <span aria-hidden>0{i + 1}</span>
              <b>{players.find(p => p.id === id)?.name}</b>
              {id === playerId && <small>自分</small>}
              {isHost && <ChevronRight size={18} aria-hidden />}
            </Seat>
          ))}
        </List>
        <p className="cc-mission"><ScanSearch size={22} aria-hidden />警察はヘリ3機で捜索。犯人は11ラウンド逃げ切れば勝利です。</p>
      </section>
    </div>
  );
}
