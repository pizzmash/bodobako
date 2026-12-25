import { useState } from "react";
import { GameDialog } from "../../components/ui/GameDialog";

interface Props {
  action: "give-up" | "skip-target";
  onConfirm: () => void;
}

/** スマホの手数・方向ボタンの近くにある、取り消せない操作。 */
export function RoundAction({ action, onConfirm }: Props) {
  const [open, setOpen] = useState(false);
  const giveUp = action === "give-up";
  return (
    <>
      <button
        className="min-h-11 shrink-0 rounded-xl border border-slate-400/40 px-2 text-xs font-medium text-slate-300"
        onClick={() => setOpen(true)}
        aria-label={giveUp ? "ギブアップ（次の宣言者へ）" : "この問題をスキップ"}
      >
        {giveUp ? "ギブアップ" : "この問題をスキップ"}
      </button>
      {open && (
        <GameDialog title={giveUp ? "ギブアップしますか？" : "この問題をスキップしますか？"} onClose={() => setOpen(false)}>
          <p className="text-sm text-slate-600">
            {giveUp ? "この解答を終了し、ロボットを元の位置に戻します。" : "全員のターゲットが次の問題に切り替わります。"}
          </p>
          <div className="mt-4 flex gap-2 text-sm font-bold">
            <button
              className="min-h-11 flex-1 rounded-xl bg-slate-100 text-slate-700"
              onClick={() => setOpen(false)}
            >
              {giveUp ? "解答を続ける" : "キャンセル"}
            </button>
            <button
              className="min-h-11 flex-1 rounded-xl bg-red-600 text-white"
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {giveUp ? "ギブアップする" : "スキップする"}
            </button>
          </div>
        </GameDialog>
      )}
    </>
  );
}
