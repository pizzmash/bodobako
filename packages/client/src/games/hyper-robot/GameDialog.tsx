import { HYPER_ROBOT_RULES as RULES } from "@bodobako/shared";
import { BookOpen, Flag, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function GameDialog({ title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className="hr-dialog" aria-labelledby={id} onCancel={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold" id={id}>{title}</h2>
          <button aria-label="閉じる" className="hr-icon" onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmDialog({ title, onClose, children, action, onConfirm }: DialogProps & {
  action: string; onConfirm: () => void;
}) {
  return (
    <GameDialog title={title} onClose={onClose}>
      <p className="break-words text-sm leading-6 text-slate-200">{children}</p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button type="button" className="hr-secondary" onClick={onClose}>戻る</button>
        <button type="button" className="hr-danger" onClick={onConfirm}><Flag size={15} />{action}</button>
      </div>
    </GameDialog>
  );
}

export function RulesButton({ onSkip }: { onSkip?: () => void }) {
  const [dialog, setDialog] = useState<"rules" | "skip" | null>(null);
  const close = () => setDialog(null);
  return (
    <>
      <button type="button" title="遊び方" aria-label="遊び方" className="hr-icon" onClick={() => setDialog("rules")}>
        <BookOpen size={19} />
      </button>
      {dialog === "rules" && (
        <GameDialog title="ハイパーロボットの遊び方" onClose={close}>
          <div className="hr-rules">
            <h3>1　目標にぴったり止める</h3>
            <p>どのロボットも上下左右に動かせます。壁・盤の端・中央の区画・ほかのロボットの手前で止まるまでが1手です。途中では止まれません。</p>
            <p>中央のチップと同じマークを盤上で探し、同じ色のロボットをそこに止めれば成功です。虹の目標は銀を含むどの色でも成功です。最初から乗っている場合は一度離れてください。</p>
            <h3>2　手数を宣言する</h3>
            <p>盤面を見て手順を考え、1〜{RULES.maxBid}手で宣言します。宣言は少ない手数にだけ更新できます。最初の宣言と最少手数の更新で、残り時間が{RULES.biddingMs / 1000}秒になります。</p>
            <p>宣言前なら「今回はパス」を選べます。全員が確定かパスを選ぶとすぐに解答開始。全員パスなら次の目標に進みます。締切前は確定とパスを取り消せます。</p>
            <h3>3　宣言した手数以内で解く</h3>
            <p>手数が少ない順に挑戦。同じ手数ならチップが少ない人、さらに同じならその手数を先に宣言した人が優先です。時間切れでも未確定の宣言は有効です。</p>
            <p>駒か色ボタンで選び、光る経路か方向ボタンを押します。キーボードでは1〜5で選択、矢印キーで移動、Escで選択解除。移動は取り消せません。</p>
            <p>手数切れやギブアップで配置を戻し、次の人に交代します。全員失敗したら一度だけ再宣言。再び全員失敗するか、再宣言がなければ次の目標です。</p>
            <h3>4　チップを集める</h3>
            <p>成功した人がチップを1枚獲得。配置はそのままで次の目標に進み、設定枚数を先取した人が勝ちです。17個の目標が尽きたら混ぜ直します。</p>
            {onSkip && (
              <button type="button" className="hr-secondary mt-4 w-full" onClick={() => setDialog("skip")}>
                ホスト操作・この目標をスキップ
              </button>
            )}
          </div>
        </GameDialog>
      )}
      {dialog === "skip" && onSkip && (
        <ConfirmDialog title="この目標をスキップしますか？" action="スキップ" onClose={close}
          onConfirm={() => { onSkip(); close(); }}>
          全員のパスを待たずに次の目標に進みます。チップは誰も獲得しません。
        </ConfirmDialog>
      )}
    </>
  );
}
