import { useState } from "react";
import { BookOpen, Maximize2, X } from "lucide-react";
import { GameDialog } from "../../components/ui/GameDialog";

/** お題の見出しと手番を担当する鉛筆。文字情報は絵に含めない。 */
export function PencilPal() {
  return (
    <svg aria-hidden className="ab-pencil" viewBox="0 0 130 116" fill="none" stroke="#203250" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="61" cy="107" rx="30" ry="4" fill="#25314c" opacity=".16" stroke="none" />
      <path d="M12 17q12 0 12-13 0 13 12 13-12 0-12 12 0-12-12-12ZM99 82q8 0 8-9 0 9 9 9-9 0-9 9 0-9-8-9Z" fill="#ffdc45" strokeWidth="2.3"/>
      <path d="m102 14 6-8m0 16 13-3m-12 12 9 3" stroke="#e85542" strokeWidth="4" />
      <g transform="rotate(18 64 58)">
        <path d="M39 17Q38 8 48 7h33q8 1 8 10v13H39Z" fill="#ff8279"/>
        <path d="M48 17q0-4 5-4h12" stroke="#fff1d9" strokeWidth="4"/>
        <path d="M39 30h50v49l-25 31-25-31Z" fill="#ffda46"/>
        <path d="M40 34h8v45h-8z" stroke="none" fill="#fff39e"/>
        <path d="M81 34h7v45h-7z" stroke="none" fill="#f79e28"/>
        <rect x="37" y="23" width="54" height="13" rx="3" fill="#77cfcc"/>
        <path d="M44 28h28" stroke="#fffce7"/>
        <path d="M39 79q5-7 12 0 6-7 13 0 6-7 13 0 6-7 12 0l-25 31Z" fill="#ffe0b2" />
        <path d="m55 99 9 11 9-11Z" fill="#203250"/>
        <path d="M51 47v7m24-7v7" strokeWidth="5.5" />
        <path d="M56 56q7 4 14 0-1 12-7 12t-7-12Z" fill="#fe7366" strokeWidth="2.6"/>
        <path d="M48 61h4m23 0h4" strokeWidth="5" stroke="#ff8975"/>
        <path d="M40 65Q29 70 20 60M89 60q13 1 15-11" strokeWidth="5"/>
        <path d="M24 60q-12 10-16-4-6-13 2-15 2-7 9-3 10-4 10 7 6 4 1 12-2 2-6 3Z" fill="white"/>
        <path d="M29 45q-12-1-10 5l3 3m-12-12 3 6m6-9v5" strokeWidth="2"/>
        <path d="M99 52q-5-1-5-8V30q1-7 6-2l2 4 1-12q1-6 6-2l1 11 3-10q3-4 6 0l-2 13q13-5 6 9-2 7-14 11Z" fill="white"/>
        <path d="M99 32q13-5 13 3l-6 3m4-9 1 2" strokeWidth="2"/>
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <h2 className="ab-logo" aria-label="あいうえバトル">
      <span>あ</span><span>い</span><span>う</span><span>え</span><b>バトル</b>
    </h2>
  );
}

export function Instructions() {
  return (
    <ol className="ab-instructions">
      <li><b>言葉を隠そう</b>お題に合う言葉を2〜7文字で書きます。濁点は外し、小さい文字は大きくします。例「がっこう」→「かつこう」</li>
      <li><b>相手の文字を当てよう</b>選んだ文字は自分も含め全員の回答で開きます。下線のあるキーは自分の言葉にも含まれます。</li>
      <li><b>最後まで残れば勝ち！</b>1回目で当てると、もう一度攻撃。言葉がすべて開くと脱落です。最後に全員が同時に脱落したら、攻撃した人が勝ちます。</li>
    </ol>
  );
}

export function DeskHeader({ topic, finished, battle }: { topic: string | null; finished?: boolean; battle?: boolean }) {
  const [dialog, setDialog] = useState<"topic" | "help" | null>(null);
  const long = topic && topic.length > 8;
  return (
    <header className="ab-header">
      <Logo />
      {topic && (long ? (
        <button className="ab-topic" onClick={() => setDialog("topic")} aria-label="お題の全文を表示" aria-haspopup="dialog">
          <span>お題</span><b>{topic}</b><Maximize2 size={15} aria-hidden />
        </button>
      ) : (
        <div className="ab-topic"><span>お題</span><b>{topic}</b></div>
      ))}
      {battle && !finished && <small className="ab-legend"><i /> 下線は自分の文字</small>}
      {!finished && (
        <button type="button" className="ab-help" aria-label="あいうえバトルの遊び方" onClick={() => setDialog("help")}>
          <BookOpen size={19} /><span>遊び方</span>
        </button>
      )}
      {dialog && (dialog === "topic" || !finished) && (
        <GameDialog title={dialog === "topic" ? "今回のお題" : "あいうえバトルの遊び方"} onClose={() => setDialog(null)}>
          {dialog === "topic" ? <p className="whitespace-pre-wrap text-lg text-slate-800 [overflow-wrap:anywhere]">{topic}</p> : <Instructions />}
          <button className="ab-go mt-4" onClick={() => setDialog(null)}><X size={18} />閉じる</button>
        </GameDialog>
      )}
    </header>
  );
}
