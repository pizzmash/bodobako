import { hyperRobotDefinition as game } from "@bodobako/shared";
import type { HyperRobotState } from "@bodobako/shared";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BiddingPanel } from "../BiddingPanel";
import { useDeadline } from "../hooks/useDeadline";
import { useRobotControls } from "../hooks/useRobotControls";

function puzzle(): HyperRobotState {
  const initial = game.createInitialState(["host", "guest"]);
  const state = game.applyMove(initial, { type: "start-game", winChips: 1 }, "host");
  return {
    ...state,
    currentTarget: { color: "red", id: 0, position: { row: 0, col: 14 } },
    rightWalls: Array.from({ length: 16 }, () => Array(16).fill(false)),
    bottomWalls: Array.from({ length: 16 }, () => Array(16).fill(false)),
    robots: {
      red: { row: 0, col: 0 }, yellow: { row: 0, col: 15 }, green: { row: 1, col: 1 },
      blue: { row: 8, col: 10 }, silver: { row: 13, col: 4 },
    },
  };
}

afterEach(() => vi.useRealTimers());

describe("期限表示", () => {
  it("Game Lab では実時間が経過しても再生中の局面の時刻を維持する", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook((time) => useDeadline(7_000, time, true), { initialProps: 2_000 });
    act(() => vi.advanceTimersByTime(70_000));
    expect(result.current).toBe(5);
    rerender(4_000);
    expect(result.current).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("端末時刻にずれがあっても秒数の境界で更新し、タブの復帰時に追いつく", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const initialProps: { at: number | null; now: number } = { at: 60_100, now: 1_900 };
    const { result, rerender } = renderHook(
      ({ at, now }) => useDeadline(at, now),
      { initialProps },
    );
    expect(result.current).toBe(59);
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe(58);
    vi.setSystemTime(1_057_500);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current).toBe(1);
    act(() => vi.advanceTimersByTime(700));
    expect(result.current).toBe(0);
    rerender({ at: 120_000, now: 60_000 });
    expect(result.current).toBe(60);
    rerender({ at: null, now: 80_000 });
    expect(result.current).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("手数の宣言", () => {
  it("他の人の宣言中も入力は維持する。編集中には古い数で確定できない", () => {
    const send = vi.fn();
    const state = puzzle();
    const panel = (s: HyperRobotState) => (
      <BiddingPanel state={s} playerId="host" getName={(id) => id} send={send} />
    );
    const { rerender } = render(panel(state));
    const field = screen.getByRole("spinbutton") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "7" } });
    const guest = game.applyMove(state, { type: "bid", count: 8 }, "guest");
    rerender(panel(guest));
    expect(field.value).toBe("7");
    fireEvent.click(screen.getByText("宣言する"));
    expect(send).toHaveBeenCalledWith({ type: "bid", count: 7 });
    rerender(panel(game.applyMove(guest, { type: "bid", count: 7 }, "host")));
    fireEvent.click(screen.getByRole("button", { name: "減らす" }));
    expect(screen.queryByRole("button", { name: /確定する/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "7手に戻す" }));
    expect(field.value).toBe("7");
    fireEvent.click(screen.getByRole("button", { name: /確定する/ }));
    expect(send).toHaveBeenLastCalledWith({ type: "confirm-bid" });
  });
});

describe("解答中のキーボード操作", () => {
  it("目標色を選択し、壁・キーリピート・応答前の連打を除外する", () => {
    const state = puzzle();
    const send = vi.fn();
    const { result, rerender } = renderHook((s) => useRobotControls(s, true, send), { initialProps: state });
    expect(result.current.selected).toBe("red");
    expect(result.current.destinations).toEqual({ right: { row: 0, col: 14 }, down: { row: 15, col: 0 } });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    fireEvent.keyDown(window, { key: "ArrowDown", ctrlKey: true });
    expect(send).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "move-robot", color: "red", direction: "down", moveCount: 0 });
    rerender({ ...state, moveCount: 1, robots: { ...state.robots, red: { row: 15, col: 0 } } });
    fireEvent.keyDown(window, { key: "5" });
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(send).toHaveBeenLastCalledWith({ type: "move-robot", color: "silver", direction: "up", moveCount: 1 });
  });

  it("未達で切断後、同じ局面に復帰したら操作をやり直せる。一覧のスクロールでは動かない", () => {
    const state = puzzle();
    const send = vi.fn();
    const { rerender } = renderHook((active) => useRobotControls(state, active, send), { initialProps: true });
    render(<ul tabIndex={0} />);
    fireEvent.keyDown(screen.getByRole("list"), { key: "ArrowRight" });
    expect(send).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    rerender(false);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(send).toHaveBeenCalledTimes(1);
    rerender(true);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("虹は未選択から始まり、モーダル内・入力欄・一覧・非表示の画面では反応しない", () => {
    const state = puzzle();
    state.currentTarget!.color = "rainbow";
    const send = vi.fn();
    const { result, rerender } = renderHook((active) => useRobotControls(state, active, send), { initialProps: true });
    expect(result.current.selected).toBeNull();
    const { unmount } = render(<><input /><dialog open /></>);
    fireEvent.keyDown(window, { key: "1" });
    expect(result.current.selected).toBeNull();
    unmount();
    render(<><input /><ol tabIndex={0} /><div role="region" tabIndex={0} /></>);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "2" });
    expect(result.current.selected).toBeNull();
    fireEvent.keyDown(window, { key: "2" });
    expect(result.current.selected).toBe("yellow");
    fireEvent.keyDown(screen.getByRole("list"), { key: "ArrowLeft" });
    fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowDown" });
    expect(send).not.toHaveBeenCalled();
    rerender(false);
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(send).not.toHaveBeenCalled();
    rerender(true);
    expect(result.current.selected).toBe("yellow");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(result.current.selected).toBeNull();
  });
});
