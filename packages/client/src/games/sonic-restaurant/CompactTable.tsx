import {
  CARD_COUNTS, MENUS, canPlayCard,
  type Card, type GamePlayerView, type MenuTreeNode, type Player,
} from "@bodobako/shared";
import { BookOpen, Check, X } from "lucide-react";
import { useState } from "react";
import { CardComponent } from "./CardComponent";
import { CenterTable } from "./CenterTable";
import { CompletedDishBanner } from "./CompletedDishBanner";
import { styles } from "./constants";

type State = GamePlayerView<"sonic-restaurant"> & { currentNode: MenuTreeNode };
const ingredients = Object.keys(CARD_COUNTS) as Card[];

interface CompactTableProps {
  state: State;
  players: Player[];
  lastPlayedCard: Card | null;
  playerId: string;
  onCardPlay: (card: Card, index: number) => void;
}

/** 同じ具材は1か所に固定する。場が変わっても指の下の具材が入れ替わらない。 */
function CompactHand({ state, playerId, onCardPlay }: Omit<CompactTableProps, "players" | "lastPlayedCard">) {
  const hand = state.hands[playerId] ?? [];
  const finished = state.finishedOrder.includes(playerId);
  const groups = new Map<Card, { index: number; count: number }>();
  hand.forEach((card, index) => {
    if (card === "?") return;
    const group = groups.get(card);
    if (group) group.count++;
    else groups.set(card, { index, count: 1 });
  });
  const playable = [...groups.keys()].some(card => canPlayCard(state, card));

  const path = state.currentPath.join(" ＋ ");
  const notice = finished ? "上がり" : !playable ? "出せる札なし" : "";

  return (
    <footer className="sr-stock" aria-label="自分の手札">
      <div className="sr-stock-label">
        <span style={{ ...styles.handLabel, position: "static", transform: "none", padding: "var(--sr-label-padding, 2px 14px)" }}>
          {notice ? `残り${hand.length}枚・${notice}` : `自分の手札 ${hand.length}枚`}
        </span>
        {(path || !notice) && <b>{path || "色付きの札をタップ"}</b>}
      </div>
      <div className="sr-stock-grid">
        {ingredients.map(card => {
          const group = groups.get(card);
          const count = group?.count ?? 0;
          return (
            <CardComponent
              key={card}
              card={card}
              size="compact"
              count={count}
              disabled={!group || state.finished || finished || state.phase !== "playing" || !canPlayCard(state, card)}
              onClick={() => group && onCardPlay(card, group.index)}
            />
          );
        })}
      </div>
    </footer>
  );
}

function Order({ state, lastPlayedCard }: Pick<CompactTableProps, "state" | "lastPlayedCard">) {
  const { currentPath, lastCompletedMenu, currentNode, playedCardsHistory } = state;
  const canceled = playedCardsHistory.at(-1) === "とりけし";
  return (
    <div className="sr-order" role="status">
      <CenterTable state={state} lastPlayedCard={lastPlayedCard} compact />
      <div className="sr-order-info" key={playedCardsHistory.length}>
        {lastCompletedMenu ? (
          <CompletedDishBanner compact dishName={lastCompletedMenu.name} />
        ) : currentPath.length ? (
          <>
            <span className="sr-only">{currentPath.join(" ＋ ")}、</span>
            <strong>作れる料理</strong>
            <p>{currentNode.possibleMenus.map(name => <span key={name}>{name}</span>)}</p>
          </>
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
          {MENUS.map(([cards, name]) => {
            const possible = state.currentNode.possibleMenus.includes(name);
            return (
              <li key={name} data-possible={possible}>
                <b className="flex items-center gap-1">
                  {possible && <Check size={14} aria-label="作れる料理" />}
                  {name}
                </b>
                <span>{cards.join(" ＋ ")}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Order state={state} lastPlayedCard={lastPlayedCard} />
      )}
      <CompactHand state={state} playerId={playerId} onCardPlay={onCardPlay} />
    </main>
  );
}
