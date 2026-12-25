import { useEffect, useRef, type ReactNode } from "react";

interface GameDialogProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
}

/** 盤面のスクロール、transform、タブの重なり順に影響されない確認ダイアログ。 */
export function GameDialog({ title, children, onClose }: GameDialogProps) {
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
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[calc(100%-24px)] max-w-[360px] rounded-3xl bg-white p-0 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[calc(100dvh-40px)] flex-col overflow-y-auto overscroll-contain p-4 sm:p-6">
        <h3 className="mb-3 text-base font-bold text-gray-800">{title}</h3>
        {children}
      </div>
    </dialog>
  );
}
