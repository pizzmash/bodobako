import type { GameMove, GamePlayerView } from "@bodobako/shared";
import { ArrowUpLeft, ArrowUpRight, CircleHelp, DoorOpen, X } from "lucide-react";
import { useEffect, useState } from "react";
import { GameResultOverlay } from "../../components/GameResultOverlay";
import { Action } from "../../components/ui/Action";
import { Modal } from "../../components/ui/Modal";
import { useRoom } from "../../context/RoomContext";
import { useCompactGame } from "../../hooks/useCompactGame";
import { Spirit } from "./Spirit";
import { useMediaQuery } from "../../hooks/useBreakpoint";
import "./board.css";

type View = GamePlayerView<"geister">;
type Color = View["pieces"][number]["color"];

function Rules({ close }: { close: () => void }) {
  return (
    <Modal title="ガイスターの遊び方" onClose={close}>
      <div className="bb-modal-head">
        <h2>ガイスターの遊び方</h2>
        <Action kind="icon" aria-label="遊び方を閉じる" onClick={close}><X size={18} /></Action>
      </div>
      <div className="space-y-3 text-sm leading-relaxed">
        <p>青と赤を4体ずつ並べます。自分の駒を2つ選ぶと入れ替わります。相手の駒は捕まえるまで白く見えます。</p>
        <p>交互に1体を上下左右に1マス動かします。相手のいるマスに進むとその駒を捕まえます。味方のマスには進めません。</p>
        <h3 className="font-bold">勝つ方法は3つ</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>相手の青を4体捕まえる。</li>
          <li>自分の赤を4体取らせる。</li>
          <li>自分の青を左上か右上の出口に運び、次の自分の番にその青を選んで「脱出する」を押す。</li>
        </ul>
        <p className="bb-note">同じ手番と配置が4回現れるか、合計300手で決着しなければ引き分けです。</p>
      </div>
    </Modal>
  );
}

type Piece = View["pieces"][number];

function Captures({ name, first, taken, current }: {
  name: string; first: boolean; taken: Piece[]; current?: Piece;
}) {
  return (
    <div className="gei-count">
      <strong className="min-w-0 truncate" title={name}>{name}</strong>
      <span className="gei-side bb-muted">{first ? "先手" : "後手"}</span>
      <span className="gei-caption bb-muted ml-auto">捕まえた駒</span>
      <span className="gei-tray" role="group" aria-label={name + "が捕まえた駒"}>
        {!taken.length && <span className="bb-muted">なし</span>}
        {taken.map((piece, i) => (
          <span key={piece.capturedAt?.ply ?? -i} className={piece === current ? "gei-add" : undefined}>
            <Spirit color={piece.color} />
            <span className="sr-only">{piece.color === "blue" ? "青" : "赤"}</span>
          </span>
        ))}
      </span>
    </div>
  );
}

