import { ArrowLeft, CircleHelp, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  title: string;
  headingExtra?: ReactNode;
  kind?: "choice" | "confirm" | "reference" | "shop" | "large";
  close?: () => void;
  closeName?: string;
  back?: () => void;
  help?: () => void;
  minimize?: () => void;
  children: ReactNode;
  footer?: ReactNode;
};

/** ゲームタブ内に収め、プレイヤータブと共通ヘッダーを覆わない。 */
export function Dialog({
  title,
  headingExtra,
  kind = "reference",
  close,
  closeName = "閉じる",
  back,
  help,
  minimize,
  children,
  footer,
}: Props) {
  const id = useId();
  const box = useRef<HTMLElement>(null);
  const [prev] = useState(() => document.activeElement);
  useLayoutEffect(() => {
    const node = box.current!;
    node.focus({ preventScroll: true });
    return () => {
      // 上に重ねた画面を閉じ、元の画面の hidden と inert が外れた後に戻す。
      queueMicrotask(() => {
        if (!node.isConnected && prev instanceof HTMLElement && prev.isConnected && !prev.closest("[hidden],[inert]")) {
          prev.focus({ preventScroll: true });
        }
      });
    };
  }, [prev]);
  useEffect(() => {
    const node = box.current!;
    function key(event: KeyboardEvent) {
      if (!node.contains(document.activeElement) || node.closest("[inert]")) return;
      if (event.isComposing) return;
      if (event.key === "Escape" && (back || close)) {
        event.stopPropagation();
        event.preventDefault();
        (back ?? close)?.();
        return;
      }
      const arrows = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
      const arrow = arrows.includes(event.key);
      if (event.key !== "Tab" && !arrow) return;
      if (arrow && document.activeElement?.matches("input,select,textarea")) return;
      const targets = Array.from(
        node.querySelectorAll<HTMLElement>(
          arrow ? "[data-option]:enabled" : "button:enabled, input:enabled, select:enabled, summary, [tabindex='0']",
        ),
      ).filter((el) => el.getClientRects().length && !el.closest("[inert]"));
      const index = targets.indexOf(document.activeElement as HTMLElement);
      if (!targets.length || (arrow && index === -1 && document.activeElement !== node)) return;
      const prev = arrow ? arrows.indexOf(event.key) >= 2 : event.shiftKey;
      if (arrow || (prev ? index <= 0 : index < 0 || index === targets.length - 1)) {
        event.preventDefault();
        targets[
          index < 0 ? (prev ? targets.length - 1 : 0) : (index + (prev ? -1 : 1) + targets.length) % targets.length
        ].focus();
      }
    }
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [back, close]);
  return (
    <div
      className={`qs-shade qs-${kind}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && kind !== "confirm") close?.();
      }}
    >
      <section role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={id} ref={box} className="qs-dialog">
        <header className="qs-dialog-top">
          {back && (
            <button className="qs-btn qs-icon" onClick={back} aria-label="前のページ">
              <ArrowLeft />
            </button>
          )}
          <h2 id={id}>{title}</h2>
          {headingExtra}
          {help && (
            <button className="qs-btn qs-icon" aria-label="遊び方" onClick={help}>
              <CircleHelp size={22} />
            </button>
          )}
          {minimize && (
            <button className="qs-btn" onClick={minimize}>
              盤面を見る
            </button>
          )}
          {close && kind !== "confirm" && (
            <button className="qs-btn qs-icon" aria-label={closeName} onClick={close}>
              <X />
            </button>
          )}
        </header>
        <div className="qs-dialog-body">{children}</div>
        {footer && <div className="qs-dialog-foot">{footer}</div>}
      </section>
    </div>
  );
}
