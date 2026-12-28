import { createRoot } from "react-dom/client";
import { Pot, center } from "./games/quacks/Pot";
import { Defs } from "./games/quacks/Pieces";
import "./games/quacks/table.css";

const root = createRoot(document.getElementById("root"));
window.trackCenters = Array.from({ length: 54 }, (_, i) => center(i, false));
document.documentElement.style.background = "transparent";
document.body.style.background = "transparent";
// 実画面は本人の鍋に限定。購入・候補・他席やサイドバーを描画しない。
window.showPot = ({ seat, tick }) =>
  root.render(
    <div
      key={tick}
      data-tick={tick}
      className="qs-root"
      style={{ width: 1080, height: 994, background: "transparent" }}
    >
      <Defs />
      <Pot seat={seat} tubes={false} />
    </div>,
  );
