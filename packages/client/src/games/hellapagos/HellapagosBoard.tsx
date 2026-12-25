import {
  hellapagos,
  hellapagosCards,
  hellapagosDefinition,
  type HellapagosCommand,
  type HellapagosMove,
  type HellapagosView,
} from "@bodobako/shared";
import { Anchor, LockKeyhole, Radio, Waves } from "lucide-react";
import { useContext, useEffect, useRef } from "react";
import { GameResultCard } from "../../components/GameResultCard";
import { useRoom } from "../../context/RoomContext";
import { Island } from "./context";
import { Art, Instruction, Sheet } from "./island";
import { Panorama } from "./Panorama";
import { Phase } from "./Phase";
import { Hand } from "./Hand";
import "./hellapagos.css";

function Secrets() {
  const { v, name, send } = useContext(Island);
  const peek = v.peeks[0];
  if (!peek) return null;
  const close = () => send({ type: "closePeek", id: peek.id });
  return (
    <Sheet key={peek.id} title={hellapagosCards[peek.source].name} close={close}>
      <h3>
        <LockKeyhole size={16} className="inline" /> あなただけの情報
      </h3>
      <p>
        {peek.target !== undefined
          ? name(peek.target) + "の使用時点の手札"
          : "山札の一番上から順に表示しています。"}
      </p>
      {peek.cards?.map((k, i) => (
        <Instruction key={i} kind={k} />
      ))}
      {peek.cards?.length === 0 && <p>手札はありません。</p>}
      {peek.weather?.map((sky, i) => (
        <p key={i}>
          {i + 1}枚目　{hellapagos.weatherName(sky)}（雨量 {sky === "storm" ? 2 : sky}）
        </p>
      ))}
      <button className="hp-primary hp-bottom" onClick={close}>
        確認して閉じる（再表示不可）
      </button>
    </Sheet>
  );
}

function Finale() {
  const ctx = useRoom();
  const { v, name } = useContext(Island);
  const { room, playerId, gameResult } = ctx;
  if (!room || !gameResult || !playerId) return null;
  const outcome = v.board.outcome;
  const escaped = outcome?.escaped ?? [];
  const won = escaped.includes(v.me);
  const title = !outcome
    ? "対戦打ち切り"
    : won
      ? "島から脱出しました！"
      : escaped.length
        ? "あなたは脱出できませんでした"
        : "全員敗北";
  const lastLine = !outcome
    ? gameResult.reason
    : outcome.reason === "全滅"
      ? "浜辺のたき火が消え、波の音だけが残った。"
      : !escaped.length
        ? "荒波に阻まれ、いかだを出すことはできなかった。"
        : outcome.reason === "嵐で出航"
          ? "嵐を抜けると、雲の切れ間から朝日が差した。"
          : "帆に風を受けて、島が少しずつ遠ざかる。";
  return (
    <section className="hp-finale">
      <GameResultCard
        result={won ? "win" : "lose"}
        heading={
          <div className="hp-epilogue">
            <div className="hp-seal">
              <Anchor size={16} />
              {v.board.day}日目　{outcome?.reason ?? "記録終了"}
            </div>
            {outcome && <Art kind={escaped.length ? "rafts" : "shell"} />}
            <h2>{title}</h2>
            <p>{lastLine}</p>
            {outcome && (
              <div className="hp-escapees">
                脱出者 {escaped.length}／{v.board.seats.length}人
                {escaped.map((i) => (
                  <b key={i}>{name(i)}</b>
                ))}
              </div>
            )}
          </div>
        }
        playerId={playerId}
        isHost={room.hostId === playerId}
        minPlayers={3}
        resultPlayers={ctx.resultPlayers ?? room.players}
        rematchRequests={ctx.rematchRequests}
        onRematchRequest={ctx.requestRematch}
        onRematch={ctx.startGame}
        onLeave={ctx.leaveRoom}
      />
    </section>
  );
}

interface BoardProps {
  photoURLs: Record<string, string | undefined>;
}

function Table({ v, photoURLs }: BoardProps & { v: HellapagosView }) {
  const { room, resultPlayers, sendMove, gameResult, isSessionCurrent, errorMsg, clearError } = useRoom();
  const reconnecting = !isSessionCurrent();
  const { board: b } = v;
  const name = (i: number) =>
    (resultPlayers ?? room?.players)?.find((p) => p.id === b.seats[i]?.id)?.name ?? i + 1 + "番席";
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [gameResult, b.day, b.interrupt?.type]);
  const send = (command: HellapagosCommand) => {
    if (reconnecting || gameResult) return;
    const move: HellapagosMove = { match: b.match, step: b.step, ...command };
    sendMove(move);
  };
  const latest = b.log[0];
  return (
    <Island.Provider value={{ v, name, photoURLs, send }}>
      <div className="hp-board" ref={scroll}>
        <Panorama />
        <main className="hp-wrap" aria-label={`${hellapagosDefinition.name}の対戦`}>
          {reconnecting ? (
            <div className="hp-watch" role="alert">
              <Radio className="inline mr-2" />
              再接続中です。最新の手札を確認しています。
              <button className="hp-trade" onClick={() => window.location.reload()}>
                再読み込み
              </button>
            </div>
          ) : gameResult ? (
            <Finale />
          ) : (
            <>
              {errorMsg && (
                <button role="alert" className="hp-warn" onClick={clearError}>
                  {errorMsg}　閉じる
                </button>
              )}
              <Phase key={"phase" + b.step} />
              {latest && (
                <div className="hp-latest" key={"note" + latest.seq} role="status">
                  <Waves size={16} />
                  <span>
                    {name(b.seats.findIndex((p) => p.id === latest.playerId))}　{latest.message}
                  </span>
                </div>
              )}
              <Hand key={b.interrupt ? "response" : "hand"} />
              <Secrets />
            </>
          )}
          <footer>
            難破船 {v.remaining}枚　・　天候 {12 - b.skies.length}枚　・　
            {b.outcome ? "漂流日誌 完" : hellapagos.storm(b) ? "嵐の最終日" : "嵐は7〜12日目"}
          </footer>
        </main>
      </div>
    </Island.Provider>
  );
}

export default function HellapagosBoard({ photoURLs }: BoardProps) {
  const { gameState, playerId } = useRoom();
  useEffect(() => {
    const previous = document.title;
    document.title = `${hellapagosDefinition.name}｜${previous}`;
    return () => {
      document.title = previous;
    };
  }, []);
  if (gameState?.gameId !== "hellapagos" || gameState.state.board.seats[gameState.state.me]?.id !== playerId)
    return null;
  return <Table v={gameState.state} photoURLs={photoURLs} key={gameState.state.board.match} />;
}
