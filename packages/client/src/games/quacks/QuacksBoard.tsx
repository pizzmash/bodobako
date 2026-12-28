import { quacks as q, type GameMove } from "@bodobako/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GameResultCard } from "../../components/GameResultCard";
import { useRoom } from "../../context/RoomContext";
import { Choices, DrawConfirmation, DrawControls, type DrawChoice } from "./Choices";
import { Reference } from "./Details";
import { useFeedback } from "./feedback";
import { Defs, SeatMark } from "./Pieces";
import Setup from "./Setup";
import { Table, Waiting } from "./Table";
import { useTable } from "./layout";
import type { Name, Topic, View } from "./rules";
import "./table.css";
import "./panels.css";

function Result({ view, name, review }: { view: View; name: Name; review: () => void }) {
  const ctx = useRoom();
  const { room, playerId, gameResult: result, resultPlayers, rematchRequests } = ctx;
  if (!room || !playerId || !result) return null;
  const exit = result.forfeitedBy;
  const leaver = view.seats.find((p) => p.id === exit?.id);
  const ranks = q.rankings(view.seats);
  const winners = ranks.filter((r) => r.rank === 1).map((r) => r.seat);
  const tieBreak = ranks.some(
    ({ seat: p }, i) => i > 0 && p.score === ranks[i - 1].seat.score && q.end(p) !== q.end(ranks[i - 1].seat),
  );
  const title = exit
    ? (leaver ? q.seatLetter(leaver.index) + "席 " : "") + exit.name + "さんが退出したため終了"
    : winners.length > 1
      ? winners.map((p) => q.seatLetter(p.index)).join("・") + " 共同勝利"
      : q.seatLetter(winners[0].index) + "席 " + name(winners[0]) + "さんの勝利";
  return (
    <div className="qs-result-area">
      <section aria-label="対戦結果" className="qs-results">
        <div className="qs-standings">
          <h2>{exit ? "対戦終了" : "最終順位"}</h2>
          {exit ? (
            <p>
              参加者　
              {view.seats
                .map((p) => q.seatLetter(p.index) + " " + name(p) + (p.id === exit.id ? "（退出）" : ""))
                .join("、")}
            </p>
          ) : (
            <ol>
              {ranks.map(({ seat: p, rank }) => (
                <li key={p.id} data-winner={rank === 1}>
                  <div>
                    <b>{rank}位</b>
                    <SeatMark seat={p.index} />
                    {q.seatLetter(p.index)}
                    <strong>{name(p)}</strong>
                    <b>{p.score}点</b>
                  </div>
                  <small>
                    末尾 #{q.end(p)}　D {p.rights === "E" ? "—" : p.d}　E {p.rights === "D" ? "—" : p.e}　F {p.f}
                  </small>
                </li>
              ))}
            </ol>
          )}
          {!exit && tieBreak && <p>同点のため最後の材料の位置で決定</p>}
          {view.board.round > 0 && (
            <button className="qs-btn" onClick={review}>
              最終盤面
            </button>
          )}
        </div>
        <GameResultCard
          result={exit ? "draw" : winners.some((p) => p.id === playerId) ? "win" : "lose"}
          heading={<h2>{title}</h2>}
          isHost={room.hostId === playerId}
          playerId={playerId}
          resultPlayers={resultPlayers ?? room.players}
          minPlayers={2}
          rematchRequests={rematchRequests}
          onRematch={ctx.startGame}
          onLeave={ctx.leaveRoom}
          onRematchRequest={ctx.requestRematch}
        />
      </section>
    </div>
  );
}

