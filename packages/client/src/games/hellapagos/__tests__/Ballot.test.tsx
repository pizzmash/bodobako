import { hellapagos, hellapagosDefinition } from "@bodobako/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useGameProfiles } from "../../../components/AppHeader/hooks/useParticipantProfiles";
import { Avatar } from "../../../components/ui/Avatar";
import { Ballot } from "../Ballot";
import { Island } from "../context";

vi.mock("../../../context/AuthContext", () => ({
  useAuth: () => ({ profilePhotoURL: "/mine.png", firebaseUser: { photoURL: "/google.png" } }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("入室順とは異なる席順で投票者と投票先の画像を表示し、ゲストと読込失敗時は共通アイコンに戻す", async () => {
  const players = [
    { id: "C", name: "波", userId: "uidC" },
    { id: "A", name: "海", userId: "uidA" },
    { id: "D", name: "風" },
    { id: "B", name: "帆", userId: "uidB" },
  ];
  const api = vi.fn(async (url: string) => Response.json({ photoURL: "/" + url.split("/").at(-2) + ".png" }));
  vi.stubGlobal("fetch", api);
  const state = hellapagosDefinition.createInitialState(["A", "B", "C", "D"]);
  const b = state.board;
  b.phase = "vote";
  b.need = "food";
  b.food = 3;
  b.round = 1;
  b.ballot = {
    voters: [0, 1, 2, 3],
    candidates: [0, 1, 2, 3],
    submitted: [2],
    revealed: {},
    crystal: null,
    double: null,
    tied: [],
  };
  state.votes[2] = 1;
  const v = hellapagos.getHellapagosView(state, "A");
  const send = vi.fn();
  const name = (seat: number) => players.find((p) => p.id === b.seats[seat].id)!.name;
  function TestBallot() {
    const { photoURLs } = useGameProfiles(players, "A");
    return (
      <Island.Provider value={{ v, name, photoURLs, send }}>
        <Ballot />
      </Island.Provider>
    );
  }

  render(<TestBallot />);
  const voters = screen.getByRole("list", { name: "投票状況" });
  const faces = voters.querySelectorAll(".hp-face");
  expect(faces).toHaveLength(4);
  expect(faces[0].querySelector("img")?.getAttribute("src")).toBe("/mine.png");
  await waitFor(() => expect(faces[1].querySelector("img")?.getAttribute("src")).toBe("/uidB.png"));
  const broken = faces[2].querySelector("img")!;
  expect(broken.getAttribute("src")).toBe("/uidC.png");
  fireEvent.error(broken);
  const standard = render(<Avatar displayName="ゲスト" size={26} />).container.innerHTML;
  expect(faces[2].innerHTML).toBe(standard);
  expect(faces[3].innerHTML).toBe(standard);
  expect(voters.textContent).not.toContain("→");

  fireEvent.click(screen.getByRole("button", { name: "投票先を選ぶ" }));
  const option = screen.getByRole("button", { name: /帆/ });
  expect(option.querySelector("img")?.getAttribute("src")).toBe("/uidB.png");
  fireEvent.click(option);
  const confirm = screen.getByRole("button", { name: /に1票を投じる/ });
  expect(confirm.querySelector("img")?.getAttribute("src")).toBe("/uidB.png");
  fireEvent.click(confirm);
  expect(send).toHaveBeenCalledWith({ type: "vote", target: 1 });
  expect(api).toHaveBeenCalledTimes(3);
});
