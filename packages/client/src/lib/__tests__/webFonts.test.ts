import { expect, it, vi } from "vitest";
import { loadWebFonts } from "../webFonts";

it("外部フォントを画面の描画から切り離し、読み込めたものから適用する", () => {
  const append = vi.spyOn(document.head, "append").mockImplementation(() => {});
  try {
    loadWebFonts();
    const links = append.mock.calls.flat().filter(node => node instanceof HTMLLinkElement);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.media).toBe("print");
      link.dispatchEvent(new Event("load"));
      expect(link.media).toBe("all");
    }
  } finally {
    append.mockRestore();
  }
});
