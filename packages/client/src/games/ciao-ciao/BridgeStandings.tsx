import type { CiaoCiaoStateView } from "@bodobako/shared";
import { Star } from "lucide-react";
import { Avatar } from "../../components/ui/Avatar";
import { Meeple } from "./Meeple";

interface StandingsProps {
  state: CiaoCiaoStateView;
  final: boolean;
  playerId: string;
  getName: (pid: string) => string;
  photoURLs: Record<string, string | undefined>;
  getMeepleColor: (pid: string) => string;
}

export function BridgeStandings({ state, final, playerId, getName, photoURLs, getMeepleColor }: StandingsProps) {
  const activeIndex = state.currentChallengerIndex ?? state.currentPlayerIndex;
  return (
    <section
      aria-label={final ? "最終得点" : "橋の位置と得点"}
      className="ciao-standings"
      data-final={final || undefined}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">プレイヤー</th>
            {!final && <th scope="col">位置</th>}
            {!final && <th scope="col">予備</th>}
            <th scope="col">ゴール</th>
            <th scope="col">得点</th>
          </tr>
        </thead>
        <tbody>
          {state.playerIds.map((id, i) => {
            const name = getName(id);
            const color = getMeepleColor(id);
            const score = state.goalSlots.reduce((sum, s) => sum + (s.playerId === id ? s.slot : 0), 0);
            const position = state.bridgePositions[id];
            const goals = state.goals[id];
            const out = position === null && !goals && !state.stocks[id];
            return (
              <tr
                key={id}
                aria-current={i === activeIndex && !state.finished}
                data-winner={state.winnerId === id || undefined}
                className={out ? "opacity-60" : ""}
              >
                <th scope="row">
                  <div className="flex items-center min-w-0">
                    {final ? (
                      <span
                        aria-hidden
                        className="ml-0.5 mr-2 shrink-0 rounded-full"
                        style={{ boxShadow: `0 0 0 2px ${color}` }}
                      >
                        <Avatar photoURL={photoURLs[id]} displayName={name} size={24} />
                      </span>
                    ) : (
                      <Meeple color={color} size={22} />
                    )}
                    <span className="truncate">{id === playerId ? "あなた" : name}</span>
                  </div>
                </th>
                {!final && <td>{out ? "脱落" : position === null ? "橋上なし" : position === 0 ? "START" : `${position}マス`}</td>}
                {!final && <td>{state.stocks[id]}</td>}
                <td>
                  <div className="flex justify-center" role="img" aria-label={`ゴール ${goals}個`}>
                    {[1, 2, 3].map(n => (
                      <Star key={n} size={14} fill={n <= goals ? "#ffce54" : "none"} color={n <= goals ? "#fff3b6" : "#9aaf98"} />
                    ))}
                  </div>
                </td>
                <td>{score}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
