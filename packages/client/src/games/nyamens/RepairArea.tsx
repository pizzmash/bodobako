import type { NyaMensPlayerView } from "@bodobako/shared";
import { ArrowDown, ArrowUp, ChevronRight, Flame, PawPrint, Recycle } from "lucide-react";
import { useState } from "react";
import { GameDialog } from "../../components/ui/GameDialog";
import { Part } from "./CardButton";
import { eventInfo, type Destination } from "./nyaUtils";

const bays = [
  { dest: "up", text: "アップ", icon: ArrowUp, hint: "大きい数" },
  { dest: "recycle", text: "リサイクル", icon: Recycle, hint: "1枚まで" },
  { dest: "down", text: "ダウン", icon: ArrowDown, hint: "小さい数" },
] as const;

interface RepairProps {
  state: NyaMensPlayerView;
  enabled: (dest: Destination) => boolean;
  onChoose: (dest: Destination) => void;
  choice?: Destination | null;
  placing?: boolean;
  onDraw?: () => void;
}

function Meter({ state }: Pick<RepairProps, "state">) {
  const [open, setOpen] = useState(false);
  const { track, burnedCards, eventQueue } = state;
  const total = 30 - burnedCards.length;
  const count = track.up.length + track.down.length;
  return (
    <>
      <button className="nya-meter" onClick={() => setOpen(true)} aria-label={"修理の内訳　" + count + " / " + total + "枚"}>
        <span>修理 {count} / {total} 枚</span>
        {state.phase === "vote" ? (
          <span className="nya-failed">修理失敗 {state.revealedCards?.join("・")}</span>
        ) : eventQueue.length > 0 ? (
          <span className="nya-queue">次　{eventQueue.map(e => eventInfo[e].title).join(" → ")}</span>
        ) : (
          <span className="nya-gauge" aria-hidden><i style={{ width: (count / total * 100) + "%" }} /></span>
        )}
        {!!burnedCards.length && <span><Flame size={15} />{burnedCards.length}</span>}
        <span>内訳<ChevronRight size={16} /></span>
      </button>
      {open && (
        <GameDialog title="修理の内訳" onClose={() => setOpen(false)}>
          <dl className="space-y-3 text-sm text-stone-800">
            {[
              { label: "アップ", cards: track.up },
              { label: "ダウン", cards: track.down },
              { label: "リサイクル", cards: track.recycleBox === null ? [] : [track.recycleBox] },
              { label: "焼却", cards: burnedCards },
            ].map(({ label, cards }) => (
              <div key={label}>
                <dt className="font-bold">{label}　{cards.length}枚</dt>
                <dd>{cards.length ? cards.join(" → ") : "空"}</dd>
              </div>
            ))}
          </dl>
          {eventQueue.length > 0 && <p className="mt-3 text-sm">次のイベント　{eventQueue.map(e => eventInfo[e].title).join(" → ")}</p>}
          <button className="nya-primary mt-4" onClick={() => setOpen(false)}>閉じる</button>
        </GameDialog>
      )}
    </>
  );
}

export function RepairArea({ state, enabled, onChoose, choice, placing, onDraw }: RepairProps) {
  const { track, drawPileCount } = state;
  const tuning = state.phase === "event-tuning";
  return (
    <section className="nya-machine" aria-label="修理台">
      <div className="nya-bays">
        {bays.map(({ dest, text, icon: Icon, hint }) => {
          const pile = dest === "recycle" ? null : track[dest];
          const card = pile ? pile.at(-1) : track.recycleBox;
          const available = enabled(dest);
          const label = available ? tuning ? "と交換" : "に置く" : "";
          const action = placing ? available ? "ここに置く" : "置けません" : hint;
          return (
            <button key={dest} className="nya-bay" data-lane={dest} disabled={!available}
              aria-label={text + label + "（" + (card ?? "空") + "）"}
              aria-pressed={tuning && available ? choice === dest : undefined} onClick={() => onChoose(dest)}>
              <span className="nya-bay-label">
                <Icon size={17} />
                {dest === "recycle" ? <><span>リサイクル</span><span>回収箱</span></> : text}
              </span>
              <span className="nya-slot">
                {card == null ? <Icon aria-label="空" /> : <Part key={card} card={card} />}
                {pile && <small>{pile.length}枚</small>}
              </span>
              <span className="nya-bay-note">{tuning && available ? choice === dest ? "選択中" : "交換する" : action}</span>
            </button>
          );
        })}
        <button className="nya-bay" data-lane="supply" disabled={!onDraw}
          aria-label={onDraw ? "山札から引く" : undefined} onClick={onDraw}>
          <span className="nya-bay-label">{onDraw ? "▲引く" : "山札"}</span>
          <span className="nya-slot">
            {drawPileCount > 0 && <span className="nya-back"><PawPrint /></span>}
          </span>
          <span className="nya-bay-note">{drawPileCount}枚</span>
        </button>
      </div>
      <Meter state={state} />
    </section>
  );
}