function Table({ s, me }: { s: View; me: string }) {
  const { room, gameResult, sendMove, resultPlayers } = useRoom();
  const compact = useCompactGame(590);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  // 初回表示・復帰時の捕獲は再生済み。CPUの即応で続いた捕獲も手順通りに見せる。
  const [played, setPlayed] = useState(s.ply);
  const captures = s.pieces.filter(p => p.pos === null)
    .sort((a, b) => (a.capturedAt?.ply ?? 0) - (b.capturedAt?.ply ?? 0));
  const current = reduced ? undefined : captures.find(p => (p.capturedAt?.ply ?? 0) > played);
  const event = current?.capturedAt;
  const step = reduced ? s.ply : event?.ply;
  useEffect(() => {
    if (step === undefined || step <= played) return;
    const timer = window.setTimeout(() => setPlayed(step), reduced ? 0 : 1350);
    return () => window.clearTimeout(timer);
  }, [step, played, reduced]);
  const visible = captures.filter(p => !event || (p.capturedAt?.ply ?? 0) <= event.ply);
  const [review, setReview] = useState(false);
  const [help, setHelp] = useState(false);
  const [selected, select] = useState<number | null>(null);
  const [blue, setBlue] = useState(() => s.pieces.flatMap((p, i) =>
    p.owner === me && p.color === "blue" ? [i % 8] : []));
  const send = (move: GameMove<"geister">) => {
    select(null);
    sendMove(move);
  };
  const other = s.order.find(id => id !== me)!;
  const rival = (resultPlayers ?? room?.players)?.find(p => p.id === other);
  const opponent = rival?.name ?? "相手";
  const reverse = s.order[1] === me;
  const placing = !gameResult && !s.ready.includes(me);
  const turn = !gameResult && s.turn === me;
  const options = turn ? s.legal.filter(m => m.from === selected) : [];
  const escape = options.some(m => m.to === -1);
  const slot = (pos: number) => s.pieces.findIndex(p => p.pos === pos) % 8;
  const click = (pos: number, destination: boolean) => {
    if (destination && selected !== null) {
      send({ type: "move", from: selected, to: pos, ply: s.ply });
    } else if (placing && selected !== null) {
      const a = slot(selected);
      const b = slot(pos);
      setBlue(blue.map(i => i === a ? b : i === b ? a : i));
      select(null);
    } else {
      select(selected === pos ? null : pos);
    }
  };
  const status = gameResult || s.result ? "対局終了" : placing ? "おばけを配置" :
    s.ready.length < 2 ? "相手の配置待ち" : turn ? "あなたの番" : rival?.kind === "cpu" ? "CPUの番" : "相手の番";
  // 即座に応手が届いても、自分が捕まえた色を次の手を選ぶまで残す。
  const recent = turn && s.log[1]?.capture ? s.log[1] : s.log[0];
  const hint = gameResult ? "白枠は相手の駒" : placing ? (selected === null ? "2体を選んで入れ替え" : "入れ替える駒を選択") :
    s.ready.length < 2 ? "配置を確定しました" :
    escape ? "脱出か、破線のマスへ移動" :
    turn && selected !== null ? "破線のマスを選んで移動" :
    recent?.capture ? (recent.playerId === me ? "あなたが" : "相手が") + (recent.capture === "blue" ? "青" : "赤") + "を捕まえました" :
    turn ? "動かすおばけを選択" : "相手の手を待っています";
  const showResult = !!gameResult && !review && !(s.result && event);
  const winner = gameResult?.ranking?.[0];
  return (
    <section className="bb gei-table" data-compact={compact || undefined}>
      <div className="gei-layout" inert={showResult}>
        <div className="gei-head">
          <div className="min-w-0 grow" role="status">
            <h2 className="font-bold tracking-tight">{status}</h2>
            <p className="bb-note">{hint}</p>
          </div>
          {!gameResult && <Action kind="icon" aria-label="遊び方" onClick={() => setHelp(true)}><CircleHelp size={20} /></Action>}
        </div>
        <Captures name={opponent} first={reverse} taken={visible.filter(p => p.owner === me)} current={current} />
        <div className="gei-board" role="group" aria-label="ガイスターの盤面">
          {Array.from({ length: 36 }, (_, cell) => {
            const pos = reverse ? 35 - cell : cell;
            const piece = s.pieces.find(p => p.pos === pos);
            const reveal = event?.to === pos;
            const offset = reveal ? (event.from - pos) * (reverse ? -1 : 1) : 0;
            const translate = Math.abs(offset) === 1 ? `${offset * 100}% 0` : `0 ${offset / 6 * 100}%`;
            const mine = piece?.owner === me;
            const color: Color = placing && mine ? (blue.includes(slot(pos)) ? "blue" : "red") : piece?.color ?? null;
            const destination = options.some(m => m.to === pos);
            const playable = mine && (placing || (turn && s.legal.some(m => m.from === pos)));
            const label = piece ? (mine ? "自分の" : "相手の") + (color === "blue" ? "青" : color === "red" ? "赤" : "おばけ") : "空き";
            const exit = cell === 0 || cell === 5;
            const coord = "ABCDEF"[pos % 6] + (Math.floor(pos / 6) + 1);
            return (
              <button key={pos} type="button" className="gei-cell" data-pos={pos}
                aria-label={[coord, label, exit && "出口", destination && "移動先"].filter(Boolean).join(" ")}
                aria-pressed={playable ? selected === pos : undefined}
                data-opponent={!!gameResult && !!piece && !mine || undefined}
                data-exit={exit || undefined} data-target={destination || undefined}
                data-last={s.last?.from === pos || s.last?.to === pos || undefined}
                disabled={!!gameResult || !(playable || destination)} onClick={() => click(pos, destination)}>
                {exit && (cell === 0 ? <ArrowUpLeft aria-hidden /> : <ArrowUpRight aria-hidden />)}
                {piece && (reveal && event.ply === s.ply
                  ? <span className="gei-arrive" style={{ translate }}>
                      <Spirit color={color} />
                    </span>
                  : <Spirit color={color} />)}
                {reveal && current && <span key={event.ply} className="gei-reveal" aria-hidden>
                  <Spirit color={current.color} />
                </span>}
                {cell % 6 === 0 && <span className="gei-rank">{coord[1]}</span>}
                {cell >= 30 && <span className="gei-file">{coord[0]}</span>}
              </button>
            );
          })}
        </div>
        <Captures name="あなた" first={!reverse} taken={visible.filter(p => p.owner === other)} current={current} />
        <div className="gei-actions">
          {placing && <Action onClick={() => send({ type: "setup", blue })}>配置を確定</Action>}
          {escape && selected !== null && (
            <Action onClick={() => send({ type: "move", from: selected, to: -1, ply: s.ply })}>
              <DoorOpen size={18} aria-hidden />脱出する
            </Action>
          )}
          {gameResult && review && <Action onClick={() => setReview(false)}>結果に戻る</Action>}
          {!gameResult && !placing && !escape && <p className="bb-note">
            {turn && s.legal.some(m => m.to === -1) ? "出口にいる青を選ぶと脱出できます" :
              s.ply ? `${s.ply}手目　${s.log[0].playerId === me ? "あなた" : "相手"}　${s.log[0].message}` :
              "青のおばけを上の出口から逃がそう"}
          </p>}
        </div>
      </div>
      {help && !gameResult && <Rules close={() => setHelp(false)} />}
      {showResult && gameResult && (
        <GameResultOverlay heading={<div>
          <h2 className="text-xl font-bold">{!winner ? "引き分けです" : winner === me ? "あなたの勝ちです！" : opponent + " の勝ちです"}</h2>
          <p className="bb-note mt-2">{gameResult.reason}</p>
          {s.result && <Action kind="text" small onClick={() => setReview(true)}>最終盤面を見る</Action>}
        </div>} />
      )}
    </section>
  );
}

export default function Board() {
  const { gameState, playerId } = useRoom();
  if (gameState?.gameId !== "geister" || !playerId) return null;
  return <Table key={playerId} s={gameState.state} me={playerId} />;
}
