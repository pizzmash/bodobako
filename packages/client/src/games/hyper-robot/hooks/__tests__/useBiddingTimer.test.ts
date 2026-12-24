import { getGameDefinition } from "@bodobako/shared";
import { fixedRuntime } from "@bodobako/shared/testing";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useBiddingTimer } from "../useBiddingTimer";

const def = getGameDefinition("hyper-robot");
const initial = def.getPlayerView(def.createInitialState(["a", "b"], "a", fixedRuntime(1)), "a");
const retry = { ...initial, phase: "bidding" as const, isRetry: true, timerVersion: 1 };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it("復帰後は端数を含めた残り時間で締め切り、再描画しても一度だけ送る", () => {
  const send = vi.fn();
  const { result, rerender } = renderHook(() => useBiddingTimer({ ...retry, timerElapsedMs: 58_500 }, send));
  expect(result.current).toBe(2);
  act(() => { vi.advanceTimersByTime(500); });
  expect(result.current).toBe(1);
  rerender();
  act(() => { vi.advanceTimersByTime(999); });
  expect(send).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(2000); });
  expect(result.current).toBe(0);
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "end-bidding" });
});

it("開始時刻がない旧データは60秒から開始し、最少手数更新と解答移行で旧タイマーを破棄する", () => {
  const send = vi.fn();
  const { result, rerender } = renderHook(state => useBiddingTimer(state, send), {
    initialProps: initial,
  });
  rerender(retry);
  expect(result.current).toBe(60);
  act(() => { vi.advanceTimersByTime(59_000); });
  expect(result.current).toBe(1);
  rerender({ ...retry, timerVersion: 2 });
  act(() => { vi.advanceTimersByTime(2000); });
  expect(result.current).toBe(58);
  rerender({ ...retry, phase: "solving" });
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(send).not.toHaveBeenCalled();
});
