import {
  hellapagos,
  hellapagosCards,
  hellapagosDefinition,
  hellapagosKinds,
  type HellapagosWeather,
} from "@bodobako/shared";
import {
  BookOpen,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudRainWind,
  Compass,
  NotebookTabs,
  Sun,
  Sunrise,
  UsersRound,
} from "lucide-react";
import { useContext, useRef, useState } from "react";
import { Island } from "./context";
import { Art, Crew, Instruction, Sheet } from "./island";

function Weather({ sky }: { sky?: HellapagosWeather }) {
  const Icon =
    sky === undefined
      ? Sunrise
      : sky === "storm"
        ? CloudLightning
        : [Sun, CloudDrizzle, CloudRain, CloudRainWind][sky];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon size={20} />
      {sky === undefined ? "夜明け" : hellapagos.weatherName(sky) + "　雨量 " + (sky === "storm" ? 2 : sky)}
    </span>
  );
}

function Journal() {
  const { v } = useContext(Island);
  const { board: b } = v;
  const sky = b.skies[b.day - 1];
  return (
    <>
      <h3>天候　残り{12 - b.skies.length}枚</h3>
      <p>嵐は7〜12日目のどこかで1度だけ。嵐の雨量は2です。</p>
      <div className="hp-calendar">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i}>
            <b>{i + 1}日目</b>
            {i < b.skies.length ? (
              <Weather sky={b.skies[i]} />
            ) : i === b.day - 1 && sky === undefined ? (
              "今日"
            ) : (
              "未公開"
            )}
          </div>
        ))}
      </div>
      <h3>島に残るもの</h3>
      <p>
        難破船の山札 {v.remaining}枚　捨て札 {v.discarded}枚<br />
        未使用のいかだ {12 - b.rafts}枚
      </p>
      <h3>漂流日誌</h3>
      <ol>
        {b.log.map((entry) => (
          <li key={entry.seq} className="py-1.5 border-b border-amber-900/15">
            <small>
              {entry.tag} ・ {b.seats.findIndex((p) => p.id === entry.playerId) + 1}番席
            </small>
            　{entry.message}
          </li>
        ))}
      </ol>
      {!b.log.length && <p>島に漂着した。まずは天候を確かめよう。</p>}
    </>
  );
}

function FieldGuide() {
  const [query, setQuery] = useState("");
  const term = query.trim().normalize("NFKC").toLowerCase();
  const matches = hellapagosKinds.filter((k) => {
    const { name, hint, effect } = hellapagosCards[k];
    return [name, hint, effect].some((s) => s.normalize("NFKC").toLowerCase().includes(term));
  });
  return (
    <details>
      <summary>難破船カード図鑑　全34種・54枚</summary>
      <div className="hp-filter">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="札名・効果を検索"
          placeholder="札名・効果を検索（例　マヒ）"
        />
        <small role="status">{matches.length}種</small>
      </div>
      {!matches.length && <p>当てはまる札はありません。短い言葉で探してみてください。</p>}
      {matches.map((k) => (
        <Instruction key={k} kind={k} showCount />
      ))}
    </details>
  );
}

function Guide() {
  const { v } = useContext(Island);
  const count = hellapagos.living(v.board).length || v.board.seats.length;
  return (
    <>
      <h3>嵐が来るまでに全員で脱出しよう</h3>
      <p>
        配給を済ませたあと、生存者1人につき水1・食料1・いかだ1枚が必要です。{count}人で出るには、配給前に水
        {count * 2}・食料{count * 2}・いかだ{count}枚が目安です。
      </p>
      <FieldGuide />
      <h3>朝から日暮れまで</h3>
      <p>
        リーダーが天候をめくり、リーダーから席番号順に1人1回行動。朝になるとリーダーは逆回りに交代します。水汲みは雨量と同じ量の水を得ます。
      </p>
      <p>
        釣りと伐採の袋には白玉（魚1匹が3個、2匹が2個）と黒玉（魚3匹が1個）。伐採で黒を引くと追加の木材を失いマヒします。木材6本でいかだ1枚。水と食料は各36までです。
      </p>
      <h3>手札は手番外でも使える</h3>
      <p>
        手札で効果や使える時機を確認できます。装備は表に出すと有効。譲渡や交換では札の名前が相手に伝わりません。マヒすると翌日の行動終了まで行動・投票・通常の札の使用ができません。自分の分の救済とリーダーの進行はできます。
      </p>
      <h3>水、食料の順に1人分ずつ配給</h3>
      <p>
        不足したら手札で補うか、秘密投票で1人を指名。同票はリーダーが決定します。救済できなければ脱落。最初から在庫0なら投票せず、各自が自分か仲間の札で確保します。
      </p>
      <h3>嵐は7〜12日目に来る</h3>
      <p>
        嵐の日も行動と配給があります。最後にいかだ、水、食料の順で補給か投票を行い、脱出した全員が勝利。誰も出られなければ全員敗北です。
      </p>
    </>
  );
}

