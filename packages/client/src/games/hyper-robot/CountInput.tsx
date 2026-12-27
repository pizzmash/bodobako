import { Minus, Plus } from "lucide-react";

interface CountInputProps {
  label: string;
  max: number;
  value: string;
  onChange: (value: string) => void;
  unit: "手" | "枚";
}

export function CountInput({ label, max, value, onChange, unit }: CountInputProps) {
  const count = Number(value);
  const step = (by: number) => onChange(String(Math.min(max, Math.max(1, Math.floor(count) + by))));
  const valid = Number.isInteger(count) && count >= 1 && count <= max;
  return (
    <div className="hr-counter">
      <button type="button" onClick={() => step(-1)} disabled={count === 1} aria-label={unit === "手" ? "減らす" : "チップ数を減らす"}>
        <Minus size={20} />
      </button>
      <label className="flex min-w-0 items-baseline justify-center gap-1">
        <input type="number" inputMode="numeric" aria-label={label} min={1} max={max}
          value={value} onChange={(e) => onChange(e.currentTarget.value)}
          aria-invalid={!valid} onFocus={(e) => e.currentTarget.select()} />
        <span>{unit}</span>
      </label>
      <button type="button" onClick={() => step(1)} disabled={count === max} aria-label={unit === "手" ? "増やす" : "チップ数を増やす"}>
        <Plus size={20} />
      </button>
    </div>
  );
}
