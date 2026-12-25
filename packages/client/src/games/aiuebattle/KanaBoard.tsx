import { BOARD_CHARS } from "@bodobako/shared";
import clsx from "clsx";

// あ行から順に並べ、CSS で右から縦書き／上から横書きを切り替える。
// や行は母音を揃え、最後の「ー」は2枠を使う。
const keys = [...BOARD_CHARS.slice(0, 35), "や", null, "ゆ", null, "よ", ...BOARD_CHARS.slice(38)];
export function charIndex(char: string): number {
  return (BOARD_CHARS as readonly string[]).indexOf(char);
}

interface KanaBoardProps {
  disabled: boolean;
  usedChars?: boolean[];
  ownWord?: string[];
  onChoose: (char: string) => void;
}

export function KanaBoard({ disabled, usedChars, ownWord, onChoose }: KanaBoardProps) {
  const attacking = !!usedChars;
  return (
    <section aria-label={attacking ? "攻撃する文字" : "文字の入力"} className="ab-keys" data-wait={disabled}>
      <div className="ab-key-grid">
        {keys.map((char, i) => {
          if (!char) return <i key={i} aria-hidden />;
          const used = usedChars?.[charIndex(char)];
          const own = !used && ownWord?.includes(char);
          return (
            <button key={char} className={clsx(
              attacking ? !disabled && !used && "ab-battle-char" : "ab-char-btn",
              char === "ー" && "ab-long", own && "ab-own", used && "ab-used",
            )}
              disabled={disabled || used}
              aria-description={own ? "自分の言葉にもあります" : used ? "攻撃済み" : undefined}
              onClick={() => onChoose(char)}
            >
              {char}
            </button>
          );
        })}
      </div>
    </section>
  );
}
