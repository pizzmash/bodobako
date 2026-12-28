import { quacks as q } from "@bodobako/shared";
import { BookOpen, CircleHelp, TriangleAlert } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { CardStack, Library } from "./Books";
import { Chip } from "./Ingredients";
import { Ruby, SeatMark } from "./Pieces";
import { Pot } from "./Pot";
import { Die, ScoreBoard } from "./Scores";
import type { Feedback } from "./feedback";
import type { Layout } from "./layout";
import { fortunes, phaseLabel, stage, stages, status, type Name, type Open, type View } from "./rules";

interface Props {
  view: View;
  me: q.Seat;
  layout: Layout;
  open: Open;
  name: Name;
  controls: ReactNode;
  review: boolean;
  reconnecting?: string[];
  feedback: Feedback | null;
  connected: boolean;
}

function Top({ view, layout, open, review }: Props) {
  const { board: b, seats } = view;
  const step = stage(b.phase);
  const active = seats
    .filter((p) => p.active)
    .map((p) => q.seatLetter(p.index))
    .join("・");
  return (
    <header className="qs-band qs-top" tabIndex={-1} aria-label={`第${b.round}回　${phaseLabel(b)}`}>
      {layout.wide ? (
        <>
          <b>第{b.round} / 9 ラウンド</b>
          {step < 0 || review ? (
            <strong>{review ? "最終盤面" : phaseLabel(b)}</strong>
          ) : (
            <div className="qs-mini-stages">
              {stages.map((s, i) => (
                <span key={s} aria-current={step === i ? "step" : undefined}>
                  {step === i ? q.phases[b.phase] + " 処理中" : s[0]}
                </span>
              ))}
            </div>
          )}
          <span>開始席　{q.seatLetter(b.first)}</span>
          <span>
            {b.phase === "brew" ? "調合中" : "入力待ち"}　{active || "—"}
          </span>
          <button className="qs-btn" onClick={() => open({ page: "guide" })}>
            <BookOpen size={18} />
            遊び方
          </button>
        </>
      ) : (
        <>
          <b>
            第{b.round}回・{review ? "記録" : phaseLabel(b)}
            {!review && step >= 0 && active.length === 1 ? " " + active : ""}
          </b>
          <button className="qs-btn" onClick={() => open({ page: "score" })}>
            得点
          </button>
          <button className="qs-btn" onClick={() => open({ page: "fortune" })}>
            幸運
          </button>
          <button className="qs-btn" onClick={() => open({ page: "books" })}>
            本
          </button>
          <button className="qs-btn" aria-label="遊び方" onClick={() => open({ page: "guide" })}>
            <CircleHelp size={22} />
          </button>
        </>
      )}
    </header>
  );
}

function Opponents({ view, me, open, layout, name, reconnecting }: Props) {
  const { board: b, seats } = view;
  const narrow = !layout.wide && layout.mode !== "tiny" && layout.actionWidth / (seats.length - 1) < 110;
  return (
    <div className="qs-opponents">
      {q
        .ordered(seats, me.index)
        .slice(1)
        .map((p) => {
          const state = reconnecting?.includes(p.id) ? "再接続待ち" : status(p, b);
          return (
            <button
              className="qs-band qs-opponent"
              key={p.id}
              onClick={() => open({ page: "pot", seat: p.index })}
              aria-label={`${q.seatLetter(p.index)}席 ${name(p)} の鍋　${p.score}点 ${state} 白${p.white} 上限${p.limit} 末尾${q.end(p)}`}
            >
              <span>
                <SeatMark seat={p.index} />
                {q.seatLetter(p.index)}
                {layout.wide && <b>{name(p)}</b>}
                <strong>
                  {p.score}
                  {!narrow && "点"}
                </strong>
                {!layout.wide &&
                  (narrow
                    ? state
                        .replace("バースト", "超過")
                        .replace("調合中", "調合")
                        .replace("選択済み", "確定")
                        .replace("再接続待ち", "再接続")
                    : state)}
              </span>
              <small>
                {layout.wide && <b>{state}</b>}白{p.white}/{p.limit}　{layout.wide && "末尾"}#{q.end(p)}
              </small>
            </button>
          );
        })}
    </div>
  );
}

