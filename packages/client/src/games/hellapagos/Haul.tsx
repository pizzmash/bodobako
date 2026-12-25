import { hellapagos, hellapagosCards } from "@bodobako/shared";
import { Droplets, Fish, LockKeyhole, Ship, TreePine } from "lucide-react";
import { useContext } from "react";
import { Island } from "./context";
import { Art } from "./island";

const labels = { fish: "食料", water: "水", chop: "木材", search: "手札" };
const icons = { fish: Fish, water: Droplets, chop: TreePine, search: Ship };

export function Haul() {
  const { v, name } = useContext(Island);
  const result = v.board.actionResult;
  if (!result) return null;
  const { actor, action, balls, gain, built } = result;
  const Icon = icons[action];
  const drawn = v.hand.find((c) => c.key === v.drawnKey);
  const snake = action === "chop" && balls.includes(3);
  const mine = actor === v.me;
  return (
    <div className="hp-haul" role="status">
      <div>
        <h2>
          {mine ? "あなた" : name(actor)}の{hellapagos.actionNames[action]}
        </h2>
        <div className="hp-loot">
          {balls.map((n, index) => (
            <span
              key={index}
              style={{ animationDelay: index * 90 + "ms" }}
              className={n === 3 ? "hp-black" : ""}
              aria-label={n === 3 ? "黒玉" : "白玉"}
            >
              {action === "fish" ? n : n === 3 ? "毒" : snake ? "白" : "+1"}
            </span>
          ))}
          {v.board.interrupt?.type !== "snake" && (
            <strong>
              <Icon size={19} />
              {labels[action]} ＋{gain}
            </strong>
          )}
          {built > 0 && <strong>いかだ{built}枚完成！</strong>}
        </div>
        {snake && !v.board.interrupt && <p>解毒成功。今回の木材は失いました。</p>}
        {mine && v.hand.some((c) => c.kind === "coffee") && v.board.phase === "rest" && (
          <p>手札のコーヒーでもう1回行動できます。</p>
        )}
      </div>
      {drawn && (
        <div className="hp-treasure">
          <Art kind={drawn.kind} />
          <div>
            <small>
              <LockKeyhole size={12} className="inline" /> 自分だけに表示
            </small>
            <strong>{hellapagosCards[drawn.kind].name}</strong>
            {hellapagosCards[drawn.kind].hint}
          </div>
        </div>
      )}
    </div>
  );
}
