import { hellapagos } from "@bodobako/shared";
import { useContext, useEffect, useRef, useState } from "react";
import { Island } from "./context";
import { Crew, SeatAvatar, Sheet } from "./island";

export function Ballot() {
  const { v, name, send } = useContext(Island);
  const { board: b, me } = v;
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<number>();
  const selectedRef = useRef<HTMLButtonElement>(null);
  const vote = b.ballot!;
  const tie = b.phase === "tie";
  const canVote = b.phase !== "rescue" && hellapagos.pending(b).includes(me);
  // 画面を回転して候補欄の高さが変わっても、選んだ人を見失わないようにする。
  useEffect(() => {
    const row = selectedRef.current;
    if (!row?.parentElement) return;
    const observer = new ResizeObserver(() => row.scrollIntoView({ block: "nearest" }));
    observer.observe(row.parentElement);
    return () => observer.disconnect();
  }, [open, canVote, target]);
  const choices = tie ? vote.tied : vote.candidates.filter((i) => i !== me);
  const title = tie ? "同票の裁定" : b.phase === "crystal" ? "水晶玉で投票" : "秘密投票";
  const weight = vote.double === me ? "2票" : "1票";
  const tally = b.seats.map(() => 0);
  for (const [key, seat] of Object.entries(vote.revealed)) tally[seat] += Number(key) === vote.double ? 2 : 1;
  return (
    <div className="hp-votes">
      <div className="hp-vote-heading">
        <h3>
          第{b.round}回　{b.phase === "rescue" ? "開票結果" : title}　{vote.submitted.length}/
          {vote.voters.length}人
        </h3>
        {canVote && (
          <button className="hp-primary" onClick={() => setOpen(true)}>
            {tie ? "同票から選ぶ" : "投票先を選ぶ"}
          </button>
        )}
      </div>
      <ul className="hp-voters" aria-label="投票状況">
        {vote.voters.map((i) => {
          // ほかの人の投票先は公開されるまで名前も画像も描画しない。
          const visibleTarget = vote.revealed[i] ?? (i === me ? v.myVote : null);
          const submitted = vote.submitted.includes(i);
          return (
            <li key={i}>
              <SeatAvatar seat={i} />
              <span>
                {name(i)}
                {i === vote.double && "（2票）"}
                {i === vote.crystal && "（水晶玉）"}
              </span>
              {visibleTarget !== null ? (
                <>
                  <span className="hp-arrow">→</span>
                  <SeatAvatar seat={visibleTarget} />
                  <span>{name(visibleTarget)}</span>
                </>
              ) : (
                <small className={submitted ? "hp-submitted" : undefined}>
                  {submitted ? "投票済み" : "未提出"}
                </small>
              )}
            </li>
          );
        })}
      </ul>
      {Object.keys(vote.revealed).length > 0 && (
        <div className="hp-tally">
          得票
          {vote.candidates.map((i) => (
            <span key={i}>
              <SeatAvatar seat={i} size={22} />
              <span>{name(i)}</span>
              <b>{tally[i]}票</b>
            </span>
          ))}
        </div>
      )}
      {open && canVote && (
        <Sheet
          title={title}
          subtitle={
            (b.voyage ? "航海用の" : "今日の") +
            hellapagos.supplyNames[b.need!] +
            "があと" +
            hellapagos.shortage(b, b.need!) +
            "人分"
          }
          close={() => setOpen(false)}
        >
          <p>{tie ? "最多票から1人を指名します。" : "救済がなければ脱落する人を1人選びます。"}</p>
          <Crew
            selected={target === undefined ? [] : [target]}
            selectedRef={selectedRef}
            toggle={setTarget}
            available={choices}
            reason={(i) =>
              b.immune === i
                ? "ほら貝で投票免除"
                : tie
                  ? "最多票ではありません"
                  : i === me
                    ? "自分には投票できません"
                    : "確保済み"
            }
          />
          <button
            className="hp-primary hp-bottom"
            disabled={target === undefined}
            onClick={() => target !== undefined && send({ type: tie ? "decide" : "vote", target })}
          >
            {target === undefined ? (
              "1人選んでください"
            ) : (
              <>
                <SeatAvatar seat={target} />
                <span>
                  {name(target)}
                  <span className="whitespace-nowrap">{tie ? "を指名する" : "に" + weight + "を投じる"}</span>
                </span>
              </>
            )}
          </button>
        </Sheet>
      )}
    </div>
  );
}