function Stats({ view, me: p, open }: Props) {
  const { board: b } = view;
  const cell = q.result(p);
  const remaining = p.limit - p.white;
  const printed = stage(b.phase) >= 2;
  const gems = b.card === 17 ? 2 : 1;
  const label =
    p.retry === "available" && remaining < 0
      ? "やり直せます"
      : p.extraSafe
        ? "追加分は安全"
        : remaining < 0
          ? "バースト"
          : !remaining
            ? "次の白でバースト"
            : "白　あと" + remaining;
  return (
    <div className="qs-band qs-stats">
      <button
        onClick={() => open({ page: "white" })}
        className={p.extraSafe ? "" : remaining <= 0 ? "qs-danger" : remaining < 3 ? "qs-caution" : ""}
      >
        <small>{label}</small>
        <b>
          {p.stopped === "バースト" && <TriangleAlert aria-hidden size={16} />}
          {p.white} / {p.limit}
        </b>
      </button>
      <button onClick={() => open({ page: "pot", seat: p.index })}>
        <small>{printed ? "確定" : p.stopped ? "暫定" : "今止めると"}</small>
        <b>評価 {cell.coins}</b>
      </button>
      <button onClick={() => open({ page: "detail" })}>
        <small>
          累積 {p.score}点{p.rights === "E" ? " Dなし" : ""}
        </small>
        <b>勝利 +{p.rights === "E" ? 0 : cell.vp}</b>
      </button>
      <button onClick={() => open({ page: "rubies" })} className={p.rubies >= 10 ? "qs-many-rubies" : ""}>
        <small>
          <Ruby size={14} />
          ルビー
        </small>
        <b>
          <Ruby />
          {p.rubies}個{!printed && cell.ruby && <em>{b.rubies < gems ? "印あり" : "+" + gems}</em>}
        </b>
      </button>
    </div>
  );
}

function hint(view: View, p: q.Seat) {
  if (p.committed) return "選択済み・全員の確定待ち";
  if (p.retry === "available" && p.white > p.limit) return "やり直せます";
  if (p.extraSafe) return "追加分は安全";
  if (p.stopped === "バースト")
    return p.protected ? "保護あり・DとEの両方が有効" : `白 ${p.white} ＞ ${p.limit}　バースト`;
  if (p.stopped === "満杯") return "鍋がいっぱいです";
  if (p.stopped === "袋切れ") return "袋が空です";
  if (
    p.stopped === "ストップ" &&
    (view.board.phase === "brew" || view.board.phase === "signal" || view.board.phase === "resolve")
  )
    return "ストップ・ほかの席の調合を待っています";
  if (p.white === p.limit && !p.stopped) return "次の白でバースト";
  if (view.prompt?.kind === "signal") return "全員が選ぶと公開";
  if (view.prompt?.kind === "draw")
    return view.prompt.options.some((o) => o.key === "bottle")
      ? `${p.pot.at(-1)!.chip}を戻す・引く・止める`
      : p.draws
        ? "もう1枚引くか、ここで止める"
        : "まずは1枚、材料を引こう";
  return view.prompt?.title ?? "ほかの席の操作を待っています";
}
function Hint({ view, me, open, layout }: Props) {
  const b = view.board;
  const info = fortunes[b.card];
  const short = info.summary.replaceAll("／", " ");
  const message = hint(view, me);
  return (
    <button className="qs-band qs-effect" onClick={() => open({ page: "fortune" })}>
      {layout.wide && <b>今回の条件</b>}
      <span>
        {q.fortuneLabel(b.card)}　{info.when} {layout.wide ? info.text : short}
      </span>
      <strong>{message}</strong>
    </button>
  );
}

export function Waiting({ view, p }: { view: View; p: q.Seat }) {
  const { board: b, seats, submitted } = view;
  const active = seats.filter((t) => t.active);
  const chosen = seats.filter((t) => t.committed).length;
  const who = active.map((t) => q.seatLetter(t.index)).join("・");
  if (["compare", "signal", "reds", "rights"].includes(b.phase)) {
    const own =
      submitted?.type === "choose"
        ? (
            {
              draw: "引く",
              stop: "ストップ",
              D: "勝利点",
              E: b.round === 9 ? "換算" : "購入",
              ready: "確認済み",
            } as Record<string, string>
          )[submitted.choice]
        : submitted?.type === "reds"
          ? submitted.indices.length
            ? `赤${submitted.indices.length}枚 → #${q.redPlan(p, submitted)?.at(-1)?.pos}`
            : "すべて残す"
          : "";
    return (
      <div role="status">
        {own && <b>{own}　</b>}選択済み {chosen} / {chosen + active.length}・公開待ち
      </div>
    );
  }
  if (b.phase === "brew" || b.phase === "resolve")
    return (
      <div role="status">
        {p.stopped && p.stopped !== "ストップ" ? hint(view, p) : p.stopped ? "停止" : "解決済み"}・残り{active.length}人
      </div>
    );
  if (b.phase === "dice") {
    const eligible = q.diceSeats(seats, b.first);
    return (
      <div role="status">
        {p.stopped === "バースト" ? "バースト・" : ""}最遠は #{eligible[0].dicePos}　
        {eligible.map((t) => q.seatLetter(t.index) + (t.rolls.length ? " " + t.rolls.join("・") : "")).join(" → ")}　
        {who}席の番
      </div>
    );
  }
  if (b.phase === "buy") {
    const queue = q.ordered(seats, b.first).filter((t) => !t.shoppingDone && t.rights !== "D");
    return (
      <div role="status">
        {who}席が購入中{queue[1] === p && "・次はあなた"}
        {p.shoppingDone && `　${p.order.length ? p.order.map(q.chipName).join("・") + "を購入" : "購入なし"}`}
      </div>
    );
  }
  return (
    <div role="status">
      {who}席が{phaseLabel(b)}の処理中
    </div>
  );
}

