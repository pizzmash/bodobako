import { Bolt, Check, Cog, PawPrint, Settings2 } from "lucide-react";
import type { CSSProperties } from "react";

export function Part({ card }: { card: number }) {
  const Icon = card <= 10 ? Bolt : card <= 20 ? Cog : Settings2;
  return (
    <span className="nya-part" data-metal={card <= 10 ? "blue" : card <= 20 ? "mint" : "copper"}>
      <Icon aria-hidden />
      <b>{card}</b>
    </span>
  );
}

interface RowProps {
  cards: number[];
  label?: string;
  selected?: number[];
  onPick?: (card: number) => void;
  enabled?: (card: number) => boolean;
}

export function CardRow({ cards, label = "自分の手札", selected, onPick, enabled }: RowProps) {
  return (
    <div role="group" aria-label={label} className="nya-card-row"
      style={{ "--nya-count": cards.length } as CSSProperties}>
      {cards.map(card => {
        if (!onPick) return <Part key={card} card={card} />;
        const picked = selected?.includes(card);
        return (
          <button key={card} type="button" className="nya-card-button"
            aria-pressed={picked} disabled={enabled && !enabled(card)} onClick={() => onPick(card)}>
            <Part card={card} />
            {picked && <Check aria-hidden />}
          </button>
        );
      })}
      {!cards.length && <span className="nya-empty-hand">手札なし</span>}
    </div>
  );
}

const dots = [
  [], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8],
];

export function Die({ value }: { value?: number | null }) {
  return (
    <svg className="nya-die" data-rolled={!!value} viewBox="0 0 80 84" fill="none" role="img" aria-label={value ? "出目 " + value : "サイコロ"}>
      <g stroke="#412e2a" strokeWidth="3">
        <path d="M6 52V18Q6 4 20 4H58Q72 4 74 16L78 58Q79 72 65 80H23Q12 79 7 67Z" fill="#c98b58" />
        <path d="M12 69Q17 74 25 74H58Q68 74 73 66" stroke="#f3cc8c" strokeWidth="5" />
        <rect x="4" y="3" width="69" height="65" rx="15" fill="#fff9e4" />
        <path d="M10 18q0-9 10-9h30" stroke="white" strokeWidth="5" strokeLinecap="round" />
      </g>
      {value ? dots[value].map(dot => (
        <g key={dot} transform={`translate(${21 + dot % 3 * 18} ${17 + Math.floor(dot / 3) * 18})`}>
          <circle cy="1" r={value === 1 ? 11 : 6.5} fill="#e6ca9d" />
          <circle r={value === 1 ? 10 : 6} fill={value === 1 ? "#c63d2c" : "#363236"} />
        </g>
      )) : <PawPrint x="17" y="13" width="44" height="44" stroke="#793c32" fill="#ba5037" />}
    </svg>
  );
}
