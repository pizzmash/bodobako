import { hellapagos, type HellapagosBoard, type HellapagosCommand } from "@bodobako/shared";
import { ChevronRight, LifeBuoy, Wind, Compass } from "lucide-react";
import { useContext, useState } from "react";
import { Haul } from "./Haul";
import { Actions } from "./Actions";
import { Ballot } from "./Ballot";
import { Island } from "./context";
import { Crew, SeatAvatar, Sheet } from "./island";

function morning(b: HellapagosBoard, alive: number) {
  if (b.day === 1) return "嵐は7〜12日目に到来。水と食料を集め、いかだで脱出しよう。";
  if (b.day === 12) return "沖に黒い雲が広がっている。残る天候は嵐の1枚。今日が最後のチャンスだ。";
  if (b.day >= 7) return "風向きが変わった。今日からいつ嵐が来てもおかしくない。";
  if (b.water < alive) return "水がめの底が見えてきた。雨が降ったら、水汲みを忘れずに。";
  if (b.food < alive) return "食料が心もとない。今日の配給に備えて、魚を釣ろう。";
  if (b.rafts >= alive) return "浜には全員分のいかだが並んだ。配給の後も水と食料を残そう。";
  return "朝日が浜を照らし始めた。木材をあと" + (6 - b.wood) + "本集めれば、いかだが1枚完成する。";
}

function Confirm({ label, details, cmd }: { label: string; details: string; cmd: HellapagosCommand }) {
  const { send } = useContext(Island);
  const [show, set] = useState(false);
  return (
    <>
      <button className="hp-danger" onClick={() => set(true)}>
        {label}
      </button>
      {show && (
        <Sheet title={label} close={() => set(false)}>
          <p>{details}</p>
          <button className="hp-danger hp-bottom" onClick={() => send(cmd)}>
            {label}
          </button>
        </Sheet>
      )}
    </>
  );
}

function Interrupt() {
  const { v, name, send } = useContext(Island);
  const { board: b, me, hand } = v;
  const event = b.interrupt!;
  const mine = event.target === me;
  const snake = event.type === "snake";
  const defense = snake ? "venom" : "shield";
  const card = hand.find((c) => c.kind === defense);
  const canDefend = hellapagos.active(b, me) && (snake ? event.offeredBy === null : mine);
  return (
    <div className="hp-emergency">
      {snake && <Haul />}
      <h2>{snake ? "毒ヘビにかまれた！" : name(event.by) + " が射撃！"}</h2>
      <p>
        {mine ? "あなた" : name(event.target)}が
        {snake
          ? "解毒するか選びます。黒玉が出たので追加分はなし。解毒すれば今回の木材は0本、しなければ" +
            event.safe +
            "本を得てマヒします。"
          : "標的です。トタン板がなければ脱落し、手札と装備中の銃が射手に渡ります。"}
      </p>
      {!snake && !hellapagos.active(b, event.target) && <p>マヒ中はトタン板が使えません。</p>}
      {snake && event.offeredBy === null && <p>仲間の解毒剤（Anti-venom）を待つこともできます。</p>}
      {snake && event.offeredBy !== null && <p>{name(event.offeredBy)} が解毒剤を差し出しました。</p>}
      <div className="hp-buttons">
        {canDefend && card && (
          <button
            className="hp-primary"
            onClick={() =>
              send({
                type: "use",
                key: card.key,
                mode: !snake ? "block" : mine ? "treat" : "offerVenom",
                targets: [],
              })
            }
          >
            {snake ? (mine ? "解毒する" : "解毒剤を差し出す") : "トタン板で防ぐ"}
          </button>
        )}
        {snake && mine && event.offeredBy !== null && (
          <button className="hp-primary" onClick={() => send({ type: "acceptVenom" })}>
            解毒を受ける
          </button>
        )}
        {mine && (
          <Confirm
            label={snake ? "マヒを受け入れる" : "被弾して脱落する"}
            cmd={{ type: "takeHit" }}
            details={
              snake
                ? "この手番は終了します。翌日の全員の行動が終わるまで、行動・投票・通常のカード使用ができません。"
                : "手札をすべて失います。復活の機会が来るまで観戦できます。"
            }
          />
        )}
      </div>
    </div>
  );
}

