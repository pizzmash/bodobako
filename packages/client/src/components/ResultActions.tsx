import type { Player } from "@bodobako/shared";
import { useState } from "react";
import { RematchConfirmModal } from "./RematchConfirmModal";

export interface ResultActionsProps {
  isHost: boolean;
  onRematch: () => void;
  onLeave: () => void;
  playerId?: string;
  rematchRequests?: string[];
  resultPlayers?: Player[];
  /** ゲームの最小プレイ人数（GameDefinition.minPlayers）。省略時は 2 */
  minPlayers?: number;
  rematchUnavailableReason?: string;
  onRematchRequest?: () => void;
}

export function ResultActions({
  isHost, playerId, rematchRequests = [], resultPlayers = [], minPlayers = 2,
  onRematch, onRematchRequest, onLeave, hostLabel, rematchUnavailableReason,
}: ResultActionsProps & { hostLabel?: string }) {
  const [confirming, setConfirming] = useState(false);
  const requested = playerId && rematchRequests.includes(playerId);
  const canRequest = isHost || (!requested && onRematchRequest);

  const handleRematch = () => {
    if (!onRematchRequest) return onRematch();
    onRematchRequest();
    if (isHost) setConfirming(true);
  };

  return (
    <>
      <div className="bb-result-actions" data-result-actions>
        {rematchUnavailableReason ? (
          <p className="bb-note">{rematchUnavailableReason}</p>
        ) : canRequest ? (
          <button
            type="button"
            onClick={handleRematch}
            aria-label={isHost ? hostLabel ?? "再戦する" : "再戦を希望する"}
          >
            {isHost ? hostLabel ?? "再戦" : "再戦を希望する"}
          </button>
        ) : <div>ホスト待ち...</div>}
        <button type="button" onClick={onLeave} aria-label="ロビーに戻る">ロビーに戻る</button>
      </div>
      {confirming && !rematchUnavailableReason && (
        <RematchConfirmModal
          rematchRequests={rematchRequests}
          allPlayers={resultPlayers}
          playerId={playerId ?? null}
          minPlayers={minPlayers}
          onConfirm={() => {
            setConfirming(false);
            onRematch();
          }}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
