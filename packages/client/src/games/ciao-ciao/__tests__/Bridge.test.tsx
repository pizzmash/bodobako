import { ciaoCiaoDefinition } from "@bodobako/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Bridge } from "../Bridge";
import { BridgeStandings } from "../BridgeStandings";

it("同じマスのコマに各自の色の矢印とプロフィール画像を表示し、画像がない人だけ共通アイコンにする", () => {
  const state = ciaoCiaoDefinition.createInitialState(["b", "a", "c"]);
  const colors: Record<string, string> = { a: "red", b: "green", c: "blue" };
  const names: Record<string, string> = { a: "あおい", b: "かえで", c: "ゲスト" };
  render(
    <Bridge
      compact={false}
      state={state}
      getName={id => names[id]}
      getMeepleColor={id => colors[id]}
      photoURLs={{ a: "/a.webp", b: "/b.webp" }}
    />,
  );

  const start = screen.getByRole("group", { name: "START" });
  const bubbles = start.querySelectorAll<HTMLElement>(".ciao-bubbles > div");
  expect(bubbles).toHaveLength(3);
  for (const [i, id] of state.playerIds.entries()) {
    const arrow = bubbles[i].firstElementChild as HTMLElement;
    expect(arrow.style.borderBottom).toBe(`5px solid ${colors[id]}`);
    const image = bubbles[i].querySelector("img");
    if (id === "c") {
      expect(image).toBeNull();
      expect(bubbles[i].querySelector("svg")).not.toBeNull();
    } else {
      expect(image?.alt).toBe(names[id]);
      expect(image?.getAttribute("src")).toBe(`/${id}.webp`);
    }
  }

  fireEvent.error(screen.getByAltText("かえで"));
  expect(screen.queryByAltText("かえで")).toBeNull();
  expect(screen.getByAltText("あおい")).toBeDefined();
});

it("得点表は終局時にだけコマを各プレイヤーのプロフィール画像に切り替える", () => {
  const state = ciaoCiaoDefinition.createInitialState(["b", "a", "c"]);
  const names: Record<string, string> = { a: "あおい", b: "かえで", c: "ゲスト" };
  const props = {
    playerId: "a",
    getName: (id: string) => names[id],
    getMeepleColor: () => "green",
    photoURLs: { a: "/mine.webp", b: "/other.webp" },
  };
  const { rerender, getByRole } = render(<BridgeStandings {...props} state={state} final={false} />);
  const heading = (name: string) => getByRole("rowheader", { name });
  expect(heading("あなた").querySelector("img")).toBeNull();
  expect(heading("あなた").querySelector("svg")).not.toBeNull();

  rerender(<BridgeStandings {...props} state={{ ...state, finished: true }} final />);
  expect(heading("あなた").querySelector("img")?.getAttribute("src")).toBe("/mine.webp");
  const other = heading("かえで").querySelector("img")!;
  expect(other.getAttribute("src")).toBe("/other.webp");
  const guestIcon = heading("ゲスト").querySelector("svg");
  expect(guestIcon).not.toBeNull();
  fireEvent.error(other);
  expect(heading("かえで").querySelector("svg")?.outerHTML).toBe(guestIcon?.outerHTML);
  expect(heading("あなた").querySelector("img")).not.toBeNull();
});
