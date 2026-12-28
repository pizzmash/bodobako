import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "../../components/ui/Avatar";
import { useMediaQuery } from "../../hooks/useBreakpoint";
import { useCompactGame } from "../../hooks/useCompactGame";
import { CutHistory, CutLine, Guide } from "./Guide";
import { Logo, Pliers, Role, WireCounts, wires, type Move, type Name, type Seat, type View } from "./pieces";

type Selection = Extract<Move, { type: "cut" }>;

interface TableProps {
  view: View;
  playerId: string;
  name: Name;
  photoURLs: Record<string, string | undefined>;
  send: (move: Move) => void;
  review: boolean;
  showResult: () => void;
}

function Progress({ view }: { view: View }) {
  const { seats, board } = view;
  const n = seats.length;
  return (
    <section className="tb-progress" aria-label="進行状況">
      <div>
        <span>ラウンド</span>
        <strong>{board.round}<small> / 4</small></strong>
      </div>
      <div>
        <span>切断</span>
        <strong>{board.cutsThisRound}<small> / {n}</small></strong>
      </div>
      <div className="tb-defused">
        <span>解除</span>
        <strong>{board.defused}<small> / {n}</small></strong>
        <div className="tb-chips" aria-label={`青${board.defused}枚、赤${n - board.defused}枚`} role="img">
          {seats.map(({ id }, i) => (
            <span key={id} data-blue={i < board.defused}>
              {i < board.defused && <Check strokeWidth={3.5} />}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function WireCard({ kind, position, name, selected, enabled, final, onChoose }: {
  kind: Seat["wires"][number];
  position: number;
  name: string;
  selected: boolean;
  enabled: boolean;
  final: boolean;
  onChoose: () => void;
}) {
  const label = `${name}の導線 ${position}番`;
  if (kind) {
    const { label: result, Icon } = wires[kind];
    return (
      <span className="tb-card tb-front" data-wire={kind} data-final={final || undefined}
        role="img" aria-label={`${label}・${result}`}>
        <small>{position}</small><Icon aria-hidden /><strong>{result}</strong>
      </span>
    );
  }
  return (
    <button className="tb-card tb-back" aria-label={label} aria-pressed={selected}
      disabled={!enabled} onClick={onChoose}>
      <span>{position}</span>
      {selected && <i><Pliers size={17} /></i>}
    </button>
  );
}

function PrivateHand({ view, playerId }: { view: View; playerId: string }) {
  const [hidden, setHidden] = useState(false);
  const role = view.seats.find(s => s.id === playerId)?.role;
  if (!role || !view.myCounts) return null;
  return (
    <section className="tb-private" aria-label="自分の陣営と未切断の導線">
      {hidden ? (
        <button className="tb-open-hand" onClick={() => setHidden(false)}>
          <Eye size={18} aria-hidden />自分の陣営と導線を確認
        </button>
      ) : (
        <>
          <div>
            <div className="tb-private-label"><LockKeyhole size={13} aria-hidden />あなただけ</div>
            <Role role={role} />
          </div>
          <WireCounts counts={view.myCounts} />
          <button className="tb-hide-hand" aria-label="自分の陣営と導線を隠す" title="隠す" onClick={() => setHidden(true)}>
            <EyeOff size={18} aria-hidden />
          </button>
        </>
      )}
    </section>
  );
}

export function Table({ view, playerId, name, photoURLs, send, review, showResult }: TableProps) {
  const compact = useCompactGame(720);
  const short = useMediaQuery("(max-height: 710px)");
  const [choice, choose] = useState<Selection | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const finalSeat = useRef<HTMLElement>(null);
  const { board: b, seats } = view;
  const myTurn = b.cutterId === playerId;
  const turn = b.history.length + 1;
  const selection = myTurn && choice?.matchId === b.matchId && choice.turn === turn ? choice : null;
  const last = b.history.at(-1);
  const finalCut = b.outcome ? last : undefined;
  const currentName = b.cutterId && name(b.cutterId);

  // 配り直しは先頭で知らせる。決着時には、ほかの席を見ている人にも最後の札を見せる。
  useLayoutEffect(() => {
    const panel = scroll.current;
    if (!panel) return;
    if (!finalSeat.current) {
      panel.scrollTop = 0;
      return;
    }
    const bounds = panel.getBoundingClientRect();
    const target = finalSeat.current.getBoundingClientRect();
    if (target.top < bounds.top || target.bottom > bounds.bottom) {
      panel.scrollTop += (target.top + target.bottom - bounds.top - bounds.bottom) / 2;
    }
  }, [b.round, finalCut?.turn]);

  return (
    <div className="tb-play" data-compact={compact} data-rows={compact && (short || seats.length > 4)} data-seats={seats.length}>
      <div className="tb-scroll" ref={scroll}>
        <div className="tb-stage">
          <header className="tb-bar">
            <Logo />
            <span className="tb-mode">スパイ札{b.includeSpy ? "あり" : "なし"}</span>
            <CutHistory view={view} name={name} />
            <Guide view={view} includeSpy={b.includeSpy} />
          </header>
          <Progress view={view} />
          <div className="tb-latest" role="status">
            {last ? (
              <>
                {last.round !== b.round
                  ? <b className="tb-redealt">配り直し</b>
                  : <small>R{last.round}・{last.roundTurn}手目</small>}
                <CutLine key={last.turn} cut={last} name={name} />
              </>
            ) : <span>自分の導線を確認して、みんなで相談しよう</span>}
          </div>
          <section className="tb-seats" aria-label="全員の導線" key={b.round}>
            {seats.map((seat, i) => {
              const own = seat.id === playerId;
              const active = seat.id === b.cutterId;
              const finalTarget = seat.id === finalCut?.targetId;
              const label = name(seat.id, "besideSeatNumber");
              const remaining = seat.wires.filter(w => w === null).length;
              return (
                <section className="tb-seat" key={seat.id} aria-label={`${i + 1}番席 ${label}`}
                  ref={finalTarget ? finalSeat : null} data-own={own} data-current={active}>
                  <header>
                    <span className="tb-number" aria-label={`${i + 1}番席`}>{i + 1}</span>
                    {photoURLs[seat.id] && !compact && <Avatar size={24} displayName={label} photoURL={photoURLs[seat.id]} />}
                    <strong className="tb-name" title={label}>{label}</strong>
                    {own && <small>あなた</small>}
                    {active && <b className="tb-cutter" aria-label="ニッパー係"><Pliers size={16} /><span>ニッパー係</span></b>}
                    {review && seat.role && <Role role={seat.role} />}
                    <span className="tb-left">残り{remaining}枚</span>
                  </header>
                  <div className="tb-wires">
                    {seat.wires.map((kind, index) => {
                      const position = index + 1;
                      const selected = selection?.targetId === seat.id && selection.position === position;
                      return (
                        <WireCard key={position} kind={kind} name={name(seat.id)} position={position}
                          final={finalTarget && position === finalCut?.position}
                          selected={selected} enabled={myTurn && !own}
                          onChoose={() => choose(selected ? null : {
                            type: "cut", turn, matchId: b.matchId, targetId: seat.id, position,
                          })} />
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </section>
        </div>
      </div>

      <footer className="tb-dock">
        <div className="tb-dock-inner">
          <PrivateHand view={view} playerId={playerId} />
          {review ? (
            <button className="tb-primary" onClick={showResult}>結果に戻る</button>
          ) : b.outcome ? (
            <div className="tb-action tb-finale">
              <p role="status">
                <strong data-reason={b.outcome.reason}>{b.outcome.reason}</strong>
                解除 {b.defused} / {seats.length}
              </p>
              <button className="tb-primary" onClick={showResult}>結果を見る<ArrowRight size={18} aria-hidden /></button>
            </div>
          ) : myTurn ? (
            <div className="tb-action">
              {selection ? (
                <>
                  <button className="tb-clear" onClick={() => choose(null)} aria-label="選択を取り消す">
                    <X size={18} aria-hidden />
                  </button>
                  <p aria-live="polite"><strong title={name(selection.targetId)}>{name(selection.targetId)}</strong>{selection.position}番の導線</p>
                </>
              ) : (
                <p><strong>あなたの手番</strong>相手の導線を1枚選んでください</p>
              )}
              <button className="tb-primary" disabled={!selection} onClick={() => {
                if (!selection) return;
                choose(null);
                send(selection);
              }}><Pliers />切断する</button>
            </div>
          ) : (
            <div className="tb-wait" role="status">
              <Pliers /><strong>{currentName}</strong><span>が導線を選んでいます</span>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
