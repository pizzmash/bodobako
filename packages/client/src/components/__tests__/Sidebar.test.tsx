import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Sidebar } from "../Sidebar";

const useAuth = vi.fn();
vi.mock("../../context/AuthContext", () => ({ useAuth: () => useAuth() }));

function account(uid: string) {
  return {
    firebaseUser: { uid, displayName: "テスト" },
    appDisplayName: uid,
    idToken: "test-token",
    profilePhotoURL: null,
    cardStyle: { accentColor: "#14b8a6", bgPattern: "dots" },
    updateDisplayName: vi.fn().mockResolvedValue(undefined),
    updateCardStyle: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("プロフィールの表示名と色・背景を別々に保存し、背景選択を閉じてもメニューに残る", async () => {
  const user = account("みずたま");
  useAuth.mockReturnValue(user);
  const close = vi.fn();
  render(<Sidebar isOpen onClose={close} />);

  const name = screen.getByRole<HTMLInputElement>("textbox", { name: "アプリ表示名" });
  expect(name.value).toBe("みずたま");
  fireEvent.change(name, { target: { value: "  朝日  " } });
  fireEvent.click(screen.getByRole("button", { name: "表示名を保存する" }));
  await screen.findByText("保存しました");
  expect(user.updateDisplayName).toHaveBeenCalledWith("朝日");
  expect(user.updateCardStyle).not.toHaveBeenCalled();

  expect(screen.getByRole<HTMLInputElement>("radio", { name: "カラー ティール" }).checked).toBe(true);
  expect(screen.getByRole("button", { name: "ドット" }).getAttribute("aria-pressed")).toBe("true");
  const preview = screen.getByText("みずたま").closest<HTMLElement>(".bb-seat")!;
  expect(preview.style.backgroundImage).toContain("radial-gradient");
  expect(preview.style.getPropertyValue("--bb-seat-color")).toBe("#14b8a6");
  fireEvent.click(screen.getByRole("radio", { name: "カラー オレンジ" }));
  const more = screen.getByRole("button", { name: "その他のパターン" });
  fireEvent.click(more);
  const picker = () => screen.getByRole("dialog", { name: "背景パターンを選ぶ" });
  fireEvent(picker(), new Event("cancel", { bubbles: true, cancelable: true }));
  expect(close).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog", { name: "背景パターンを選ぶ" })).toBeNull();

  fireEvent.click(more);
  fireEvent.click(within(picker()).getByRole("button", { name: "No.0589" }));
  expect(preview.style.backgroundImage).toBe("");
  expect(preview.style.getPropertyValue("--bb-seat-color")).toBe("#f97316");
  expect(preview.querySelector<HTMLElement>(".bb-seat-pattern")?.style.backgroundImage).toContain("svg-pattern0589.svg");
  fireEvent.click(screen.getByRole("button", { name: "プレイヤーカードを保存する" }));
  await waitFor(() => expect(user.updateCardStyle).toHaveBeenCalledWith({
    accentColor: "#f97316", bgPattern: "svg-pattern0589",
  }));
  fireEvent.click(screen.getByRole("button", { name: "サインアウト" }));
  expect(user.signOut).toHaveBeenCalledOnce();
});

it("ユーザーが切り替わると、表示名・カードの編集中の値やフレンド情報を引き継がない", async () => {
  const first = account("ひなた");
  useAuth.mockReturnValue(first);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([
    { uid: "p1", displayName: "みなと", friendCode: "1234ABCD", isFollowing: true },
  ])));
  const view = <Sidebar isOpen onClose={vi.fn()} />;
  const { rerender } = render(view);
  const tabs = () => within(screen.getByRole("tablist", { name: "マイページ" }));
  const friendsTab = () => tabs().getByRole("tab", { name: /^フレンド/ });
  fireEvent.keyDown(tabs().getByRole("tab", { name: "アカウント" }), { key: "ArrowRight" });
  await screen.findByText("みなと");
  fireEvent.change(screen.getByRole("textbox", { name: "追加するフレンドのコード" }), { target: { value: "未送信" } });

  useAuth.mockReturnValue({ ...account("あかり"), cardStyle: null });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
  rerender(<Sidebar isOpen onClose={vi.fn()} />);
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "アプリ表示名" }).value).toBe("あかり");
  expect(screen.getByRole<HTMLInputElement>("radio", { name: /カラー自動/ }).checked).toBe(true);
  expect(friendsTab().textContent).toBe("フレンド");
  fireEvent.click(friendsTab());
  await screen.findByText("まだフレンドがいません");
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "追加するフレンドのコード" }).value).toBe("");
  expect(screen.queryByText("みなと")).toBeNull();
});
