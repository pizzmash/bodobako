import { hellapagos, hellapagosCards, hellapagosKinds, type HellapagosKind } from "@bodobako/shared";
import { Check, Crown, X } from "lucide-react";
import { useContext, useEffect, useRef, type ReactNode, type Ref } from "react";

import { Avatar } from "../../components/ui/Avatar";
import { Island, seatStatus } from "./context";

export function SeatAvatar({ seat, size = 26 }: { seat: number; size?: number }) {
  const { v, name, photoURLs } = useContext(Island);
  return (
    <span aria-hidden="true" className="hp-face">
      <Avatar photoURL={photoURLs[v.board.seats[seat].id]} displayName={name(seat)} size={size} />
    </span>
  );
}

export function Art({ kind }: { kind: HellapagosKind | "wood" | "rafts" }) {
  const n = kind === "wood" ? 34 : kind === "rafts" ? 35 : hellapagosKinds.indexOf(kind);
  return (
    <span
      aria-hidden="true"
      className="hp-art"
      style={{ backgroundPosition: (n % 6) * 20 + "% " + Math.floor(n / 6) * 20 + "%" }}
    />
  );
}

export function Sheet({
  title,
  subtitle,
  children,
  close,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="hp-sheet"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <strong className="hp-subtitle">{subtitle}</strong>}
          </div>
          <button className="hp-round" aria-label="閉じる" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Crew({
  available,
  selected = [],
  selectedRef,
  toggle,
  reason,
}: {
  available?: number[];
  selected?: number[];
  selectedRef?: Ref<HTMLButtonElement>;
  toggle?: (i: number) => void;
  reason?: (i: number) => string;
}) {
  const { v, name } = useContext(Island);
  const b = v.board;
  return (
    <div className="hp-crew">
      {b.seats.map((p, i) => {
        const disabled = available && !available.includes(i);
        const chosen = selected.includes(i);
        const details = (
          <>
            <span className="hp-seat">
              <SeatAvatar seat={i} size={38} />
              <span className="hp-number">{i + 1}</span>
            </span>
            <span className="min-w-0 flex-1">
              <strong>
                {i === b.leader && <Crown className="mr-1 inline text-amber-700" size={15} />}
                {name(i)}
                {i === v.me && "（自分）"}
              </strong>
              <small>{seatStatus(v, i)}</small>
              {v.equipment[i].length > 0 && (
                <small>装備　{v.equipment[i].map((k) => hellapagosCards[k].name).join("・")}</small>
              )}
              {disabled && !p.death && reason && <small className="hp-reason">{reason(i)}</small>}
              {!toggle && hellapagos.pending(b).includes(i) && <small className="hp-reason">入力待ち</small>}
            </span>
            {toggle && !disabled && (
              <span className="hp-choice" aria-hidden="true">
                {chosen && <Check size={16} strokeWidth={3} />}
              </span>
            )}
          </>
        );
        return toggle ? (
          <button
            key={i}
            ref={chosen ? selectedRef : undefined}
            disabled={disabled}
            aria-pressed={chosen}
            onClick={() => toggle(i)}
          >
            {details}
          </button>
        ) : (
          <div key={i}>{details}</div>
        );
      })}
    </div>
  );
}

export function Instruction({
  kind,
  summary = false,
  showCount = false,
}: {
  kind: HellapagosKind;
  summary?: boolean;
  showCount?: boolean;
}) {
  const card = hellapagosCards[kind];
  return (
    <div className="hp-info">
      <Art kind={kind} />
      <div>
        <strong>
          {summary ? card.hint : card.name}
          {showCount && <small>　{card.count}枚</small>}
        </strong>
        <p>{card.effect}</p>
      </div>
    </div>
  );
}
