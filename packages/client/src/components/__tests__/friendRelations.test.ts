import { renderHook, waitFor } from "@testing-library/react";
import type { User } from "firebase/auth";
import { afterEach, expect, it, vi } from "vitest";
import { useFriendRelations } from "../AppHeader/hooks/useFriendRelations";

afterEach(() => { vi.unstubAllGlobals(); });

it("自分とゲストの席だけなら取得せず、同じ相手なら一覧取得を繰り返さない", async () => {
  const request = vi.fn(async (url: string) => Response.json(
    url.endsWith("/followers") ? [{ uid: "other", isFollowing: true }] : [{ uid: "other" }],
  ));
  vi.stubGlobal("fetch", request);
  const { result, rerender } = renderHook((seats: { userId?: string }[]) =>
    useFriendRelations(seats, "current", { uid: "me" } as User), {
    initialProps: [{ userId: "me" }, {}],
  });
  expect(request).not.toHaveBeenCalled();
  rerender([{ userId: "me" }, { userId: "other" }]);
  await waitFor(() => expect(result.current.relationByUid).toEqual({ other: "friend" }));
  rerender([{ userId: "other" }, {}, { userId: "me" }]);
  expect(request).toHaveBeenCalledTimes(2);
  rerender([{ userId: "next" }, { userId: "me" }]);
  await waitFor(() => expect(result.current.relationByUid).toEqual({ next: "none" }));
  expect(request).toHaveBeenCalledTimes(4);
});
