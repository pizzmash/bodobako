import type { GameMove, GamePlayerView } from "@bodobako/shared";
import { Bomb, ShieldCheck, VenetianMask, VolumeX } from "lucide-react";

export type View = GamePlayerView<"time-bomb">;
export type Move = GameMove<"time-bomb">;
export type Seat = View["seats"][number];
export type Cut = View["board"]["history"][number];
export type Name = (id: string, context?: "besideSeatNumber") => string;

export const roles = {
  police: { label: "時空警察", Icon: ShieldCheck },
  bomber: { label: "ボマー団", Icon: Bomb },
  spy: { label: "スパイ", Icon: VenetianMask },
};
export const wires = {
  defuse: { label: "解除", Icon: ShieldCheck },
  boom: { label: "BOOM", Icon: Bomb },
  silent: { label: "し〜ん…", Icon: VolumeX },
};

export function Role({ role }: { role: NonNullable<Seat["role"]> }) {
  const { Icon, label } = roles[role];
  return <span className="tb-role" data-role={role}><Icon size={18} aria-hidden />{label}</span>;
}

export function WireCounts({ counts }: { counts: View["deck"]["wires"] }) {
  return (
    <span className="tb-counts">
      {(["defuse", "boom", "silent"] as const).map(kind => {
        const { Icon, label } = wires[kind];
        return (
          <span data-wire={kind} key={kind}>
            <Icon size={16} aria-hidden />{label}<b>{counts[kind]}</b>
          </span>
        );
      })}
    </span>
  );
}

export function Pliers({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden>
      <path d="M6 3a10 10 0 0 0 0 13l4 4 10-10-4-4A10 10 0 0 0 6 3Zm.8 1.8 9.4 4.7-4.7 4.7Z" fillRule="evenodd" />
      <path d="M14 13 29 18M14 13l5 16" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <circle cx="14" cy="13" r="4" stroke="currentColor" strokeWidth="2.4" fill="var(--tb-ink)" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="tb-logo" aria-label="タイムボム" role="img">
      <svg viewBox="0 0 42 42" fill="none" aria-hidden>
        <path d="M26 11C33 -3 38 21 32 15" stroke="#ff6553" strokeWidth="3" strokeLinecap="round" />
        <path d="m18 13 3-8 10 4-3 8Z" fill="#ffc648" />
        <circle cx="18" cy="24" r="15" stroke="currentColor" strokeWidth="3" fill="#162642" />
        <circle cx="18" cy="24" r="11" fill="#ffc648" />
        <path d="m11 21 7 3 6-7" stroke="#14243e" strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="24" r="2.3" fill="#fa4d37" />
      </svg>
      <span>TIME <b>BOMB</b></span>
    </div>
  );
}
