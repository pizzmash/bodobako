import { useLayoutEffect, useRef, useState } from "react";

/**
 * ResizeObserver を使ってコンテナ幅に対するボードのスケールを計算する。
 * @param boardPx - ボードの元サイズ（px）
 * @param zoom - 虫眼鏡で切り替えたフレームは ResizeObserver 通知を待たずに再計測する
 * @returns [ref, scale] — ref をコンテナ要素に渡す
 */
export function useBoardScale(boardPx: number, zoom: boolean): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      setScale(el.getBoundingClientRect().width / boardPx);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [boardPx, zoom]);

  return [ref, scale];
}
