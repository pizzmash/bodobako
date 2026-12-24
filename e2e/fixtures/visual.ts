import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

// OS の日本語フォントや Google Fonts に依存させない。テスト用 CSS はアプリに配信しない。
const dir = resolve("node_modules/@fontsource-variable/noto-sans-jp");
const face = readFileSync(join(dir, "index.css"), "utf8").replaceAll("url(./files/", "url(/__visual-fonts/");

export async function stabilizeFonts(page: Page) {
  await page.route("**/__visual-fonts/*.woff2", route => route.fulfill({
    path: join(dir, "files", basename(route.request().url())), contentType: "font/woff2",
  }));
  await page.addStyleTag({ content: `${face}
    *, *::before, *::after { font-family: 'Noto Sans JP Variable', sans-serif !important; }
  ` });
  await page.evaluate(async () => {
    await document.fonts.load('400 16px "Noto Sans JP Variable"', "対戦");
    await document.fonts.ready;
  });
}
