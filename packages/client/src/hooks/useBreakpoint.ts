import { useMemo, useSyncExternalStore } from "react";

/** 回転時に同じレンダーで新しい画面条件を参照する。 */
export function useMediaQuery(query: string): boolean {
  const media = useMemo(() => {
    const matcher = window.matchMedia(query);
    return {
      matches: () => matcher.matches,
      subscribe: (notify: () => void) => {
        matcher.addEventListener("change", notify);
        return () => matcher.removeEventListener("change", notify);
      },
    };
  }, [query]);
  return useSyncExternalStore(media.subscribe, media.matches);
}

/** minWidth (px) 以上なら true。 */
export function useBreakpoint(minWidth: number): boolean {
  return useMediaQuery(`(min-width: ${minWidth}px)`);
}
