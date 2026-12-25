import {
  hellapagos,
  hellapagosCards,
  hellapagosActions,
  hellapagosGear,
  hellapagosOptions,
  hellapagosSupplies,
  type HellapagosCard,
  type HellapagosKind,
  type HellapagosAction,
  type HellapagosMode,
  type HellapagosView,
} from "@bodobako/shared";
import { ArrowLeftRight, Layers3, LockKeyhole, PackageOpen } from "lucide-react";
import { useContext, useState } from "react";
import { Island, selection } from "./context";
import { Art, Crew, Instruction, Sheet } from "./island";
import { Trading } from "./Trading";

const labels: Record<HellapagosMode, string> = {
  play: "使う",
  equip: "装備する",
  share: "共有に加える",
  save: "個人分を確保",
  safeShare: "マッチ箱で安全に共有",
  safeSave: "マッチ箱で安全に救済",
  reserve: "航海用に予約",
  cancel: "予約を取り消す",
  shoot: "射撃する",
  offerVenom: "解毒剤を差し出す",
  treat: "解毒する",
  block: "射撃を防ぐ",
};

function unavailable(v: HellapagosView, kind: HellapagosKind) {
  const b = v.board;
  if (b.interrupt) return "今は解毒か射撃への応答だけができます。";
  if (!hellapagos.active(b, v.me)) return "マヒ中は自分の水・食料を確保するときだけ使えます。";
  switch (kind) {
    case "gun":
      return "射撃には弾丸が必要です。";
    case "bullet":
      return "銃と、自分以外の生存者が必要です。";
    case "shield":
      return "自分が撃たれた直後だけ使えます。";
    case "matches":
      return "一緒に使う「にごった水」か「腐った魚」を手札から選んでください。";
    case "dirty":
    case "rotten":
      return "個人分を確保するときに使えます。共有にはマッチ箱が必要です。";
    case "venom":
      return "伐採で毒ヘビが出た直後だけ使えます。";
    case "basket":
      return "今日の配給が不足したときに使えます。";
    case "clock":
      return "嵐の日の翌朝はありません。";
    case "bbq":
      return "今日の脱落者がいる日の出航確認前に使えます。";
    case "plank":
      return "いかだはすでに12枚あります。";
    case "coffee":
      return "自分の手番で使えます。";
    case "doll":
      return "脱落者がいる朝、天候をめくる前に使えます。";
    case "pendulum":
      return "他の人の手番で、行動を選ぶ前に使えます。";
    case "pills":
      return "手札がある他の生存者がいません。";
    case "scope":
      return "他の生存者がいません。";
    case "barometer":
    case "light":
      return "これ以上確認できる札がありません。";
    case "mill":
      return b.food < 2 ? "共有の食料が2必要です。" : "水はすでに上限です。";
    default:
      return hellapagosSupplies[kind] ? "共有在庫はすでに上限です。" : "譲渡や交換に使えます。";
  }
}

function CardDetails({
  card,
  close,
  trade,
  selectCard,
}: {
  card: HellapagosCard;
  close: () => void;
  trade: () => void;
  selectCard: (key: number) => void;
}) {
  const { v, send, name } = useContext(Island);
  const b = v.board;
  const { kind, key } = card;
  const options = hellapagosOptions(v, card);
  const [mode, setMode] = useState<HellapagosMode | undefined>(
    options.length === 1 ? options[0].mode : undefined,
  );
  const [action, setAction] = useState<HellapagosAction>();
  const [targets, setTargets] = useState<number[]>([]);
  const current = options.length === 1 ? options[0] : options.find((o) => o.mode === mode);
  const pendulum = kind === "pendulum";
  const ready =
    current &&
    (!pendulum || !!action) &&
    current.min <= targets.length &&
    targets.length <= current.count &&
    targets.every((i) => current.targets.includes(i)) &&
    (hellapagos.active(b, v.me) || current.mode !== "save" || targets.includes(v.me));
  const unsafe =
    hellapagosSupplies[kind]?.unsafe && (current?.mode === "save" || current?.mode === "reserve");
  const partners = kind === "matches" && v.hand.filter((c) => c.kind === "dirty" || c.kind === "rotten");
  const supplies = hellapagosSupplies[kind];
  const recipients = targets.map(name).join("、");
  return (
    <Sheet title={hellapagosCards[kind].name} close={close}>
      <Instruction kind={kind} summary />
      {hellapagosGear.includes(kind) && <p>装備は表向きで残り、交換や譲渡はできなくなります。</p>}
      {options.length === 0 && <p className="hp-reason">{unavailable(v, kind)}</p>}
      {partners &&
        partners.map((c) => (
          <button className="hp-secondary" key={c.key} onClick={() => selectCard(c.key)}>
            {hellapagosCards[c.kind].name}を選ぶ
          </button>
        ))}
      {options.length > 1 && (
        <div className="hp-mode">
          {options.map((o) => (
            <button
              key={o.mode}
              aria-pressed={mode === o.mode}
              onClick={() => {
                setMode(o.mode);
                setTargets([]);
              }}
            >
              {labels[o.mode]}
            </button>
          ))}
        </div>
      )}
      {current && current.count > 0 && (
        <>
          <h3>
            対象を{current.count}人{current.min < current.count && "まで"}選択　{targets.length}/
            {current.count}
          </h3>
          {current.min < current.count && <p>全員分を確保できる場合だけ、余りが共有在庫に残ります。</p>}
          {!hellapagos.active(b, v.me) && <p>自分を含めて選んでください。</p>}
          <Crew
            selected={targets}
            available={current.targets}
            toggle={(i) => setTargets(selection(targets, i, current.count))}
            reason={(i) =>
              kind === "doll"
                ? "生存中"
                : supplies
                  ? "確保済み、または今回の指名対象外"
                  : i === v.me
                    ? "自分は対象外"
                    : "手札なし"
            }
          />
        </>
      )}
      {pendulum && current && (
        <>
          <h3>{name(b.turns[0])}の次の行動を選ぶ</h3>
          <div className="hp-mode">
            {hellapagosActions.map((a) => (
              <button
                key={a}
                aria-pressed={a === action}
                disabled={a === "search" && !v.remaining}
                onClick={() => setAction(a)}
              >
                {hellapagos.actionNames[a]}
              </button>
            ))}
          </div>
        </>
      )}
      {unsafe && (
        <p className="hp-reason">
          マッチ箱を使わないため、{current?.mode === "reserve" ? "出航時に自分" : "受け取る人"}がマヒします。
        </p>
      )}
      {current && (
        <div className="hp-bottom">
          {recipients && (
            <p>
              対象　<strong>{recipients}</strong>
              {current.mode === "shoot" && " ／ 弾丸1枚"}
            </p>
          )}
          <button
            disabled={!ready}
            className={current.mode === "shoot" ? "hp-danger" : "hp-primary"}
            onClick={() => {
              send({ type: "use", key, mode: current.mode, targets, action });
              close();
            }}
          >
            {pendulum && action ? hellapagos.actionNames[action] + "を指定" : labels[current.mode]}
          </button>
        </div>
      )}
      {!b.interrupt && hellapagos.active(b, v.me) && hellapagos.living(b).length > 1 && (
        <button className="hp-secondary" onClick={trade}>
          <ArrowLeftRight size={16} />
          この札を渡す・交換する
        </button>
      )}
    </Sheet>
  );
}

