import clsx from "clsx";
import { useLayoutEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  title: string;
  children: ReactNode;
  onClose?: () => void;
  className?: string;
}

/** 共通画面用。待機室の退出は専用ボタンに限り、重ねたダイアログだけを閉じる。 */
export function Modal({ title, children, onClose, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={clsx("bb bb-modal", className)}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bb-modal-body">{children}</div>
    </dialog>
  );
}
