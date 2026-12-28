import { quacks as q } from "@bodobako/shared";
import { Minus, Plus } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { Z } from "../../styles/tokens";
import { Library } from "./Books";
import { Dialog } from "./Dialog";
import { BookInfo, FortuneInfo, Guide, RubyInfo, ScoreInfo, WhiteInfo } from "./Guide";
import { Chip } from "./Ingredients";
import { center, Pot } from "./Pot";
import { bookTitle, status, type Name, type Open, type Topic, type View } from "./rules";

export function Breakdown({
  b,
  p,
  round,
  recorded = false,
}: {
  b: q.Board;
  p: q.Seat;
  round: number;
  recorded?: boolean;
}) {
  const cell = q.result(p);
  const e = p.rights !== "D";
  const d = p.rights !== "E";
  const undecided = p.stopped === "バースト" && !p.protected && !p.rights;
  const card = b.history.find((record) => record.round === round)?.card ?? b.card;
  const award = card === 17 ? 2 : 1;
  const mark = !cell.ruby
    ? "印なし"
    : p.markRubies == null
      ? "ルビー印あり"
      : p.markRubies === 0
        ? "印あり・在庫なし"
        : "ルビー＋" + p.markRubies + (p.markRubies < award ? "（在庫不足）" : "");
  return (
    <div className="qs-prose">
      <h3>{recorded ? "確定明細" : "判定と得点の見込み"}</h3>
      <div className="qs-line">
        <span>
          起点 #{p.origin}　末尾 #{q.end(p)}
        </span>
        <b>判定 #{cell.pos}</b>
      </div>
      <div className="qs-line">
        <span>
          白 {p.white} / {p.limit}　{p.extraSafe && "追加分は安全"}
        </span>
        <b>{p.stopped ?? "調合中"}</b>
      </div>
      <div className="qs-line">
        <span>保留の赤　{p.red.join("・") || "なし"}</span>
        <span>{p.protected ? "保護あり" : `保護 あと${p.shield}枚`}</span>
      </div>
      {p.retry && (
        <p>やり直し　{p.retry === "used" ? "使用済み" : p.retry === "available" ? "使用可能" : "使わず終了"}</p>
      )}
      {p.fortuneRoll && (
        <div className="qs-line">
          <span>F08　開始時のダイス</span>
          <b>{p.fortuneRoll}</b>
        </div>
      )}
      <div className="qs-line">
        <span>A　判定 {p.dicePos ? "#" + p.dicePos : "未確定"}</span>
        <b>{p.rolls.join("・") || (p.stopped === "バースト" ? "対象外" : "—")}</b>
      </div>
      <div className="qs-line">
        <span>B　黒・緑・紫</span>
        <b>
          {p.dicePos && cell.pos !== p.dicePos
            ? `#${p.dicePos} → #${cell.pos}`
            : p.markRubies == null
              ? "未確定"
              : "移動なし"}
        </b>
      </div>
      <div className="qs-line">
        <span>C　判定 #{cell.pos}</span>
        <b>
          {mark}
          {cell.ruby && card === 16 && "・2点"}
        </b>
      </div>
      {undecided && <strong>バーストのためDかEのどちらかを選びます。</strong>}
      <div className="qs-line">
        <span>D　小札 {cell.vp}点</span>
        <b>{!d ? "権利なし" : `＋${recorded ? p.d : cell.vp}点`}</b>
      </div>
      <div className="qs-line">
        <span>E　評価 {cell.coins}</span>
        <b>
          {!e
            ? "権利なし"
            : round === 9
              ? `＋${Math.floor(cell.coins / 5)}点・余り${cell.coins % 5}`
              : !p.shoppingDone
                ? `購入前・予算 ${cell.coins}`
                : `${p.order.map(q.chipName).join("・") || "購入なし"}　残${cell.coins - q.cost(b, p.order)}`}
        </b>
      </div>
      <div className="qs-line">
        <span>F　ルビー</span>
        <b>
          {round === 9
            ? recorded
              ? `＋${p.f}点・余り${p.rubies}`
              : `＋${Math.floor(p.rubies / 2)}点・余り${p.rubies % 2}`
            : `${recorded ? "繰越" : "所持"}${p.rubies}個`}
        </b>
      </div>
      <div className="qs-line">
        <b>今回 ＋{p.score - p.startScore}点</b>
        <b>
          累積 {p.startScore} → {p.score}点
        </b>
      </div>
      <details>
        <summary>特典・得点・支払いの明細</summary>
        <Events board={b} round={round} player={p.index} />
      </details>
    </div>
  );
}