function CenterPot({ me: p, view, layout, open, feedback }: Props) {
  const canReturn = view.prompt?.options.some((o) => o.key === "bottle");
  return (
    <div className="qs-pot-area">
      <button
        className="qs-pot-button"
        onClick={() => open({ page: "pot", seat: p.index })}
        aria-label={`自分の鍋を拡大　${q.seatLetter(p.index)}席　末尾${q.end(p)}　袋の残り${p.bagSize}枚`}
      >
        <Pot
          seat={p}
          tubes={view.board.settings.tubes}
          canReturn={canReturn}
          compact={layout.pot < 490}
          feedback={feedback}
        />
      </button>
      {p.held ||
      p.shield ||
      p.double ||
      p.red.length ||
      p.retry === "used" ||
      p.provisionalPoints ||
      p.provisionalRubies ? (
        <div className="qs-flags">
          {p.held && (
            <span>
              <Chip chip={p.held} size={28} />
              {q.chipName(p.held)}
            </span>
          )}
          {!!p.shield && <span>あと{p.shield}枚保護</span>}
          {p.double && <span>次の配置 ×2</span>}
          {!!p.red.length && <span>赤 保留{p.red.length}</span>}
          {p.retry === "used" && <span>やり直し使用済み</span>}
          {!!(p.provisionalPoints || p.provisionalRubies) && (
            <span>
              仮 {p.provisionalPoints}点・宝石{p.provisionalRubies}
            </span>
          )}
        </div>
      ) : null}
      {feedback && (
        <div key={feedback.key} className="qs-feedback" aria-hidden>
          {feedback.chip && !p.held && (
            <span>
              <Chip chip={feedback.chip} size={32} />
              {q.chipName(feedback.chip)}　{feedback.message}
            </span>
          )}
          {!feedback.chip && feedback.message && <span>{feedback.message}</span>}
          {feedback.roll && (
            <span>
              <Die face={feedback.roll} size={40} />
              {feedback.roll === "橙1" ? "オレンジ1" : feedback.roll}
            </span>
          )}
          {!!feedback.points && (
            <span className="qs-increment">
              {feedback.points > 0 && "＋"}
              {feedback.points}点
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function Table(props: Props) {
  const { layout: l, view, open, controls } = props;
  const last = view.board.events.at(-1);
  const style = {
    "--qs-width": l.w + "px",
    "--qs-height": l.h + "px",
    "--qs-pot": l.pot + "px",
    "--qs-left": l.left + "px",
    "--qs-right": l.right + "px",
    "--qs-card": l.card + "px",
  } as CSSProperties;
  return (
    <div className="qs-table" style={style} data-hint={l.hint} data-draw={props.feedback?.drawn}>
      <Top {...props} />
      {l.wide ? (
        <aside className="qs-left">
          <button aria-label="得点表" onClick={() => open({ page: "score" })}>
            <ScoreBoard view={view} animate={props.connected && !props.review} />
          </button>
          <CardStack board={view.board} open={open} />
          <Opponents {...props} />
        </aside>
      ) : l.mode === "tiny" ? (
        <div className="qs-tiny-list">
          <Opponents {...props} />
          <Hint {...props} />
        </div>
      ) : (
        <Opponents {...props} />
      )}
      <Stats {...props} />
      <CenterPot {...props} />
      {!l.wide && l.hint && l.mode !== "tiny" && <Hint {...props} />}
      <div className="qs-band qs-controls">{controls}</div>
      {l.wide && (
        <aside className="qs-right">
          <h2>薬剤の本　／　{q.bookLabel(view.board.settings)}</h2>
          <Library view={view} open={open} />
          <Hint {...props} />
        </aside>
      )}
      <div className="sr-only" role="status" aria-live="polite">
        {last && q.seatLetter(last[2]) + "席　" + last[3]}　自分の白合計{props.me.white}　上限{props.me.limit}　
        {hint(view, props.me)}
      </div>
    </div>
  );
}
