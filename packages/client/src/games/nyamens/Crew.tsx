import type { NyaMensPlayerView, Player } from "@bodobako/shared";
import { Check, CircleHelp, Eye, EyeOff, PawPrint, Sword, Wrench } from "lucide-react";
import { useState } from "react";
import { GameDialog } from "../../components/ui/GameDialog";
import { useResolvedPlayerColors } from "../../hooks/useResolvedPlayerColors";
import { PLAYER_COLORS } from "../../lib/color";
import { eventInfo, nameOf, type TableProps } from "./nyaUtils";
import { Sign, WorkshopCat } from "./WorkshopArt";

function Manual() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button aria-label="ニャーメンズの遊び方" className="nya-help" onClick={() => setOpen(true)}>
        <CircleHelp size={21} /><span>遊び方</span>
      </button>
      {open && (
        <GameDialog title="ニャーメンズの遊び方" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-sm leading-relaxed text-stone-700">
            <p><b className="block text-teal-800">数字を順に並べて修理</b>
              当番がサイコロを振り、2〜5なら全員で出目と同じ枚数を選びます。足りないときは残り全部です。当番が確定するまでは選び直せます。数字は公開まで秘密です。</p>
            <p>当番は公開札を好きな順番に置きます。アップは前の札より大きく、ダウンは小さく。リサイクルには1枚だけ入ります。置けない札があれば修理失敗です。</p>
            <p>出目が1なら箱の札を焼却、6なら当番の手札へ。箱が空なら当番は手札が満タンでも1枚引けます。</p>
            <p><b className="block text-teal-800">補充後のイベント</b>
              イベントを引いたら公開し、続けて引きます。補充後、次の当番がサイコロの代わりに最後に引いたイベントを1枚処理します。1枚終わるたびに補充して当番を交代します。</p>
            <ul>{Object.values(eventInfo).map(info => <li key={info.title}><b>{info.title}</b>　{info.text}</li>)}</ul>
            <p><b className="block text-red-800">修理に失敗したら投票</b>
              全員が確定したら投票先を公開し、単独最多の人を逮捕します。アサシンを逮捕すれば隊員の勝ち、隊員を逮捕すると隊員の負けです。最多が同票か無投票なら逮捕せず、アサシンがいない場合だけ隊員の勝ちです。</p>
          </div>
          <button className="nya-primary mt-4" onClick={() => setOpen(false)}>閉じる</button>
        </GameDialog>
      )}
    </>
  );
}

interface CrewProps {
  state: NyaMensPlayerView;
  myId: string;
  players: Player[];
  concealed?: boolean;
}

function Roster({ state, myId, players, concealed }: CrewProps) {
  const colorOf = useResolvedPlayerColors(players);
  return (
    <ul className="nya-crew" aria-label="他のプレイヤー">
      {state.playerOrder.map((id, index) => {
        if (id === myId) return null;
        const ready = state.readyPlayers.includes(id);
        const count = state.otherHandCounts[id];
        const chosen = state.otherSelectedCounts[id];
        const name = nameOf(players, id);
        return (
          <li key={id}>
            {!concealed && state.assassinIds.includes(id)
              ? <Sword size={18} className="text-[#ffb2a5]" aria-label="仲間のアサシン" />
              : <PawPrint size={18} color="#fffbdb" fill={colorOf(id, PLAYER_COLORS[index])} aria-hidden />}
            <b className="truncate" title={name}>{name}</b>
            {state.phase === "role-reveal" ? (
              <span data-ready={ready}>{ready && <Check size={16} />}{ready ? "準備完了" : "確認中"}</span>
            ) : (
              <>
                <span className="nya-tally"><i aria-hidden /><span className="sr-only">手札</span>{count}枚</span>
                {state.phase === "card-selection" && chosen > 0 && <strong><Check size={14} aria-hidden />{chosen}<span>枚選択中</span></strong>}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function RoleReveal({ state, myId, players, onMove }: TableProps) {
  const spy = state.myRole === "assassin";
  const ready = state.readyPlayers.includes(myId);
  return (
    <div className="nya-intro">
      <header><Sign /><Manual /></header>
      <section className="nya-pass" data-spy={spy}>
        <WorkshopCat role={state.myRole} />
        <h3>{spy ? "アサシン" : "ニャーメンズ"}</h3>
        <p>{spy ? "あなたは裏切り者です。修理を妨害しましょう。" : "あなたは隊員です。協力して修理を完成させましょう。"}</p>
        {spy && <b>{state.assassinIds.length ? "仲間のアサシン　" + state.assassinIds.map(id => nameOf(players, id)).join("、") : "今回のアサシンはあなただけ"}</b>}
      </section>
      <section className="nya-checkin">
        <h3>準備完了　{state.readyPlayers.length} / {state.playerOrder.length} 人</h3>
        <Roster state={state} myId={myId} players={players} />
        <button className="nya-primary" disabled={ready} onClick={() => onMove({ type: "role-ready" })}>
          <Check size={21} />{ready ? "待機中…" : "準備完了"}
        </button>
      </section>
    </div>
  );
}

export function Crew({ state, myId, players }: CrewProps) {
  const [concealed, setConcealed] = useState(false);
  const duty = state.playerOrder[state.repairDutyIndex];
  return (
    <>
      <header className="nya-head">
        <Sign />
        <span className="nya-duty"><Wrench size={18} />修理当番<b className="truncate">{duty === myId ? "あなた" : nameOf(players, duty)}</b></span>
        <button className="nya-secret" onClick={() => setConcealed(!concealed)} data-concealed={concealed}
          aria-label={concealed ? "役職と仲間を表示" : "役職と仲間を隠す"}>
          {concealed ? <><Eye size={16} />役職</> : <><EyeOff size={16} />{state.myRole === "assassin" ? "アサシン" : "ニャーメンズ"}</>}
        </button>
        <Manual />
      </header>
      {state.phase !== "vote" && !(state.phase === "event-shirokuma" && myId === duty) && <Roster state={state} myId={myId} players={players} concealed={concealed} />}
    </>
  );
}
