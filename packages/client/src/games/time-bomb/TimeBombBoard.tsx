import { ArrowRight, Eye, Radio, Trophy, UsersRound, VenetianMask } from "lucide-react";
import { useEffect, useState } from "react";
import { GameResultCard } from "../../components/GameResultCard";
import { useRoom } from "../../context/RoomContext";
import { CutHistory, CutLine, Deck, Guide } from "./Guide";
import { Logo, Pliers, Role, roles, type Move, type Name, type View } from "./pieces";
import { Table } from "./Table";
import "./time-bomb.css";

function Setup({ view, name, playerId, send }: {
  view: View; name: Name; playerId: string; send: (move: Move) => void;
}) {
  const [spy, setSpy] = useState(false);
  const [dealing, setDealing] = useState(false);
  const { errorMsg } = useRoom();
  useEffect(() => {
    if (errorMsg) setDealing(false);
  }, [errorMsg]);
  const host = view.board.hostId;
  const isHost = host === playerId;
  return (
    <div className="tb-center">
      <section className="tb-setup" aria-label="配札の準備">
        <header className="tb-bar">
          <Logo />
          <Guide view={view} includeSpy={spy} />
        </header>
        <div className="tb-brief">
          <div className="tb-intro">
            <img src="/lobby/time-bomb.webp" alt="" width="760" height="504" />
            <div>
              <h1>タイムボム</h1>
              <p>陣営を隠して相談し、誰かの導線を1本切ろう。<span className="inline-block">完全解除か、爆発か。</span></p>
            </div>
          </div>
          <div className="tb-settings">
            <h2>配札の準備<span><UsersRound size={16} aria-hidden />{view.seats.length}人</span></h2>
            {isHost ? (
              <label className="tb-option">
                <VenetianMask size={24} aria-hidden />
                <span>スパイを加える</span>
                <input type="checkbox" disabled={dealing} checked={spy} onChange={e => setSpy(e.target.checked)} />
              </label>
            ) : <p className="tb-host" role="status">{name(host)} がルールを設定中です</p>}
            <p className="tb-option-note">スパイが配られると、時間切れでスパイの単独勝利です。</p>
            {isHost ? (
              <Deck view={view} includeSpy={spy} />
            ) : (
              <div className="tb-order">
                <h3>今回の席順</h3>
                <ol>{view.seats.map(({ id }, i) => <li key={id}><b>{i + 1}</b>{name(id, "besideSeatNumber")}</li>)}</ol>
              </div>
            )}
            <div className="tb-first"><Pliers size={19} />最初のニッパー係 <b>{name(view.seats[0].id)}</b></div>
            {isHost && (
              <button className="tb-primary" disabled={dealing} onClick={() => {
                setDealing(true);
                send({ type: "deal", matchId: view.board.matchId, includeSpy: spy });
              }}>
                設定を確定して配る <ArrowRight size={19} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function Result({ view, name, review }: { view: View; name: Name; review: () => void }) {
  const ctx = useRoom();
  const { room, playerId, gameResult, resultPlayers, rematchRequests } = ctx;
  if (!room || !playerId || !gameResult) return null;
  const { board: { outcome, history, defused }, seats } = view;
  const last = history.at(-1);
  const order = gameResult.ranking ?? seats.map(s => s.id);
  const winners = outcome?.winners ?? [];
  const won = winners.includes(playerId);
  return (
    <div className="tb-center">
      <section className="tb-result" aria-label="対戦結果">
        <GameResultCard
          result={won ? "win" : "lose"}
          heading={outcome ? (
            <div className="tb-summary">
              <div className="tb-reason">{outcome.reason}　解除 {defused} / {seats.length}</div>
              <h2>{winners.length ? `${roles[outcome.faction].label}の勝利` : "全員敗北"}</h2>
              <p>{winners.length
                ? won ? "あなたの勝ちです！" : "あなたの負けです"
                : `勝利条件を満たした${roles[outcome.faction].label}は、誰にも配られていませんでした。`}</p>
              {last && <CutLine cut={last} name={name} />}
              <ol className="tb-standings" aria-label="全員の陣営">
                {order.map(id => {
                  const seat = seats.find(s => s.id === id)!;
                  const winner = winners.includes(id);
                  return (
                    <li key={id} data-winner={winner}>
                      {winner ? <b><Trophy size={14} aria-hidden />勝者</b> : <span>敗者</span>}
                      <strong>{name(id)}{id === playerId && <small>（あなた）</small>}</strong>
                      {seat.role && <Role role={seat.role} />}
                    </li>
                  );
                })}
              </ol>
              <div className="tb-review">
                <button className="tb-tool" onClick={review}><Eye size={17} aria-hidden />最後の盤面</button>
                <CutHistory view={view} name={name} />
              </div>
            </div>
          ) : (
            <div><h2 className="text-xl font-bold">対戦終了</h2>
              <p>{gameResult.forfeitedBy?.name} が退出したため、対戦を終了しました。</p>
            </div>
          )}
          isHost={playerId === room.hostId} playerId={playerId} minPlayers={3}
          onRematch={ctx.startGame} onLeave={ctx.leaveRoom} onRematchRequest={ctx.requestRematch}
          resultPlayers={resultPlayers ?? room.players} rematchRequests={rematchRequests}
        />
      </section>
    </div>
  );
}

export default function TimeBombBoard({ photoURLs }: { photoURLs: Record<string, string | undefined> }) {
  const { room, gameState, gameResult, playerId, resultPlayers, sendMove, isSessionCurrent, errorMsg, clearError } = useRoom();
  // 対戦中に迎えた決着は、最後の導線を各自が見届けてから結果へ進む。
  // 終了済みの対戦を開き直したときは確定した結果から復帰する。
  const [screen, setScreen] = useState<"table" | "result" | "review">(gameResult ? "result" : "table");
  useEffect(() => {
    const previous = document.title;
    document.title = `タイムボム｜${previous}`;
    return () => { document.title = previous; };
  }, []);
  if (!room || !playerId || gameState?.gameId !== "time-bomb") return null;
  const view = gameState.state;
  const players = resultPlayers ?? room.players;
  const name: Name = (id, context) => {
    const label = players.find(p => p.id === id)?.name ?? "プレイヤー";
    if (context === "besideSeatNumber" || !players.some(p => p.id !== id && p.name === label)) return label;
    return `${view.seats.findIndex(s => s.id === id) + 1}番席 ${label}`;
  };
  const send = (move: Move) => {
    if (!isSessionCurrent() || gameResult) return;
    clearError();
    sendMove(move);
  };
  return (
    <main className="tb-board" aria-label="タイムボムの対戦" key={view.board.matchId}>
      {errorMsg && <button className="tb-error" role="alert" onClick={clearError}>{errorMsg}　閉じる</button>}
      {!isSessionCurrent() ? (
        <div className="tb-center" role="status"><Radio className="mb-2" aria-hidden />再接続中です</div>
      ) : gameResult && (gameResult.forfeitedBy || screen === "result") ? (
        <Result view={view} name={name} review={() => setScreen("review")} />
      ) : view.board.phase === "setup" ? (
        <Setup view={view} playerId={playerId} name={name} send={send} />
      ) : (
        <Table view={view} playerId={playerId} name={name} send={send}
          review={screen === "review"} showResult={() => setScreen("result")} photoURLs={photoURLs} />
      )}
    </main>
  );
}
