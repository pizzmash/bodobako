import { WORD_LENGTH, type AiueBattleState, type Player } from "@bodobako/shared";
import { Check, Delete, PencilLine } from "lucide-react";
import { useState } from "react";
import { GameDialog } from "../../components/ui/GameDialog";
import { KanaBoard } from "./KanaBoard";
import { DeskHeader, PencilPal } from "./Stationery";

interface WordInputProps {
  state: AiueBattleState;
  playerId: string;
  players: Player[];
  onSubmit: (word: string[]) => void;
}

function Word({ chars, padded }: { chars: string[]; padded?: boolean }) {
  return (
    <div className="ab-word">
      {Array.from({ length: WORD_LENGTH }, (_, i) => (
        <span key={i} data-cursor={!padded && i === chars.length} data-blank={!chars[i] || chars[i] === "×"}>
          {chars[i] ?? (padded ? "×" : "")}
        </span>
      ))}
    </div>
  );
}

export function WordInput({ state, playerId, players, onSubmit }: WordInputProps) {
  const [chars, setChars] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const { submittedPlayers, playerIds } = state;
  const progress = <span className="ab-count">提出 {submittedPlayers.length} / {playerIds.length}</span>;

  if (submittedPlayers.includes(playerId)) {
    return (
      <div className="ab-start">
        <DeskHeader topic={state.topic} />
        <section className="ab-notebook ab-waiting">
          <div className="ab-prompt">
            <PencilPal />
            <h3>他のプレイヤーを待っています</h3>
          </div>
          <Word chars={state.words[playerId]} padded />
          {progress}
          <ul>
            {playerIds.map(id => (
              <li key={id}>
                <b className="truncate">{id === playerId ? "あなた" : players.find(p => p.id === id)?.name}</b>
                {submittedPlayers.includes(id) ? <span className="text-teal-700"><Check size={18} />提出済み</span> : <span><PencilLine size={16} />入力中</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="ab-play ab-writing">
      <DeskHeader topic={state.topic} />
      <section className="ab-entry ab-notebook">
        <div className="ab-prompt">
          <PencilPal />
          <h3>2〜7文字の言葉を入力してください</h3>
        </div>
        <div className="ab-note">
          <span>濁点なし・小文字は大きく</span>
          {progress}
        </div>
        <Word chars={chars} />
        <div className="ab-edit">
          <b>{chars.length} / {WORD_LENGTH} 文字</b>
          <button className="ab-back" disabled={!chars.length} onClick={() => setChars(chars.slice(0, -1))}>
            <Delete size={19} />削除
          </button>
          <button className="ab-go" disabled={chars.length < 2} onClick={() => setConfirm(true)}>
            <Check size={19} />確認
          </button>
        </div>
      </section>
      <KanaBoard disabled={chars.length >= WORD_LENGTH} onChoose={char => setChars([...chars, char])} />

      {confirm && (
        <GameDialog title="この回答でよろしいですか？" onClose={() => setConfirm(false)}>
          <Word chars={chars} padded />
          <p className="my-4 text-sm text-slate-600">「×」は空きマスです。決定後は書き直せません。</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="ab-back" onClick={() => setConfirm(false)}>戻る</button>
            <button className="ab-go" onClick={() => onSubmit(chars)}>決定</button>
          </div>
        </GameDialog>
      )}
    </div>
  );
}
