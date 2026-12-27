import { getWinChips, HYPER_ROBOT_RULES } from "@bodobako/shared";
import { ArrowRight, Clock3, UsersRound } from "lucide-react";
import { useState } from "react";
import { useCompactGame } from "../../hooks/useCompactGame";
import type { TurnProps } from "./BidList";
import { CompactScores } from "./CompactScores";
import { CountInput } from "./CountInput";

interface ConfiguringPanelProps extends TurnProps {
  onStartGame: (winChips: number) => void;
}

export function ConfiguringPanel({ state, playerId, getName, onStartGame }: ConfiguringPanelProps) {
  const playerCount = state.playerIds.length;
  const isHost = state.hostPlayerId === playerId;
  const hostName = getName(state.hostPlayerId);
  const compact = useCompactGame(740);
  const recommended = getWinChips(playerCount);
  const [value, setValue] = useState(String(recommended));
  const max = HYPER_ROBOT_RULES.maxWinChips;
  const count = Number(value);
  const valid = Number.isInteger(count) && count >= 1 && count <= max;

  return (
    <section className="hr-panel hr-config">
      <div className="hr-panel-heading">
        <h2>{isHost ? "ゲーム設定" : "まもなく開始"}</h2>
        {compact ? <CompactScores state={state} playerId={playerId} getName={getName} /> : (
          <span className="flex items-center gap-1.5 text-sm"><UsersRound size={16} />{playerCount}人</span>
        )}
      </div>
      {isHost ? (
        <form className="hr-stack" onSubmit={(e) => { e.preventDefault(); if (valid) onStartGame(count); }}>
          <p className="hr-body">勝利に必要なチップ数</p>
          <CountInput value={value} onChange={setValue} label="勝利に必要なチップ数" max={max} unit="枚" />
          <div className="hr-presets">
            {[...new Set([1, 3, recommended])].map((n) => (
              <button type="button" key={n} aria-pressed={n === count} onClick={() => setValue(String(n))}>
                {n === recommended ? "推奨 " : ""}{n}枚
              </button>
            ))}
          </div>
          {!valid && <p className="hr-error" role="alert">1〜{max}の整数を入力してください</p>}
          <button className="hr-action" disabled={!valid}>ゲーム開始 <ArrowRight size={18} /></button>
        </form>
      ) : (
        <div role="status" className="flex items-center gap-3 text-sm leading-6">
          <Clock3 className="shrink-0 text-teal-300" />
          <div className="min-w-0"><strong className="block truncate">{hostName}</strong>ホストの設定を待っています...</div>
        </div>
      )}
      <p className="hr-tip">壁やほかのロボットにぶつかるまで滑って1手。少ない手数を宣言した人から解答します。</p>
    </section>
  );
}