function Events({ board, round, player }: { board: q.Board; round: number; player?: number }) {
  return (
    <ol className="qs-records">
      {board.events
        .filter(([r, , i]) => r === round && (player == null || player === i))
        .map(([, phase, seat, message], i) => (
          <li key={i}>
            <b>
              {q.seatLetter(seat)}・{q.phases[phase]}
            </b>{" "}
            {message}
          </li>
        ))}
    </ol>
  );
}

function RecordList({ view, name, open }: { view: View; name: Name; open: Open }) {
  const b = view.board;
  const [round, setRound] = useState(b.round);
  const record = b.history.find((r) => r.round === round);
  const list = record?.seats ?? view.seats;
  return (
    <div className="qs-prose">
      <div className="qs-links">
        {Array.from({ length: b.round }, (_, i) => (
          <button key={i} className="qs-btn" aria-pressed={round === i + 1} onClick={() => setRound(i + 1)}>
            第{i + 1}回
          </button>
        ))}
      </div>
      <h3>
        第{round}回の{record ? "結果" : "経過"}　{q.fortuneLabel(record?.card ?? b.card)}
      </h3>
      {list.map((p) => (
        <details key={p.id}>
          <summary>
            {q.seatLetter(p.index)}席　{name(p)}　{p.score}点（＋{p.score - p.startScore}）
          </summary>
          <button className="qs-btn" onClick={() => open({ page: "pot", seat: p.index, round: record?.round })}>
            {record ? "記録の鍋" : "現在の鍋"}を見る
          </button>
          <Breakdown p={p} b={b} round={round} recorded={!!record} />
        </details>
      ))}
      <h3>公開された履歴</h3>
      <Events board={b} round={round} />
    </div>
  );
}