export function Hand() {
  const { v } = useContext(Island);
  const { board: b, hand, me } = v;
  const [key, select] = useState<number>();
  const [trade, open] = useState<number[]>();
  const [gear, inspect] = useState<HellapagosKind>();
  const card = hand.find((c) => c.key === key);
  const canTrade = !b.interrupt && hellapagos.active(b, me) && hellapagos.living(b).length > 1;
  const offers = v.trades.filter((t) => t.to === me).length;
  const recovery = b.seats[me].recoverDay;
  if (b.seats[me].death)
    return (
      <div className="hp-watch">
        脱落して観戦中です。
        {!hellapagos.storm(b) && "天候をめくる前に仲間がまじない人形を使うと、復活できます。"}
        退出すると対戦が終了します。
      </div>
    );
  return (
    <section className="hp-hand">
      {recovery && (
        <p role="status" className="mb-3">
          <strong className="hp-warn">マヒ中　</strong>
          {hellapagos.storm(b) && recovery > b.day ? "今日は" : recovery + "日目の全員の行動が終わるまで、"}
          行動・投票・通常のカード使用はできません。自分の水と食料の確保、リーダーの進行、乗船はできます。
        </p>
      )}
      <div className="hp-line">
        <h2>
          <Layers3 size={20} />
          手札 <small>{hand.length}枚</small>
          {hellapagos.active(b, me) && !b.interrupt && <small className="hp-tip">手番外も使えます</small>}
        </h2>
        {canTrade && (
          <button className="hp-trade" onClick={() => open([])}>
            <ArrowLeftRight size={16} />
            譲渡・交換{offers > 0 && <b>{offers}</b>}
          </button>
        )}
      </div>
      {canTrade && offers > 0 && (
        <button className="hp-warn" onClick={() => open([])}>
          交換の提案が{offers}件届いています
        </button>
      )}
      <div className="hp-cards">
        {hand.map(({ kind, key }, index) => {
          const detail = hellapagosCards[kind];
          const available = hellapagosOptions(v, hand[index]).length > 0;
          const reserved = v.reservations.includes(key);
          return (
            <button
              className="hp-card"
              key={key}
              onClick={() => select(key)}
              style={{ animationDelay: Math.min(index, 6) * 45 + "ms" }}
            >
              <span className="hp-kind">
                {reserved
                  ? "予約中"
                  : hellapagosGear.includes(kind)
                    ? "装備"
                    : hellapagosSupplies[kind]
                      ? "補給"
                      : detail.hint === "効果なし"
                        ? "漂着物"
                        : "道具"}
              </span>
              <Art kind={kind} />
              <strong>{detail.name}</strong>
              <small>{detail.hint}</small>
              <span className={available ? "hp-ready" : "hp-locked"}>
                {available ? (
                  "使用可"
                ) : (
                  <>
                    <LockKeyhole size={11} />
                    詳細
                  </>
                )}
              </span>
            </button>
          );
        })}
        {!hand.length && (
          <p>
            <PackageOpen size={18} className="inline" /> 手札がありません。
            {v.remaining ? "船あさりで1枚引けます。" : "難破船の山札も空です。"}
          </p>
        )}
      </div>
      {v.equipment[me].length > 0 && (
        <div className="hp-gear">
          装備中　
          {v.equipment[me].map((k, i) => (
            <button key={i} onClick={() => inspect(k)}>
              {hellapagosCards[k].name}（{hellapagosCards[k].hint}）
            </button>
          ))}
        </div>
      )}
      {gear && v.equipment[me].includes(gear) && (
        <Sheet title="装備の効果" close={() => inspect(undefined)}>
          <Instruction kind={gear} />
        </Sheet>
      )}
      {card && (
        <CardDetails
          key={b.step + "-" + key}
          card={card}
          close={() => select(undefined)}
          selectCard={select}
          trade={() => {
            open([card.key]);
            select(undefined);
          }}
        />
      )}
      {trade && canTrade && <Trading initial={trade} close={() => open(undefined)} />}
    </section>
  );
}
