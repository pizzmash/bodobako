import { MENUS, type Card, type GamePlayerView, type Player } from "@bodobako/shared";
import { BookOpen, X } from "lucide-react";
import { useState } from "react";
import { CenterTable } from "./CenterTable";
import { CompletedDishBanner } from "./CompletedDishBanner";
import { styles } from "./constants";
import { HandCards } from "./HandCards";

interface CompactTableProps {
  state: GamePlayerView<"sonic-restaurant">;
  players: Player[];
  lastPlayedCard: Card | null;
  playerId: string;
  onCardPlay: (card: Card, index: number) => void;
}

function Order({ state, lastPlayedCard }: Pick<CompactTableProps, "state" | "lastPlayedCard">) {
  const { currentPath, lastCompletedMenu, playedCardsHistory } = state;
  const canceled = playedCardsHistory.at(-1) === "とりけし";
  return (
    <div className="sr-order">
      <CenterTable state={state} lastPlayedCard={lastPlayedCard} compact />
      <div className="sr-order-info" role="status">
        {lastCompletedMenu ? (
          <CompletedDishBanner compact dishName={lastCompletedMenu.name} />
        ) : currentPath.length ? (
          <p>{currentPath.join(" ＋ ")}</p>
        ) : canceled ? (
          <p>とりけしを使いました</p>
        ) : (
          <strong>カードを出してください</strong>
        )}
      </div>
    </div>
  );
}

export function CompactTable({ state, players, playerId, onCardPlay, lastPlayedCard }: CompactTableProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = menuOpen ? "閉じる" : "お品書き";
  return (
    <main className="sr-compact">
      <div className="sr-counter">
        <div className="sr-sign">
          <button
            type="button"
            style={styles.titleSign}
            aria-label={toggle}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            disabled={state.phase === "countdown"}
          >
            <span style={styles.titleInner}>
              <span style={{ ...styles.titleMain, fontSize: "var(--sr-sign-size, 1.125rem)" }}>音速飯点</span>
              <span className="sr-toggle">
                {menuOpen ? <X size={14} /> : <BookOpen size={14} />}
                {toggle}
              </span>
            </span>
          </button>
        </div>
        <ul className="sr-other-hands" aria-label="相手の手札">
          {players.filter(p => p.id !== playerId).map(p => {
            const rank = state.finishedOrder.indexOf(p.id) + 1;
            return (
              <li key={p.id}>
                <span className="truncate" title={p.name}>{p.name}</span>
                <b>
                  {rank ? `${rank}位` : (
                    <><i className="sr-chinese-pattern" aria-hidden="true" />{state.hands[p.id]?.length ?? 0}枚</>
                  )}
                </b>
              </li>
            );
          })}
        </ul>
      </div>
      {menuOpen ? (
        <ul className="sr-recipes" aria-label="お品書き">
          {MENUS.map(([cards, name]) => (
            <li key={name}>
              <b>{name}</b>
              <span>{cards.join(" ＋ ")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Order state={state} lastPlayedCard={lastPlayedCard} />
      )}
      <HandCards compact showPath={menuOpen} state={state} playerId={playerId} onCardPlay={onCardPlay} />
    </main>
  );
}
