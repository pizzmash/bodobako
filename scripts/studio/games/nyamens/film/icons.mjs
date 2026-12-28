// 既存のクライアントと同じ JSX 設定を使い、役職とイベントの SVG だけを取り出す。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { WorkshopCat, EventBadge } from "../../../../../packages/client/src/games/nyamens/WorkshopArt.tsx";

const name = process.argv[2];
if (!name || !/^[\w-]+$/.test(name)) throw Error("収録名を指定してください");
const root = ".studio/" + name + "/art/";
mkdirSync(root, { recursive: true, mode: 0o700 });
for (const id of ["nyamens", "assassin", "okami", "shirokuma", "tuning"]) {
  const role = id === "nyamens" || id === "assassin";
  const svg = renderToStaticMarkup(role ? createElement(WorkshopCat, { role: id }) : createElement(EventBadge, { event: id }));
  const size = role ? 'width="1000" height="852"' : 'width="576" height="560"';
  writeFileSync(root + id + ".svg", svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ' + size + " "), { mode: 0o600 });
}
