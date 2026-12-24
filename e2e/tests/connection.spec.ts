import { expect } from "@playwright/test";
import { controlConnection, networkTest as test } from "../fixtures/network";
import { startMatch } from "../fixtures/room";

test("ブラフィットで通信断の間に相手が伏せた札を再読み込みなしで反映する", async ({ network }) => {
  const host = await network.seat("host");
  const guest = await network.seat("guest");
  const connection = await controlConnection(host);
  await startMatch([host, guest], "ブラフィット", ["Host", "Guest"]);
  const phase = host.locator(".bf-phase");
  await expect(phase).toContainText("0 / 2");
  await guest.getByRole("button", { name: "指し値 5 を選ぶ", exact: true }).click();
  await connection.disconnect();
  await guest.getByRole("button", { name: "5 を伏せる" }).click();
  await expect(guest.locator(".bf-phase")).toContainText("1 / 2");
  await expect(phase).toContainText("0 / 2");
  connection.restore();
  await expect(phase).toContainText("1 / 2", { timeout: 10_000 });
  await expect.poll(() => {
    const applied = network.events.find(e => e.seat === "guest" && e.event === "apply" && e.revision === 1);
    const restored = network.events.find(e => e.seat === "host" && e.event === "restore" && e.revision === 1);
    return applied?.game && applied.game === restored?.game && restored.type === "session:reconnect";
  }).toBe(true);
  await host.getByRole("button", { name: "指し値 3 を選ぶ", exact: true }).click();
  await host.getByRole("button", { name: "3 を伏せる" }).click();
  for (const page of [host, guest]) await expect(page.locator(".bf-phase")).toContainText("争奪戦");
});

test("通信断中の退出と再戦希望を復元し、同じ席で再戦できる", async ({ network }) => {
  const [host, guest, leaving] = await Promise.all(["host", "guest", "third"].map(network.seat));
  const connection = await controlConnection(host);
  await startMatch([host, guest, leaving], "ブラフィット", ["Host", "Guest", "Third"]);
  for (const page of [host, guest, leaving]) await expect(page.locator(".bf-phase")).toContainText("0 / 3");
  await connection.disconnect();
  leaving.once("dialog", (dialog) => dialog.accept());
  await leaving.goBack();
  await expect(leaving).toHaveURL("/");
  await guest.getByLabel("再戦を希望する").click();
  await guest.reload();
  await expect(guest.getByText("ホスト待ち...")).toBeVisible();
  connection.restore();
  await expect(host.getByRole("heading", { name: "対戦終了" })).toBeVisible({ timeout: 10_000 });
  await host.getByLabel("再戦する").click();
  await expect(host.getByText("再戦希望者 (2人)")).toBeVisible();
  await host.getByRole("button", { name: "このメンバーで再戦" }).click();
  for (const page of [host, guest]) await expect(page.locator(".bf-phase")).toContainText("0 / 2");
});