export function Phase() {
  const { v, name, send } = useContext(Island);
  const { board: b, me } = v;
  const [show, set] = useState(false);
  const waiting = hellapagos.pending(b);
  const mine = waiting.includes(me);
  const alive = hellapagos.living(b).length;
  const advance = (label: string) =>
    mine && (
      <button className="hp-primary" onClick={() => send({ type: "advance" })}>
        {label}
        <ChevronRight size={18} />
      </button>
    );
  const last = !hellapagos.candidates(b).length || (b.voyage && alive === 1);
  const enough =
    b.rafts >= alive &&
    hellapagos.shortage(b, "water") <= v.reserved.water &&
    hellapagos.shortage(b, "food") <= v.reserved.food;
  const individual = b.phase === "individual" || b.phase === "confirm";
  const loss = b.voyage ? "乗船できなくなります。" : "配給を受けられず脱落します。";
  const rest = b.phase === "rest";
  const active = b.phase === "act";
  const actor = b.turns[0];
  return (
    <section className="hp-phase" aria-label="現在の進行">
      <div className={active && !b.interrupt ? "hp-activity" : "hp-turn"}>
        {active && !b.interrupt ? (
          <h2 className={mine ? "hp-yours" : ""}>
            <Compass size={21} className="shrink-0" />
            {mine ? "あなたの行動" : name(actor) + "の行動"}
            <small>
              {b.extra && "追加行動あり ・ "}残り{b.turns.length}人
            </small>
          </h2>
        ) : (
          <span className={mine ? "hp-yours" : ""}>
            <i />
            {mine
              ? "あなたの番"
              : waiting.length > 1
                ? "入力待ち " + waiting.length + "人"
                : name(waiting[0]) + " の番"}
          </span>
        )}
        <button onClick={() => set(true)}>
          漂流者を確認
          <ChevronRight size={14} />
        </button>
      </div>
      {show && (
        <Sheet title="漂流者" close={() => set(false)}>
          {!!b.turns.length && <p>残りの行動順　{b.turns.map(name).join(" → ")}</p>}
          <Crew />
        </Sheet>
      )}
      {b.interrupt ? (
        <Interrupt />
      ) : (
        <>
          {active && b.actionResult && <Haul />}
          {active && <Actions />}
          {rest && (
            <div className="hp-row">
              <Haul />
              {advance("手番を終える")}
            </div>
          )}
          {b.phase === "dawn" && (
            <div className="hp-row">
              <div>
                <h2>{b.day === 1 ? "無人島に漂着！" : b.day + "日目の朝"}</h2>
                <p>{morning(b, alive)}</p>
                {alive < b.seats.length && (
                  <p>まじない人形で仲間を復活できるのは、天候をめくる前だけです。</p>
                )}
                {!mine && <p>リーダーの{name(b.leader)}が天候をめくります。</p>}
              </div>
              {advance("天候をめくる")}
            </div>
          )}
          {b.phase === "camp" && (
            <div className="hp-row">
              <div>
                <h2>今日の配給を始めよう</h2>
                <p>水と食料を{alive}人分ずつ消費します。今のうちに手札から補給できます。</p>
                {(!b.water || !b.food) && <p className="hp-warn">在庫0で始めると、各自の確保が必要です。</p>}
              </div>
              {advance("配給を始める")}
            </div>
          )}
          {b.phase === "dusk" && (
            <div className="hp-row">
              <div>
                <h2>{enough ? "全員分の準備が整った！" : "出航の準備"}</h2>
                <p>
                  生存者{alive}人分のいかだ・水・食料が必要です。
                  {hellapagos.storm(b)
                    ? "不足があれば最後の補給と投票へ。"
                    : "予約した札は出航時だけ消費します。"}
                </p>
                {v.reserved.water + v.reserved.food > 0 && (
                  <p>
                    航海用に予約中　水 {v.reserved.water} ／ 食料 {v.reserved.food}
                  </p>
                )}
              </div>
              {advance(enough ? "出航する" : hellapagos.storm(b) ? "最終判定へ" : "翌朝へ進む")}
            </div>
          )}
          {b.need && (
            <>
              <h2 className="hp-warn">
                <Wind size={22} className="inline mr-1" />
                {b.voyage ? "航海用の" : "今日の"}
                {hellapagos.supplyNames[b.need]}があと{hellapagos.shortage(b, b.need)}人分
              </h2>
              {b.phase === "discuss" && (
                <>
                  <p>
                    {b.need === "rafts" ? "木の板で1席増やせます。" : "手札で補給できます。"}
                    {last ? "これが最後の補給の機会です。" : "不足が残る場合は1人ずつ指名します。"}
                  </p>
                  {mine &&
                    (last ? (
                      <Confirm
                        label="補給を終える"
                        cmd={{ type: "advance" }}
                        details={b.voyage ? "出航に失敗し全員敗北になります。" : "未確保の人は脱落します。"}
                      />
                    ) : (
                      advance(hellapagos.candidates(b).length === 1 ? "指名へ進む" : "投票を始める")
                    ))}
                </>
              )}
              {individual && (
                <>
                  <p>配給開始時の在庫が0なので投票はありません。手札から自分や仲間の分を確保してください。</p>
                  <p>未確保　{hellapagos.unserved(b, b.need).map(name).join("・")}</p>
                  {b.phase === "individual"
                    ? advance("最終確認へ")
                    : mine && (
                        <Confirm
                          label="自分の分を断念する"
                          details={"最後まで確保できなければ" + loss}
                          cmd={{ type: "concede" }}
                        />
                      )}
                </>
              )}
              {b.phase === "rescue" && (
                <>
                  <p className="hp-warn hp-nominee">
                    <SeatAvatar seat={b.nominee!} size={30} />
                    <span>
                      {name(b.nominee!)} {b.asked ? "が救済を求めています！" : "が指名されました。"}
                    </span>
                  </p>
                  <p>手札から助けられます。救済がない場合、指名された人は{loss}</p>
                  {mine && (
                    <div className="hp-buttons">
                      {!b.asked && (
                        <button className="hp-primary" onClick={() => send({ type: "help" })}>
                          <LifeBuoy size={18} />
                          助けを求める
                        </button>
                      )}
                      <Confirm
                        label="脱落を受け入れる"
                        details={loss + " 手札は隣の生存者に配られます。"}
                        cmd={{ type: "concede" }}
                      />
                    </div>
                  )}
                </>
              )}
              {b.ballot && <Ballot />}
            </>
          )}
        </>
      )}
    </section>
  );
}
