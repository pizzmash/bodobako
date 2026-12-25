import { hellapagos, hellapagosCards } from "@bodobako/shared";
import { useContext, useState } from "react";
import { Island, selection } from "./context";
import { Art, Crew, Sheet } from "./island";

export function Trading({ initial, close }: { initial: number[]; close: () => void }) {
  const { v, name, send } = useContext(Island);
  const { board: b, me } = v;
  const [keys, setKeys] = useState(initial);
  const [target, choose] = useState<number>();
  const [requested, setCount] = useState(1);
  const [mode, setMode] = useState<"give" | "trade" | "accept">("give");
  const [id, setId] = useState<number>();
  const offer = v.trades.find((t) => t.id === id);
  const give = mode === "give";
  const accept = mode === "accept";
  const targets = hellapagos
    .living(b)
    .filter(
      (i) =>
        i !== me &&
        (give ||
          (v.counts[i] && hellapagos.active(b, i) && !v.trades.some((t) => t.to === i && t.from === me))),
    );
  const picked = v.hand.filter((c) => keys.includes(c.key));
  const valid =
    picked.length &&
    keys.length === picked.length &&
    (accept
      ? offer && keys.length === offer.requested
      : target !== undefined && targets.includes(target) && (give || requested <= v.counts[target]));
  const confirm = () => {
    if (!valid) return;
    if (accept && offer) send({ type: "accept", keys, id: offer.id });
    else if (target !== undefined) {
      if (give) send({ type: "give", keys, target });
      else send({ type: "trade", keys, target, requested });
    }
    close();
  };
  return (
    <Sheet title="譲渡・交換" close={close}>
      <p>札は伏せて渡します。交換の提案では、相手に枚数だけが伝わります。</p>
      {!accept &&
        v.trades.map((t) => (
          <div className="hp-offer" key={t.id}>
            <strong>
              {name(t.from)} から {name(t.to)} に{t.offered}枚、引き換えに{t.requested}枚
            </strong>
            {t.keys && (
              <p>
                {v.hand
                  .filter((c) => t.keys?.includes(c.key))
                  .map((c) => hellapagosCards[c.kind].name)
                  .join("、")}
              </p>
            )}
            <div className="hp-buttons">
              {t.to === me && (
                <button
                  className="hp-primary"
                  onClick={() => {
                    setMode("accept");
                    setId(t.id);
                    setKeys([]);
                  }}
                >
                  返す札を選ぶ
                </button>
              )}
              <button className="hp-secondary" onClick={() => send({ type: "dismiss", id: t.id })}>
                {t.from === me ? "取り消す" : "断る"}
              </button>
            </div>
          </div>
        ))}
      <div className="hp-mode">
        <button
          aria-pressed={give}
          onClick={() => {
            setMode("give");
            choose(undefined);
          }}
        >
          譲渡
        </button>
        <button
          aria-pressed={mode === "trade"}
          onClick={() => {
            setMode("trade");
            choose(undefined);
          }}
        >
          交換を提案
        </button>
      </div>
      {accept ? (
        <p>
          {offer
            ? name(offer.from) + "から" + offer.offered + "枚受け取り、" + offer.requested + "枚返します。"
            : "この提案は失効しました。"}
        </p>
      ) : (
        <>
          <h3>相手を選ぶ</h3>
          <Crew
            selected={target === undefined ? [] : [target]}
            available={targets}
            toggle={(i) => {
              choose(i);
              setCount(1);
            }}
            reason={(i) =>
              i === me
                ? "自分は対象外"
                : !hellapagos.active(b, i)
                  ? "マヒ中は交換不可"
                  : !v.counts[i]
                    ? "手札なし"
                    : "提案中"
            }
          />
          {!give && target !== undefined && (
            <label>
              受け取りたい枚数　
              <select value={requested} onChange={(e) => setCount(Number(e.target.value))}>
                {Array.from({ length: v.counts[target] }, (_, n) => (
                  <option key={n} value={n + 1}>
                    {n + 1}枚
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      <h3>渡す札を選ぶ</h3>
      <div className="hp-pick">
        {v.hand.map((c) => (
          <button
            key={c.key}
            aria-pressed={keys.includes(c.key)}
            onClick={() =>
              setKeys(
                selection(
                  picked.map((p) => p.key),
                  c.key,
                  accept ? (offer?.requested ?? 0) : 54,
                ),
              )
            }
          >
            <Art kind={c.kind} />
            {hellapagosCards[c.kind].name}
          </button>
        ))}
      </div>
      {!v.hand.length && <p>手札がありません。</p>}
      <div className="hp-bottom">
        {picked.length > 0 && <p>{picked.map((c) => hellapagosCards[c.kind].name).join("、")}</p>}
        <button className="hp-primary" disabled={!valid} onClick={confirm}>
          {accept
            ? offer
              ? name(offer.from) + "と交換を確定"
              : "失効"
            : target === undefined
              ? "相手を選んでください"
              : name(target) + "に" + picked.length + "枚" + (give ? "渡す" : "で交換を提案")}
        </button>
      </div>
    </Sheet>
  );
}
