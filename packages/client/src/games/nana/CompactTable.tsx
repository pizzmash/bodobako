import type { NanaStateView } from "@bodobako/shared";
import { BookOpen } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PlayingCard } from "../../components/PlayingCard";
import { GameDialog } from "../../components/ui/GameDialog";
import { C, FONT } from "./constants";
import { OpponentArea } from "./OpponentArea";

interface CompactTableProps {
  state: NanaStateView;
  finished: boolean;
  playerId: string;
  getName: (id: string) => string;
  getPlayerColor: (id: string) => string;
  onFlipHand: (id: string, position: "min" | "max") => void;
  history: ReactNode;
  field: ReactNode;
  prompt: ReactNode;
  hand: ReactNode;
}

export function CompactTable({
  state, finished, playerId, getName, getPlayerColor, onFlipHand, history, field, prompt, hand,
}: CompactTableProps) {
  const [rules, setRules] = useState(false);
  const current = state.playerIds[state.currentPlayerIndex];
  const isMyTurn = current === playerId && !finished;
  const { pendingResult, turnFlips } = state;

  return (
    <main className="nana-compact" style={{ background: C.bg, fontFamily: FONT }} aria-label="ナナの対戦" inert={finished}>
      <div className="nana-table" data-players={state.playerIds.length}>
        <div className="nana-status">
          <button className="nana-book" aria-label="ナナの遊び方" onClick={() => setRules(true)}>
            <BookOpen size={21} />
            <span>遊び方</span>
          </button>
          <div role="status" className="min-w-0">
            <strong className="flex whitespace-nowrap">
              {isMyTurn ? "あなたの番" : <><span className="truncate">{getName(current)}</span><span className="shrink-0">の番</span></>}
            </strong>
            <p className="text-xs text-stone-600">
              {pendingResult ? "確認待ち" : isMyTurn ? `${turnFlips.length + 1}枚目を選ぶ` : "選択中"}
            </p>
          </div>
        </div>
        {history}

        <section className="nana-opponents" aria-label="相手の手札">
          {state.playerIds.filter(pid => pid !== playerId).map(pid => (
            <OpponentArea
              key={pid}
              pid={pid}
              name={getName(pid)}
              state={state}
              isMyTurn={isMyTurn}
              isCurrentPlayer={current === pid}
              playerColor={getPlayerColor(pid)}
              onFlip={position => onFlipHand(pid, position)}
            />
          ))}
        </section>
        <section className="nana-field" aria-label="場札">{field}</section>
        <div className="nana-prompt">{prompt}</div>
        {hand}
      </div>
      {rules && !finished && (
        <GameDialog title="ナナの遊び方" onClose={() => setRules(false)}>
          <p className="mb-2 text-sm leading-relaxed">場札、または誰かの手札の最小（MIN）・最大（MAX）をめくり、同じ数字を3枚そろえて1セット獲得します。自分の手札も選べます。</p>
          <p className="text-sm leading-relaxed">7のセット、合計か差が7になる2セット、または好きな3セットで勝利です。</p>
          <button onClick={() => setRules(false)} className="mt-4 min-h-11 rounded-xl bg-amber-100 font-bold text-amber-950">閉じる</button>
        </GameDialog>
      )}
    </main>
  );
}

/** セットの数だけでは勝敗が決まらないため、そろえた数字そのものを並べる。 */
export function CollectedSets({ state, playerId, getName, getPlayerColor }: Pick<CompactTableProps,
  "state" | "playerId" | "getName" | "getPlayerColor">) {
  return (
    <section aria-label="みんなの獲得セット" className="bg-amber-50 px-3 py-1.5 text-sm text-stone-800 shadow-md">
      <h2 className="mb-0.5 text-center text-xs font-bold text-amber-900">そろえたセット</h2>
      <ul className="divide-y divide-amber-900/20">
        {state.playerIds.map(id => (
          <li key={id} className="flex h-8 items-center gap-1.5">
            <PlayingCard faceDown width={14} height={19} backColor={getPlayerColor(id)} className="shrink-0"
              style={{ borderRadius: 3, borderWidth: 1, backgroundSize: "6px 6px", backgroundPosition: "0 0, 3px 3px" }} />
            <strong className="mr-auto truncate">{id === playerId ? "あなた" : getName(id)}</strong>
            {state.collectedSets[id].length ? state.collectedSets[id].map(n => (
              <PlayingCard key={n} label={n} width={22} height={27} borderColor="#f3ad49" textColor="#93430d"
                style={{ borderRadius: 4, fontSize: 13 }} className="shrink-0" />
            )) : <span className="shrink-0 text-xs text-stone-500">なし</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
