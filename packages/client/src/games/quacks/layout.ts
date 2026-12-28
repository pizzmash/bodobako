import { useLayoutEffect, useRef, useState } from "react";

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.floor(n)));

/** 共通ヘッダーとタブを除いた実寸で測る。座標は最後に鍋全体を一度だけ縮尺する。 */
export function tableLayout(width: number, height: number, opponents: number, largeText: boolean) {
  const wide = width >= 960 && height >= 680;
  const horizontal = !wide && width >= 460 && width > height;
  const w = Math.min(width, wide ? 1440 : horizontal ? width : 696);
  const h = wide ? Math.min(height, 960) : height;
  const left = clamp(w * 0.22, 216, 288);
  const right = wide ? clamp(w * 0.25, 248, 324) : clamp(w * 0.38, 212, 320);
  const middle = w - left - right - 48;
  const pot = Math.floor(
    wide
      ? Math.min(middle, ((h - 260) * 25) / 23)
      : horizontal
        ? Math.min(w - 24 - right, ((h - 68) * 25) / 23)
        : Math.min(w - 16, 600, ((h - 240) * 25) / 23),
  );
  const tiny = horizontal && (right < 272 || h < 282 || right < 90 * opponents - 4);
  const scroll = pot < 200 || h < 260 || (!wide && !horizontal && w < 320) || largeText;
  const hint = horizontal || h - 240 - (pot * 23) / 25 >= 72;
  const available = h - 92 - (left * 5) / 7 - 24 - opponents * 64 - (opponents - 1) * 8;
  const card = clamp((available * 56) / 87, 104, 168);
  return {
    w,
    h,
    left,
    right,
    card,
    pot: scroll ? Math.min(width - 16, 500) : pot,
    hint: scroll || hint,
    mode: scroll ? "scroll" : wide ? "wide" : tiny ? "tiny" : horizontal ? "landscape" : "portrait",
    actionWidth: scroll ? Math.min(width - 16, 500) : wide ? middle : horizontal ? right : w - 16,
    horizontal: horizontal && !scroll,
    wide: wide && !scroll,
  };
}
export type Layout = ReturnType<typeof tableLayout>;

export function useTable(opponents: number) {
  const root = useRef<HTMLDivElement>(null);
  const [layout, set] = useState(() => tableLayout(390, 735, opponents, false));
  useLayoutEffect(() => {
    const node = root.current!;
    const measure = () => {
      const large = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) >= 20;
      set(tableLayout(node.clientWidth, node.clientHeight, opponents, large));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(node.querySelector(".qs-measure")!);
    return () => observer.disconnect();
  }, [opponents]);
  return { root, layout };
}
