import { HYPER_ROBOT_RULES as RULES } from "@bodobako/shared";
import type { HyperRobotMove } from "@bodobako/shared";
import { Check, Flag, Timer, Undo2 } from "lucide-react";
import { useState } from "react";
import { BidList, type TurnProps } from "./BidList";
import { CountInput } from "./CountInput";
import { useDeadline } from "./hooks/useDeadline";

interface BiddingPanelProps extends TurnProps {
  send: (move: HyperRobotMove) => void;
  preview?: boolean;
}

export function BiddingPanel({ state, playerId, getName, send, preview }: BiddingPanelProps) {
  const bid = state.bids.find((b) => b.playerId === playerId);
  const [input, setInput] = useState(String(bid?.count ?? 1));
  const seconds = useDeadline(state.deadlineAt, state.serverNow, preview);
  const confirmed = state.confirmedBidders.includes(playerId);
  const ready = state.confirmedBidders.length;
  const count = Number(input);
  const max = bid?.count ?? RULES.maxBid;
  const valid = Number.isInteger(count) && count >= 1 && count <= max;
  const editing = !!bid && count !== bid.count;
  const canBid = valid && (!bid || editing);
  const closed = seconds === 0 || !state.biddingOpen;
  const hint = !bid ? "何手でゴールできますか？"
    : bid.count === 1 ? "現在 1手 ・ 最少の手数です"
    : `現在 ${bid.count}手 ・ 少ない手数に更新できます`;

  return (
    <section className="hr-panel hr-bidding">
      <div>
        <div className="hr-panel-heading">
          <h2>{state.isRetry ? "再宣言ラウンド" : "宣言フェーズ"}</h2>
          {(seconds !== null || ready > 0) && (
            <span className="hr-compact-ready">
              {state.bids.length ? `最少 ${state.bids[0].count}手` : `パス ${ready} / ${state.playerIds.length}`}
            </span>
          )}
          {seconds == null ? <span className="hr-body hr-time-hint">最初の宣言で計時開始</span> : (
            <strong className="hr-clock" role="timer" data-urgent={seconds <= 10}>
              <Timer size={17} />{seconds > 0 ? `${seconds}秒` : "締め切り"}
            </strong>
          )}
        </div>
        {seconds != null && (
          <div className="hr-meter" data-urgent={seconds <= 10}>
            <div style={{ width: `${Math.min(seconds / (RULES.biddingMs / 1000), 1) * 100}%` }} />
          </div>
        )}
      </div>

      {confirmed ? (
        <div className="hr-stack">
          <div className="hr-ready" role="status">
            {bid ? <Check size={19} /> : <Flag size={18} />}
            {bid ? `${bid.count}手で確定しました` : "今回はパスしました"}
          </div>
          <button className="hr-secondary" disabled={closed} onClick={() => send({ type: "unconfirm-bid" })}>
            <Undo2 size={16} />{bid ? "確定を取り消す" : "パスを取り消す"}
          </button>
        </div>
      ) : (
        <form className="hr-stack hr-bid-form" onSubmit={(e) => {
          e.preventDefault();
          if (canBid && !closed) send({ type: "bid", count });
        }}>
          <p className={valid ? "hr-body" : "hr-error"} aria-live="polite">
            {valid ? hint : max === 1 ? "1手より少なくできません" : `1〜${max}の整数を入力してください`}
          </p>
          <div className="hr-bid-input">
            <CountInput value={input} onChange={setInput} max={max} unit="手" label="宣言手数" />
            <button className="hr-action" disabled={closed || !canBid}>
              {bid ? "更新" : "宣言する"}
            </button>
          </div>
          {editing ? (
            <button type="button" className="hr-secondary" aria-label={`${bid.count}手に戻す`} onClick={() => setInput(String(bid.count))}>
              <Undo2 size={16} /><span className="hr-optional">{bid.count}手に</span>戻す
            </button>
          ) : bid ? (
            <button type="button" className="hr-action" aria-label={`宣言を確定する（${bid.count}手）`} disabled={closed} onClick={() => send({ type: "confirm-bid" })}>
              <Check size={18} /><span className="hr-optional">{bid.count}手で</span>確定する
            </button>
          ) : (
            <button type="button" className="hr-secondary" aria-label="今回はパス" disabled={closed} onClick={() => send({ type: "pass" })}>
              <Flag size={16} /><span className="hr-optional">今回は</span>パス
            </button>
          )}
        </form>
      )}
      <p className="hr-tip">
        {state.bids.length
          ? "全員の確定・パスで解答開始。時間切れでも宣言は有効です。"
          : "全員がパスすると次の目標に進みます。"}
      </p>
      <BidList state={state} playerId={playerId} getName={getName} />
    </section>
  );
}