const zoomLevels = [1, 1.5, 2, 3];
function Magnifier({ seat, tubes, hidden }: { seat: q.Seat; tubes: boolean; hidden: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState([0, 0]);
  const [numbers, setNumbers] = useState(false);
  const art = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  // 縦に送った後も、固定した操作列の下に鍋全体が見える位置へ戻す。
  function showPot() {
    const bar = controls.current;
    const frame = art.current?.parentElement;
    if (!bar || !frame || getComputedStyle(bar).position !== "sticky") return;
    frame.style.scrollMarginTop = `${bar.offsetHeight + 6}px`;
    frame.scrollIntoView({ block: "nearest" });
  }
  // 鍋に対する移動割合で保存し、縦横が切り替わっても同じ箇所を表示する。
  function changeZoom(z: number, x = (pos[0] * z) / zoom, y = (pos[1] * z) / zoom) {
    const level = Math.min(3, Math.max(1, z));
    const limit = (v: number) => Math.sign(v) * Math.min(Math.abs(v), (level - 1) / 2);
    setZoom(level);
    setPos([limit(x), limit(y)]);
  }
  function focusEnd() {
    const [x, y] = center(q.end(seat), tubes);
    const z = Math.max(2, zoom);
    changeZoom(z, ((750 - x) * z) / 1500, ((690 - y) * z) / 1380);
  }
  function pan(e: PointerEvent<HTMLDivElement>) {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    const next: [number, number] = [e.clientX, e.clientY];
    const other = [...map.values()].find((pt) => pt !== prev);
    if (other) {
      const dist = ([x, y]: number[]) => Math.hypot(x - other[0], y - other[1]);
      if (dist(prev)) changeZoom((zoom * dist(next)) / dist(prev));
    } else if (zoom > 1)
      changeZoom(
        zoom,
        pos[0] + (next[0] - prev[0]) / art.current!.clientWidth,
        pos[1] + (next[1] - prev[1]) / art.current!.clientHeight,
      );
    map.set(e.pointerId, next);
  }
  return (
    <>
      <div
        className="qs-zoom-controls"
        hidden={hidden}
        ref={controls}
        style={{ zIndex: Z.qsZoomControls }}
        onClick={() => requestAnimationFrame(showPot)}
      >
        <button
          className="qs-btn qs-icon"
          aria-label="縮小"
          disabled={zoom === 1}
          onClick={() => changeZoom([...zoomLevels].reverse().find((z) => z < zoom) ?? 1)}
        >
          <Minus size={18} />
        </button>
        <b>{Number(zoom.toFixed(1))}倍</b>
        <button
          className="qs-btn qs-icon"
          aria-label="拡大"
          disabled={zoom === 3}
          onClick={() => changeZoom(zoomLevels.find((z) => z > zoom) ?? 3)}
        >
          <Plus size={18} />
        </button>
        <button className="qs-btn" onClick={focusEnd}>
          末尾へ
        </button>
        <button className="qs-btn" onClick={() => changeZoom(1)}>
          全体
        </button>
        <button className="qs-btn" aria-pressed={numbers} onClick={() => setNumbers(!numbers)}>
          番号
        </button>
      </div>
      <div
        className="qs-zoom-frame"
        hidden={hidden}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
        }}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
        onPointerMove={pan}
      >
        <div ref={art} style={{ transform: `translate(${pos[0] * 100}%,${pos[1] * 100}%) scale(${zoom})` }}>
          <Pot seat={seat} tubes={tubes} numbers={numbers} />
        </div>
      </div>
    </>
  );
}

