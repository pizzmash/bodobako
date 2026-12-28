import { ArrowRight, BookOpen, History, X } from "lucide-react";
import { useState } from "react";
import { Action } from "../../components/ui/Action";
import { Modal } from "../../components/ui/Modal";
import { Role, WireCounts, wires, type Cut, type Name, type View } from "./pieces";

interface DeckProps {
  view: View;
  includeSpy: boolean;
}

export function Deck({ view, includeSpy }: DeckProps) {
  const { deck, seats } = view;
  const { police, bomber } = deck.roles;
  return (
    <div className="tb-deck">
      <div className="tb-deck-title">陣営札<span>{seats.length}人に配り、{police + bomber + Number(includeSpy) - seats.length}枚余り</span></div>
      <div className="tb-roles">
        <span><Role role="police" /><b>{police}</b></span>
        <span><Role role="bomber" /><b>{bomber}</b></span>
        {includeSpy && <span><Role role="spy" /><b>1</b></span>}
      </div>
      <div className="tb-deck-title">導線<span>最初に1人5枚</span></div>
      <WireCounts counts={deck.wires} />
    </div>
  );
}

export function Guide({ view, includeSpy }: DeckProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const n = view.seats.length;
  return (
    <>
      <button className="tb-tool" aria-label="遊び方" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <BookOpen size={18} aria-hidden /><span>遊び方</span>
      </button>
      {open && (
        <Modal title="タイムボムの遊び方" className="tb-dialog" onClose={close}>
          <div className="bb-modal-head">
            <h2>タイムボムの遊び方</h2>
            <Action kind="icon" aria-label="閉じる" onClick={close}><X size={18} /></Action>
          </div>
          <section className="tb-rules">
            <p>自分の陣営を隠し、相談しながら導線を切ります。仲間の正体も秘密です。</p>
            <h3>陣営ごとの勝利条件</h3>
            <p><Role role="police" />「解除」を合計{n}枚切れば完全解除。赤いチップがすべて青になります。</p>
            <p><Role role="bomber" />「BOOM」を切って爆発させるか、スパイがいない状態で時間切れを迎えます。</p>
            <p><Role role="spy" /> 選択ルール。完全解除も爆発も起きずに第4ラウンドが終われば、スパイだけが勝ちます。</p>
            <h3>1本ずつ切る</h3>
            <ol className="list-decimal pl-5">
              <li>自分の未切断の導線は種類別の枚数だけが分かります。どの位置に何があるかは全員に秘密。枚数を話しても、嘘をついても構いません。</li>
              <li>ニッパー係は相手の伏せ札を1枚選んで「切断する」を押します。確定までは選び直せます。「し〜ん…」なら何も起きません。</li>
              <li>切られた人が次の係です。残り0枚でも手番は回ります。今切った人を選び返すこともできます。</li>
              <li>全員で{n}回切るたび、残った導線だけを混ぜて配り直します。1人5枚から4枚、3枚、2枚と減り、最後の切断後に時間切れを判定します。相談に制限時間はありません。</li>
            </ol>
            <h3>配る前の構成</h3>
            <Deck view={view} includeSpy={includeSpy} />
            <p>余った陣営札は伏せたままです。スパイを加えても配られないことがあります。勝利条件を満たした陣営が誰にも配られなかった場合は全員敗北です。</p>
          </section>
        </Modal>
      )}
    </>
  );
}

export function CutLine({ cut, name }: { cut: Cut; name: Name }) {
  const { Icon, label } = wires[cut.wire];
  return (
    <span className="tb-cut-line">
      <span title={name(cut.cutterId)}>{name(cut.cutterId)}</span>
      <ArrowRight size={14} aria-label="から" />
      <span title={name(cut.targetId)}>{name(cut.targetId)}</span>
      <span>{cut.position}番</span>
      <b data-wire={cut.wire}><Icon size={15} aria-hidden />{label}</b>
    </span>
  );
}

export function CutHistory({ view, name }: { view: View; name: Name }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { history } = view.board;
  return (
    <>
      <button className="tb-tool" aria-label="切断履歴" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <History size={18} aria-hidden /><span>履歴</span>
      </button>
      {open && (
        <Modal title="切断履歴" className="tb-dialog" onClose={close}>
          <div className="bb-modal-head">
            <h2>切断履歴</h2>
            <Action kind="icon" aria-label="閉じる" onClick={close}><X size={18} /></Action>
          </div>
          {!history.length && <p>まだ導線は切られていません。</p>}
          <ol className="tb-history">
            {[...history].reverse().map(cut => (
              <li key={cut.turn}>
                <small>通算{cut.turn}手目　 第{cut.round}ラウンド・{cut.roundTurn}手目</small>
                <CutLine cut={cut} name={name} />
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  );
}
