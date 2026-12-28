import { buildMenuTree, canPlayCard, type Card, type GamePlayerView } from "@bodobako/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Z } from "../../styles/tokens";
import { CardComponent } from "./CardComponent";
import { styles } from "./constants";

// お品書きは全員共通。出せるかどうかは、押された札だけをその時点の具材列で判定する。
const menu = buildMenuTree();
function canPlayAfter(path: Card[], card: Card) {
  let currentNode = menu;
  for (const ingredient of path) {
    const next = currentNode.children.get(ingredient);
    if (!next) return false;
    currentNode = next;
  }
  return canPlayCard({ currentNode }, card);
}

interface HandCardsProps {
  state: GamePlayerView<"sonic-restaurant">;
  playerId: string;
  onCardPlay: (card: Card, index: number) => void;
  compact?: boolean;
  showPath?: boolean;
}

export const HandCards = React.memo(function HandCards({ state, playerId, onCardPlay, compact, showPath }: HandCardsProps) {
  const myHand = state.hands[playerId] ?? [];
  const isFinished = state.finishedOrder.includes(playerId);
  const locked = state.phase !== "playing" || state.finished || isFinished;
  const [rejected, setRejected] = useState<{ index: number; historyLength: number } | null>(null);
  // 直前の手の確定で札が詰まったら、同じ位置に来た別の札を揺らさない。
  const rejectedIndex = rejected?.historyLength === state.playedCardsHistory.length ? rejected.index : null;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    if (!rejected) return;
    const timer = window.setTimeout(() => setRejected(null), 500);
    return () => window.clearTimeout(timer);
  }, [rejected]);

  const play = (card: Card, index: number) => {
    if (locked) return;
    if (!canPlayAfter(state.currentPath, card)) {
      setRejected({ index, historyLength: state.playedCardsHistory.length });
      return;
    }
    setRejected(null);
    onCardPlay(card, index);
  };

  const updateScrollButtons = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setCanScrollLeft(scrollLeft > 1);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(updateScrollButtons);
    observer.observe(scrollRef.current!);
    updateScrollButtons();
    return () => observer.disconnect();
  }, [myHand.length, updateScrollButtons]);

  const scroll = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el?.firstElementChild) return;
    // 小さい画面でも次の札を飛び越さないよう、1枚分を残して送る。
    const amount = compact ? el.clientWidth - el.firstElementChild.clientWidth : 300;
    el.scrollBy({ left: direction * amount });
  };

  return (
    <footer
      className={compact ? "sr-stock" : undefined}
      style={compact ? undefined : { ...styles.handContainer, zIndex: Z.srHandArea }}
    >
      {compact ? (
        <div className="sr-stock-label">
          <span style={{ ...styles.handLabel, position: "static", transform: "none", padding: "var(--sr-label-padding, 2px 14px)" }}>
            自分の手札 {myHand.length}枚
          </span>
          {showPath && state.currentPath.length > 0 && <b>{state.currentPath.join(" ＋ ")}</b>}
        </div>
      ) : (
        <div style={styles.handLabel}>自分の手札</div>
      )}

      {(canScrollLeft || canScrollRight) && (
        <button
          type="button"
          aria-label="手札を左にスクロール"
          className="sr-scroll-btn left-2"
          style={{ zIndex: Z.srScrollBtn }}
          disabled={locked || !canScrollLeft}
          onClick={() => scroll(-1)}
        >
          <ChevronLeft />
        </button>
      )}
      <div
        ref={scrollRef}
        role="group"
        aria-label="自分の手札"
        style={compact ? undefined : styles.handScroll}
        className="sr-hand-scroll"
        onScroll={updateScrollButtons}
      >
        {myHand.map((card, index) => card !== "?" && (
          <CardComponent
            key={`${card}-${index}`}
            card={card}
            size={compact ? "compact" : "normal"}
            disabled={locked}
            isShaking={rejectedIndex === index}
            onClick={() => play(card, index)}
          />
        ))}
        {myHand.length === 0 && (
          <div className="p-4 text-base font-semibold text-gray-500">
            {isFinished ? "上がりました！" : "手札がありません"}
          </div>
        )}
      </div>
      {(canScrollLeft || canScrollRight) && (
        <button
          type="button"
          aria-label="手札を右にスクロール"
          className="sr-scroll-btn right-2"
          style={{ zIndex: Z.srScrollBtn }}
          disabled={locked || !canScrollRight}
          onClick={() => scroll(1)}
        >
          <ChevronRight />
        </button>
      )}
      <span className="sr-only" aria-live="polite">
        {rejectedIndex !== null && `「${myHand[rejectedIndex]}」は今は出せません`}
      </span>
    </footer>
  );
});
