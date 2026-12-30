import { createRoot } from "react-dom/client";
import { Pot, center } from "./games/quacks/Pot";
import { Coin, Defs } from "./games/quacks/Pieces";
import { Chip } from "./games/quacks/Ingredients";
import { Die, ScoreBoard } from "./games/quacks/Scores";
import "./games/quacks/table.css";

const root = createRoot(document.getElementById("root"));
window.trackCenters = Array.from({ length: 54 }, (_, i) => center(i, false));
document.documentElement.style.background = "transparent";
document.body.style.background = "transparent";

// 図解や買い物でも鍋と同じ Chip を切り出す。ボタンや選択肢はマウントしない。
function Pieces({ keys, size, columns }) {
  const width = size * columns;
  const height = size * Math.ceil(keys.length / columns);
  return (
    <svg width={width} height={height} className="sheet">
      {keys.map((name, i) => (
        <g
          key={name}
          data-piece={name}
          transform={`translate(${(i % columns) * size} ${Math.floor(i / columns) * size})`}
        >
          {name.startsWith("face") ? (
            <Die face={name.slice(4)} size={size} />
          ) : /^(seat|drop|rat)\d$/.test(name) ? (
            <Coin kind={name.slice(0, -1)} seat={Number(name.at(-1))} size={size} />
          ) : (
            <Chip chip={name} size={size} />
          )}
        </g>
      ))}
    </svg>
  );
}

window.showTable = ({ scene, tick }) => {
  const width = scene.kind === "pot" ? 1500 : scene.kind === "score" ? 1400 : scene.columns * scene.size;
  root.render(
    <div
      key={tick}
      data-tick={tick}
      className="qs-root"
      style={{ width, height: scene.kind === "pot" ? 1380 : "auto", background: "transparent" }}
    >
      <Defs />
      {scene.kind === "score" ? (
        <ScoreBoard view={scene.view} />
      ) : scene.kind === "pot" ? (
        <Pot seat={scene.seat} tubes={false} />
      ) : (
        <Pieces {...scene} />
      )}
    </div>,
  );
};