// 公開された札だけを浜辺に表示。再接続時は過去の演出を再生しない。
function PlayedCard() {
  const { v, name } = useContext(Island);
  const b = v.board;
  const start = useRef(b.log[0]?.seq ?? 0);
  const event = b.log.find((e) => e.played && e.seq > start.current);
  if (!event?.played || b.outcome) return null;
  const player = name(b.seats.findIndex((p) => p.id === event.playerId));
  return (
    <div key={event.seq} className="hp-played" aria-live="polite">
      <Art kind={event.played} />
      <div>
        <small>{player}</small>
        <strong>{event.message}</strong>
        {hellapagosCards[event.played].hint}
      </div>
    </div>
  );
}

export function Panorama() {
  const { v, name } = useContext(Island);
  const b = v.board;
  const [panel, setPanel] = useState<"漂流日誌" | "漂流者" | "遊び方" | null>(null);
  const sky = b.skies[b.day - 1];
  const scene = b.outcome?.escaped.length
    ? "voyage"
    : sky === "storm"
      ? "storm"
      : b.voyage || b.phase === "camp" || b.need
        ? "sunset"
        : sky
          ? "rain"
          : "shore";
  const alive = hellapagos.living(b).length;
  return (
    <>
      <header className={"hp-hero hp-" + scene}>
        <div className="hp-picture" key={scene}>
          {scene !== "voyage" && <span className="hp-fire" aria-hidden="true" />}
        </div>
        {(scene === "rain" || scene === "storm") && <div className="hp-drops" aria-hidden="true" />}
        <div className="hp-light" />
        <div className="hp-top hp-wrap">
          <div className="hp-day" key={b.day}>
            <div className="hp-date">
              <Compass size={28} />
              <h1>
                {b.day}
                <small> 日目</small>
              </h1>
            </div>
            <div key={String(sky)} className="hp-weather">
              <Weather sky={sky} />
            </div>
            {sky === "storm" && !b.outcome && <strong className="hp-deadline">出航最終日</strong>}
          </div>
          <nav className="hp-nav">
            <button aria-label="漂流者" onClick={() => setPanel("漂流者")}>
              <UsersRound size={17} />
              {alive}人
            </button>
            <button aria-label="漂流日誌" onClick={() => setPanel("漂流日誌")}>
              <NotebookTabs size={17} />
              <span>日誌</span>
            </button>
            <button aria-label="遊び方" onClick={() => setPanel("遊び方")}>
              <BookOpen size={17} />
              <span>遊び方</span>
            </button>
          </nav>
        </div>
        <PlayedCard />
        {panel && (
          <Sheet
            title={panel === "遊び方" ? `${hellapagosDefinition.name}の遊び方` : panel}
            close={() => setPanel(null)}
          >
            {panel === "漂流日誌" ? (
              <Journal />
            ) : panel === "遊び方" ? (
              <Guide />
            ) : (
              <>
                <p>時計回りの席順です。リーダーは{name(b.leader)}。</p>
                <Crew />
                {v.equipment.flat().length > 0 && (
                  <>
                    <h3>装備の効果</h3>
                    {[...new Set(v.equipment.flat())].map((k) => (
                      <Instruction key={k} kind={k} />
                    ))}
                  </>
                )}
              </>
            )}
          </Sheet>
        )}
      </header>
      <div className="hp-wrap">
        <div className="hp-stores" aria-label="共有物資" aria-live="polite">
          {(["water", "food", "wood", "rafts"] as const).map((r, i) => {
            const resource = r === "food" || r === "water";
            const paid = r === "water" && !b.voyage && b.need === "food";
            const goal = r === "wood" ? 6 : paid ? alive : hellapagos.unserved(b, r).length;
            const short = goal - b[r] - (resource ? v.reserved[r] : 0);
            const label = r === "wood" ? "木材" : hellapagos.supplyNames[r];
            return (
              <div className="hp-stock" key={r}>
                <Art kind={i === 0 ? "bottle" : i === 1 ? "sandwich" : i === 2 ? "wood" : "rafts"} />
                <div>
                  <span>{label}</span>
                  <div>
                    <b key={b[r]}>{b[r]}</b>
                    {goal > 0 && !paid && <small> / {goal}</small>}
                  </div>
                  {r === "wood" ? (
                    <div className="hp-planks" aria-label="6本でいかだ1枚">
                      {Array.from({ length: 6 }, (_, n) => (
                        <i key={n} className={n < b.wood ? "hp-built" : ""} />
                      ))}
                    </div>
                  ) : !alive ? (
                    <em>残り</em>
                  ) : (
                    <em className={!paid && short > 0 ? "hp-short" : ""}>
                      {paid ? "配給済み" : r === "rafts" || b.voyage ? "航海" : "配給"}
                      {!paid && (short > 0 ? " あと" + short : " OK")}
                    </em>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
