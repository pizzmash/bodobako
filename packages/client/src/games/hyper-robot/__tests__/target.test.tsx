import { hyperRobotDefinition as game, type HyperRobotView } from "@bodobako/shared";
import { fixedRuntime } from "@bodobako/shared/testing";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { coordinates } from "../constants";
import { useTargetIconMap } from "../hooks/useTargetIconMap";
import { HyperRobotGrid } from "../HyperRobotGrid";
import { Objective } from "../TargetChip";

function Table({ state }: { state: HyperRobotView }) {
  const icons = useTargetIconMap(state.allTargets);
  const target = state.currentTarget;
  return (
    <>
      <HyperRobotGrid state={state} icons={icons} />
      <Objective target={target} Icon={target ? icons.get(target.id) : undefined} />
    </>
  );
}

it("設定中は空のトレイ。虹を含む全17問で中央チップ・目的地・操作欄の記号が一致する", () => {
  const clock = fixedRuntime(1);
  let state = game.createInitialState(["a", "b"], "a", clock);
  const { container, rerender } = render(<Table state={game.getPlayerView(state, "a", clock)} />);
  expect(screen.queryByRole("img", { name: /^中央の目的地チップ/ })).toBeNull();
  state = game.applyMove(state, { type: "start-game", winChips: 1 }, "a", clock);
  const symbols = new Set<string>();
  for (let i = 0; i < 17; i++) {
    rerender(<Table state={game.getPlayerView(state, "a", clock)} />);
    const chip = screen.getByRole("img", { name: /^中央の目的地チップ/ });
    const target = state.currentTarget!;
    const coord = coordinates(target.position);
    const label = chip.getAttribute("aria-label")!;
    expect(label).toContain(coord);
    expect(screen.getByRole("heading").textContent).toContain(coord);
    if (target.color === "rainbow") expect(label).toContain("どの色でも、虹");
    const symbol = chip.querySelector("svg")!.getAttribute("class")!;
    expect(container.querySelector(".hr-reticle")!.parentElement!.querySelector("svg")!.getAttribute("class")).toBe(symbol);
    expect(container.querySelector(".hr-objective span svg")!.getAttribute("class")).toBe(symbol);
    symbols.add(symbol);
    state = game.applyMove(state, { type: "skip-target" }, "a", clock);
  }
  expect(symbols.size).toBe(17);
});
