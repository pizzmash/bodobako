import { Ban, Check, ScanEye } from "lucide-react";
import { useState } from "react";
import { useParticipantProfiles } from "../../components/AppHeader/hooks/useParticipantProfiles";
import { Avatar } from "../../components/ui/Avatar";
import { eventInfo, nameOf, type TableProps } from "./nyaUtils";
import { EventBadge } from "./WorkshopArt";

/** シロクマと投票は、候補を選んでから本人の名前を再確認して送信する。 */
export function VoteView({ state, myId, players, onMove }: TableProps) {
  const [profiles] = useParticipantProfiles(players);
  const [candidate, setCandidate] = useState<string | null>(null);
  const vote = state.phase === "vote";
  const voted = state.votes?.[myId];
  const selected = voted ?? candidate;
  const hasVote = voted != null;
  const empty = selected && (selected === myId ? state.myHand.length : state.otherHandCounts[selected]) === 0;
  const choose = (id: string) => setCandidate(candidate === id ? null : id);
  function submit() {
    if (hasVote || !candidate) return;
    onMove(vote ? { type: "vote", target: candidate } : { type: "shirokuma-target", playerId: candidate });
  }

  return (
    <div className="nya-choose">
      <div className="nya-task">
        {vote ? <ScanEye size={34} /> : <EventBadge event="shirokuma" />}
        <div>
          <h3>{vote ? "アサシンは誰ですか？" : "シロクマ　1人を指名"}</h3>
          <p>{vote ? Object.keys(state.votes ?? {}).length + " / " + state.playerOrder.length + " 人 投票済み" : eventInfo.shirokuma.text}</p>
        </div>
      </div>
      <div className="nya-names" role="group" aria-label={vote ? "投票先" : "指名候補"}>
        {state.playerOrder.map(id => {
          const player = players.find(p => p.id === id);
          const name = player?.name ?? "相手";
          return (
            <button key={id} disabled={hasVote} aria-pressed={id === selected} title={name} onClick={() => choose(id)}>
              <Avatar photoURL={player?.userId ? profiles[player.userId]?.photoURL : undefined} displayName={name} size={24} />
              <b className="truncate">{name}</b>
              {id === myId && <small>自分</small>}
              {vote ? (state.votes?.[id] !== undefined && <Check size={16} aria-label="投票済" />)
                : <small>{id === myId ? state.myHand.length : state.otherHandCounts[id]}枚</small>}
            </button>
          );
        })}
        {vote && (
          <button disabled={hasVote} aria-label="無投票（アサシンはいないと思う）"
            aria-pressed={selected === "none"} onClick={() => choose("none")}>
            <Ban size={18} />無投票
          </button>
        )}
      </div>
      {!vote && empty && <p role="alert">手札が0枚の人を指名すると修理に失敗します。</p>}
      {hasVote ? <p role="status">投票済み。他のプレイヤーを待っています…</p> : (
        <button className="nya-primary" disabled={!candidate} onClick={submit}>
          {candidate === "none" ? "無投票で確定" : candidate
            ? <><span className="truncate">{nameOf(players, candidate)}</span>{vote ? "に投票" : "を指名"}</>
            : vote ? "投票先を選んでください" : "指名する人を選んでください"}
        </button>
      )}
    </div>
  );
}
