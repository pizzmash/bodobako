import { hellapagos, hellapagosActions, type HellapagosAction } from "@bodobako/shared";
import { Axe, Fish, Droplets, Ship, TriangleAlert } from "lucide-react";
import { useContext, useState } from "react";
import { Island } from "./context";
import { Sheet } from "./island";

const icons = [Fish, Droplets, Axe, Ship];

export function Actions() {
  const { v, send } = useContext(Island);
  const [selected, select] = useState<HellapagosAction | null>(null);
  const [extra, setExtra] = useState(0);
  const { board: b, remaining } = v;
  const who = b.turns[0];
  const myTurn = who === v.me;
  const gear = v.equipment[who];
  const rain = hellapagos.storm(b) ? 2 : Number(b.skies.at(-1));
  const water = rain * (gear.includes("flask") ? 2 : 1);
  const safe = gear.includes("axe") ? 2 : 1;
  const gain = safe + extra;
  const raft = Math.min(12 - b.rafts, Math.floor((b.wood + gain) / 6));
  const fishMin = Math.min(36 - b.food, gear.includes("rod") ? 2 : 1);
  const fishMax = Math.min(36 - b.food, gear.includes("rod") ? 5 : 3);
  const info = {
    fish: "食料 ＋" + fishMin + (fishMin < fishMax ? "〜" + fishMax : ""),
    water: "水 ＋" + Math.min(36 - b.water, water),
    chop: "木材 ＋" + safe + "〜" + (safe + 5),
    search: remaining ? "手札 ＋1" : "山札なし",
  };
  const blocked = (a: HellapagosAction) => (a === "search" && !remaining) || (b.forced && b.forced !== a);
  return (
    <>
      {b.forced && <p>Pendulum により「{hellapagos.actionNames[b.forced]}」に指定されています。</p>}
      <div className="hp-actions">
        {hellapagosActions.map((action, i) => {
          const Icon = icons[i];
          return (
            <button
              key={action}
              disabled={!myTurn || !!blocked(action)}
              className={"hp-action hp-" + action}
              onClick={() => {
                select(action);
                setExtra(0);
              }}
            >
              <span className="hp-scene" />
              <span className="hp-caption">
                <strong>
                  <Icon size={17} />
                  {hellapagos.actionNames[action]}
                </strong>
                <small>{info[action]}</small>
              </span>
            </button>
          );
        })}
      </div>
      {selected && !blocked(selected) && (
        <Sheet title={hellapagos.actionNames[selected]} close={() => select(null)}>
          <div className={"hp-preview hp-" + selected}>
            <span className="hp-scene" />
          </div>
          {selected === "fish" && (
            <>
              <h3>{info.fish}</h3>
              <p>
                袋から玉を{gear.includes("rod") ? "釣り竿で2個" : "1個"}
                引き、魚の数だけ食料を得ます（上限36）。黒玉でもマヒしません。
              </p>
              <div className="hp-bag">
                {[1, 1, 1, 2, 2, 3].map((n, i) => (
                  <span key={i}>{n}</span>
                ))}
              </div>
            </>
          )}
          {selected === "water" && (
            <>
              <h3>
                雨量 {rain}
                {gear.includes("flask") && " × 水筒2倍"}　水 ＋{Math.min(36 - b.water, water)}
              </h3>
              <p>
                {!water
                  ? "晴天のため水は得られません。手番を消費します。"
                  : "共有の水が " +
                    b.water +
                    " → " +
                    Math.min(36, b.water + water) +
                    " になります（上限36）。"}
              </p>
            </>
          )}
          {selected === "search" && (
            <>
              <h3>難破船の山札　残り{remaining}枚</h3>
              <p>一番上の札1枚を手札に加えます。何を引いたかは自分だけが確認できます。</p>
            </>
          )}
          {selected === "chop" && (
            <>
              <h3>
                安全な{safe}本{safe === 2 && "（斧）"}に何本足す？
              </h3>
              <div className="hp-extra">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setExtra(n)} aria-pressed={extra === n}>
                    +{n}
                  </button>
                ))}
              </div>
              <p className="font-bold">
                {extra ? "成功で" : "安全に"}木材 ＋{gain}
                {raft > 0 && "　いかだ" + raft + "枚完成！"}
              </p>
              <div className="hp-risk">
                <i style={{ width: (extra / 6) * 100 + "%" }} />
              </div>
              <p>
                <TriangleAlert size={16} className="inline" /> 毒ヘビの確率 {extra}/6（
                {Math.round((extra / 6) * 100)}%）
              </p>
              <p>
                黒玉を引くと安全な{safe}
                本だけを得てマヒし、翌日の行動終了まで行動と投票ができません。解毒すると今回の木材は0本です。
              </p>
            </>
          )}
          <button
            className="hp-primary hp-bottom"
            onClick={() => send({ type: "act", action: selected, extra })}
          >
            {selected === "chop"
              ? "追加" + extra + "本で伐採する"
              : hellapagos.actionNames[selected] + "を実行"}
          </button>
        </Sheet>
      )}
    </>
  );
}