function Positions({ p }: { p: q.Seat }) {
  return (
    <table className="qs-positions">
      <caption>位置一覧　#0 から木べらまで</caption>
      <thead>
        <tr>
          <th>位置</th>
          <th>評価</th>
          <th>点</th>
          <th>印</th>
          <th>配置</th>
        </tr>
      </thead>
      <tbody>
        {q.track.map((t) => {
          const chip = p.pot.find((item) => item.pos === t.pos);
          return (
            <tr key={t.pos} data-current={t.pos === q.result(p).pos}>
              <th>#{t.pos}</th>
              <td>{t.coins}</td>
              <td>{t.vp}</td>
              <td>{t.ruby ? "宝石" : "—"}</td>
              <td>
                {p.drop === t.pos && "雫 "}
                {!!p.tails && p.origin === t.pos && "干しネズミ "}
                {chip && (
                  <>
                    {q.chipName(chip.chip)}・{q.materials[q.color(chip.chip)]} {chip.steps}歩 {chip.bonus}{" "}
                    {chip.returned && "返納済"}
                  </>
                )}
                {t.pos === q.result(p).pos && "判定マス"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function PotInfo({
  p,
  b,
  name,
  round,
  positions,
  open,
}: {
  p: q.Seat;
  b: q.Board;
  name: Name;
  round?: number;
  positions: boolean;
  open: Open;
}) {
  const [list, setList] = useState(positions);
  const cell = q.result(p);
  return (
    <div className={list ? "qs-prose" : "qs-prose qs-pot-info"}>
      <div className="qs-prose">
        <div className="qs-line">
          <b>
            {q.seatLetter(p.index)}席　{name(p)}
          </b>
          <button className="qs-btn" aria-pressed={list} onClick={() => setList(!list)}>
            {list ? "拡大図" : "位置一覧"}
          </button>
        </div>
        <p>
          起点 #{p.origin}　末尾 #{q.end(p)} → 判定 #{cell.pos}　評価{cell.coins}・{cell.vp}点
          {cell.ruby && "・ルビー印"}
        </p>
      </div>
      <Magnifier seat={p} tubes={b.settings.tubes} hidden={list} />
      {list && <Positions p={p} />}
      <div className="qs-prose">
        <p>
          {round ? "記録" : status(p, b)}　袋{p.bagSize}枚{p.checking > 0 && `・確認中${p.checking}枚`}　手元{" "}
          {p.held ? q.chipName(p.held) : "なし"}　薬ビン {p.bottle ? "満杯" : "空"}
        </p>
        <p>
          雫 #{p.drop}　しっぽ {p.tails}本　ルビー {p.rubies}個　{b.settings.tubes && `試験管 ${p.tube} / 12`}　
          {p.double && "次の配置 ×2"}
        </p>
        {!!(p.provisionalPoints || p.provisionalRubies) && (
          <p>
            仮の報酬　{p.provisionalPoints}点・ルビー{p.provisionalRubies}個
          </p>
        )}
        <h3>鍋にある材料</h3>
        <div className="qs-chip-list">
          {p.pot.map((t) => (
            <button className="qs-btn" key={t.pos} onClick={() => open({ page: "book", color: q.color(t.chip) })}>
              <Chip chip={t.chip} size={36} />
              <span>
                {q.chipName(t.chip)}　#{t.pos}
                <br />
                {t.steps}歩 {t.bonus}
              </span>
            </button>
          ))}
          {!p.pot.length && "まだありません"}
        </div>
        <Breakdown b={b} p={p} round={round ?? b.round} recorded={!!round || b.phase === "finished"} />
      </div>
    </div>
  );
}

export function Reference({
  view,
  me,
  topic,
  open,
  name,
  close,
  resume,
  back,
}: {
  view: View;
  me: q.Seat;
  topic: Topic;
  name: Name;
  open: Open;
  back?: () => void;
  close: () => void;
  resume: () => void;
}) {
  const { board: b } = view;
  const { page } = topic;
  const other = page === "pot" && topic.seat !== me.index;
  const title =
    page === "pot"
      ? `${topic.round ? "第" + topic.round + "回の記録・" : ""}${q.seatLetter(topic.seat)} の鍋${other ? "・閲覧中" : ""}`
      : page === "book"
        ? bookTitle(topic.color, b.settings.books)
        : {
            guide: "遊び方",
            score: "得点と進行順",
            books: "薬剤の本",
            white: "白とバースト",
            rubies: "ルビーと雫",
            detail: "得点の内訳",
            fortune: "幸運カード",
            history: "履歴・各回の結果",
          }[page];
  const props = { view, me, open, name };
  return (
    <Dialog
      title={title}
      kind={page === "score" || page === "pot" ? "large" : "reference"}
      close={close}
      back={back}
      footer={
        other || view.prompt ? (
          <button className="qs-btn qs-primary" onClick={resume}>
            {other ? "自席に戻る" : b.phase === "setup" ? "設定に戻る" : "自分の選択に戻る"}
          </button>
        ) : undefined
      }
    >
      {page === "guide" && <Guide {...props} />}
      {page === "books" && (
        <div className="qs-prose">
          <p>{q.bookLabel(b.settings)}　タップで条件・価格・在庫を表示</p>
          <Library view={view} open={open} />
        </div>
      )}
      {page === "book" && <BookInfo view={view} c={topic.color} />}
      {page === "fortune" && <FortuneInfo board={b} />}
      {page === "score" && <ScoreInfo {...props} />}
      {page === "white" && <WhiteInfo {...props} />}
      {page === "rubies" && <RubyInfo {...props} />}
      {page === "history" && <RecordList {...props} />}
      {page === "detail" && <Breakdown p={me} b={b} round={b.round} recorded={b.phase === "finished"} />}
      {page === "pot" && (
        <PotInfo
          p={b.history.find((r) => r.round === topic.round)?.seats[topic.seat] ?? view.seats[topic.seat]}
          b={b}
          name={name}
          round={topic.round}
          positions={false}
          open={open}
        />
      )}
    </Dialog>
  );
}
