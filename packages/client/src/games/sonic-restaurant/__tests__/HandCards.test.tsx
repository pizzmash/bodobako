import type { Card, GamePlayerView } from "@bodobako/shared";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { HandCards } from "../HandCards";

function view(hand: Card[], currentPath: Card[]): GamePlayerView<"sonic-restaurant"> {
  return {
    phase: "playing", playerIds: ["a", "b"],
    hands: { a: hand, b: ["?"] },
    currentPath, playedCardsHistory: currentPath, lastCompletedMenu: null,
    finishedOrder: [], finished: false,
  };
}

it.each([false, true])("出せる札が変わっても表示は変えず、押した札の位置を送る（compact=%s）", compact => {
  const play = vi.fn();
  const hand = (path: Card[]) => (
    <HandCards state={view(["メン", "ラー", "メン"], path)} playerId="a" onCardPlay={play} compact={compact} />
  );

  const { rerender } = render(hand([]));
  const strip = screen.getByRole("group", { name: "自分の手札" });
  const before = strip.innerHTML;
  rerender(hand(["ラー"]));
  expect(strip.innerHTML).toBe(before);

  fireEvent.click(within(strip).getByRole("button", { name: "ラー" }));
  expect(play).not.toHaveBeenCalled();
  expect(screen.getByText("「ラー」は今は出せません")).toBeDefined();

  fireEvent.click(within(strip).getAllByRole("button", { name: "メン" })[1]);
  expect(play).toHaveBeenCalledExactlyOnceWith("メン", 2);
});

it("連打の直後に手札が詰まっても、隣の札に揺れが移らない", () => {
  const play = vi.fn();
  const { rerender } = render(
    <HandCards state={view(["ラー", "メン", "エビ"], [])} playerId="a" onCardPlay={play} compact />
  );
  fireEvent.click(screen.getByRole("button", { name: "ラー" }));
  // 「ラー」の確定前は「メン」をまだ出せない。
  fireEvent.click(screen.getByRole("button", { name: "メン" }));
  expect(play).toHaveBeenCalledExactlyOnceWith("ラー", 0);
  expect(screen.getByRole("button", { name: "メン" }).classList.contains("sr-shaking")).toBe(true);

  rerender(<HandCards state={view(["メン", "エビ"], ["ラー"])} playerId="a" onCardPlay={play} compact />);
  expect(screen.getByRole("button", { name: "エビ" }).classList.contains("sr-shaking")).toBe(false);
  expect(screen.queryByText("「メン」は今は出せません")).toBeNull();
});
