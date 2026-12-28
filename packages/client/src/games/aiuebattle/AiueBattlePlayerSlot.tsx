import type { AiueBattleState } from "@bodobako/shared";
import type { PlayerSlotProps } from "../../components/GameSidebar/PlayerCard";
import { Target } from "lucide-react";
import { useRoom } from "../../context/RoomContext";
import { playerLabelColor } from "../../lib/color";
import { C } from "./constants";
import { PlayerSheet } from "./PlayerSheet";

export function AiueBattlePlayerSlot({ playerId: slotPlayerId, isMe }: PlayerSlotProps) {
  const { gameState } = useRoom();
  const state = (gameState?.gameId === "aiuebattle" ? gameState.state : null) as AiueBattleState | null;
  if (!state) return null;

  // word-input フェーズ
  if (state.phase === "word-input") {
    const hasSubmitted = state.submittedPlayers.includes(slotPlayerId);
    return (
      <div className="text-xs font-semibold mt-0.5" style={{ color: playerLabelColor(hasSubmitted ? "#22c55e" : C.textSub) }}>
        {hasSubmitted ? "✓ 提出済" : "入力中..."}
      </div>
    );
  }

  // topic-select フェーズ
  if (state.phase === "topic-select") {
    const isSelector = state.topicSelectorId === slotPlayerId;
    return (
      <div className="text-xs font-semibold mt-0.5" style={{ color: playerLabelColor(isSelector ? C.warning : C.textSub) }}>
        {isSelector ? <><Target size={12} className="inline mr-1" />お題選択中</> : "待機中"}
      </div>
    );
  }

  return <PlayerSheet state={state} playerId={slotPlayerId} isMe={isMe} />;
}