function Game({ view, me }: { view: View; me: q.Seat }) {
  const { room, resultPlayers, gameResult, sendMove, errorMsg, clearError, isSessionCurrent } = useRoom();
  const { root, layout } = useTable(view.seats.length - 1);
  const [review, setReview] = useState(false);
  const [settings, setSettings] = useState(q.defaults);
  const [stack, setStack] = useState<Topic[]>([]);
  const [minimized, setMinimized] = useState<number | null>(null);
  const [pending, setPending] = useState<{ decision: number; choice: DrawChoice } | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const lock = useRef<number | null>(null);
  const restoreAfterMove = useRef(false);
  const current = isSessionCurrent();
  const feedback = useFeedback(view, me, current && !gameResult);
  const decision = view.ticket?.decision;
  const busy = !current || sending === decision;
  const name: Name = (p) =>
    (resultPlayers ?? room?.players)?.find((person) => person.id === p.id)?.name ?? q.seatLetter(p.index);
  const open = (topic: Topic) => setStack((s) => [...s, topic]);
  const setup = view.board.phase === "setup";
  // 設定中のプレビューも、確定前の注文と同様に本人の画面にだけ残す。
  const referenceView =
    setup && me.id === view.board.hostId
      ? { ...view, board: { ...view.board, settings, first: settings.first } }
      : review
        ? { ...view, prompt: null, ticket: null }
        : view;
  const draw = view.prompt?.kind === "draw" || view.prompt?.kind === "signal";
  const confirm = draw && !gameResult && pending?.decision === decision ? pending?.choice : null;
  const choose = !!view.prompt && !draw && !setup && !gameResult;
  const visible = choose && minimized !== decision;
  useLayoutEffect(() => {
    const node = root.current;
    if (busy || stack.length || !node) return;
    if (choose) {
      const target = visible ? ".qs-dialog" : ".qs-controls button";
      node.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
    } else if (restoreAfterMove.current && document.activeElement === document.body) {
      const target =
        node.querySelector<HTMLElement>(".qs-draw .qs-primary:enabled") ?? node.querySelector<HTMLElement>(".qs-top");
      target?.focus({ preventScroll: true });
    }
    restoreAfterMove.current = false;
  }, [visible, choose, busy, stack.length, root, decision]);
  useEffect(() => {
    if (!current || errorMsg || lock.current !== decision) {
      lock.current = null;
      setSending(null);
    }
  }, [decision, current, errorMsg]);
  const send = (cmd: q.Command) => {
    if (!view.ticket || gameResult || !isSessionCurrent() || lock.current === decision) return;
    if (errorMsg) clearError();
    restoreAfterMove.current = true;
    lock.current = view.ticket.decision;
    setSending(view.ticket.decision);
    const move: GameMove<"quacks"> = { ...view.ticket, ...cmd };
    sendMove(move);
  };
  const props = { view, p: me, layout, send, open };
  const controls = review ? (
    <>
      <button className="qs-btn" onClick={() => open({ page: "history" })}>
        履歴
      </button>
      <button className="qs-btn qs-primary" onClick={() => setReview(false)}>
        結果に戻る
      </button>
    </>
  ) : draw ? (
    <DrawControls {...props} ask={(choice) => setPending({ decision: view.ticket!.decision, choice })} />
  ) : choose ? (
    <button className="qs-btn qs-primary" onClick={() => setMinimized(null)}>
      選択に戻る
    </button>
  ) : (
    <Waiting view={view} p={me} />
  );
  return (
    <div
      className={`qs-root qs-${layout.mode}`}
      ref={root}
      data-phase={view.board.phase}
      data-round={view.board.round}
      data-action={view.prompt?.kind}
      data-decision={decision}
      onKeyDownCapture={(e) => {
        if (e.repeat && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <span className="qs-measure" aria-hidden />
      <Defs />
      <div className="qs-play" inert={!!stack.length || (busy && !gameResult)}>
        {gameResult && !review ? (
          <Result view={view} name={name} review={() => setReview(true)} />
        ) : setup ? (
          <Setup
            view={view}
            me={me}
            name={name}
            send={send}
            busy={busy}
            open={open}
            settings={settings}
            set={setSettings}
          />
        ) : (
          <>
            <div className="qs-surface" inert={visible || !!confirm}>
              <Table
                view={view}
                name={name}
                me={me}
                layout={layout}
                open={open}
                controls={controls}
                review={review}
                feedback={feedback}
                connected={current}
                reconnecting={room?.reconnectingPlayerIds}
              />
            </div>
            {confirm && <DrawConfirmation {...props} confirm={confirm} close={() => setPending(null)} />}
            {choose && (
              <div key={decision} hidden={!visible}>
                <Choices {...props} minimize={() => setMinimized(decision ?? null)} />
              </div>
            )}
          </>
        )}
      </div>
      {stack.map((topic, i) => (
        <div key={i} hidden={i !== stack.length - 1} inert={i !== stack.length - 1}>
          <Reference
            topic={topic}
            view={referenceView}
            me={me}
            name={name}
            open={open}
            close={() => setStack([])}
            resume={() => {
              setStack([]);
              setMinimized(null);
            }}
            back={i ? () => setStack((s) => s.slice(0, -1)) : undefined}
          />
        </div>
      ))}
      {busy && !gameResult && (
        <div className="qs-network" role="status">
          {current ? "確定しています" : "再接続中・操作は保留中"}
        </div>
      )}
      {(!busy || gameResult) && errorMsg && (
        <div className="qs-network qs-error" role="alert">
          {errorMsg}
          <button className="qs-btn" onClick={clearError}>
            閉じる
          </button>
        </div>
      )}
    </div>
  );
}

export default function QuacksBoard() {
  const { gameState, playerId, gameResult } = useRoom();
  if (gameState?.gameId !== "quacks") return null;
  const view = gameState.state;
  const me = view.seats.find((p) => p.id === playerId);
  return me ? <Game key={gameResult ? "result" : "playing"} view={view} me={me} /> : null;
}
