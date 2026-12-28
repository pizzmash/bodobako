import { quacks as q } from "@bodobako/shared";
import { Check } from "lucide-react";
import { useState } from "react";
import { Dialog } from "./Dialog";
import { Chip } from "./Ingredients";
import { Bag, Bottle } from "./Pieces";
import { Pot } from "./Pot";
import { Die } from "./Scores";
import { Shop } from "./Shop";
import type { Layout } from "./layout";
import type { Open, View } from "./rules";

export type ChoiceProps = {
  view: View;
  p: q.Seat;
  layout: Layout;
  send: (cmd: q.Command) => void;
  open: Open;
};

function BottleConfirmation({ p, send, close }: Pick<ChoiceProps, "p" | "send"> & { close: () => void }) {
  const last = p.pot.at(-1)!;
  return (
    <Dialog
      kind="confirm"
      title={last.chip + "を袋に戻す"}
      close={close}
      footer={
        <>
          <button className="qs-btn" onClick={close}>
            戻る
          </button>
          <button className="qs-btn qs-primary" onClick={() => send({ type: "choose", choice: "bottle" })}>
            薬ビンを使う
          </button>
        </>
      }
    >
      <div className="qs-example">
        <Bottle full size={48} />
        <Chip chip={last.chip} size={58} />
        <span>→</span>
        <Bag size={52} />
        <p>
          白合計 {p.white} → {p.white - q.value(last.chip)}　末尾 #{last.pos} → #{p.pot.at(-2)?.pos ?? p.origin}
        </p>
        <p>薬ビンは空になります。次に同じ白を引くこともあります。</p>
      </div>
    </Dialog>
  );
}

export type DrawChoice = "draw" | "bottle" | "stop";
export function DrawControls({ view, layout, p, send, ask }: ChoiceProps & { ask: (choice: DrawChoice) => void }) {
  const can = (key: string) => view.prompt!.options.some((o) => o.key === key);
  const sync = view.prompt!.kind === "signal";
  const compact = layout.actionWidth < 470;
  const small = layout.actionWidth < 292;
  const draw = () => (sync ? ask("draw") : send({ type: "choose", choice: "draw" }));
  return (
    <div className="qs-draw">
      <button className="qs-btn qs-bottle" disabled={!can("bottle")} aria-label="薬ビン" onClick={() => ask("bottle")}>
        {!compact && <Bottle full={p.bottle} size={30} />}
        {compact ? "ビン" : "薬ビン"}
      </button>
      <button
        className="qs-btn qs-primary"
        disabled={!can("draw")}
        aria-label={`1枚引く　残り${p.bagSize}枚`}
        onClick={(e) => {
          if (e.detail <= 1) draw();
        }}
      >
        {!compact && <Bag size={35} />}
        {!compact ? (
          <span>
            <small>残り{p.bagSize}枚</small>1枚引く
          </span>
        ) : small ? (
          <span>
            引く<small>残{p.bagSize}枚</small>
          </span>
        ) : (
          `引く（残${p.bagSize}）`
        )}
      </button>
      <button className="qs-btn qs-stop" disabled={!can("stop")} aria-label="ストップ" onClick={() => ask("stop")}>
        {layout.actionWidth < 272 ? "停止" : compact ? "止める" : "ストップ"}
      </button>
    </div>
  );
}

export function DrawConfirmation({
  view,
  p,
  send,
  confirm,
  close,
}: ChoiceProps & { confirm: DrawChoice; close: () => void }) {
  if (confirm === "bottle") return <BottleConfirmation p={p} send={send} close={close} />;
  const cell = q.result(p);
  const stop = confirm === "stop";
  const sync = view.prompt?.kind === "signal";
  return (
    <Dialog
      kind="confirm"
      title={stop ? "ここで止めますか" : "全員が選ぶと公開"}
      close={close}
      footer={
        <>
          <button className="qs-btn" onClick={close}>
            戻る
          </button>
          <button
            className={`qs-btn ${stop ? "qs-stop" : "qs-primary"}`}
            onClick={() => send({ type: "choose", choice: confirm })}
          >
            {stop ? "ここで止める" : "引くで確定"}
          </button>
        </>
      }
    >
      <div className="qs-prose">
        <p>
          <b>
            判定 #{cell.pos}　評価 {cell.coins}・勝利点 {cell.vp}
            {cell.ruby && "・ルビー印"}
          </b>
        </p>
        {stop ? (
          <p>
            今回の通常抽選を終えます。全員の停止後、カードや保留した赤の処理をしてから得点を決めます。保留の赤{" "}
            {p.red.length}枚。
          </p>
        ) : (
          <p>
            袋の残り{p.bagSize}枚から1枚引きます。白合計 {p.white} / {p.limit}。
          </p>
        )}
        {sync && <p>合図 {view.board.signal} の選択を伏せて確定します。確定後は変更できません。</p>}
      </div>
    </Dialog>
  );
}

function Reds({ p, send, minimize, open }: ChoiceProps & { minimize: () => void }) {
  const [indices, set] = useState<number[]>([]);
  const [double, setDouble] = useState(false);
  const order: q.RedOrder = { type: "reds", indices, double: double && !!indices.length };
  const plan = q.redPlan(p, order)!;
  const cell = q.track[(plan.at(-1)?.pos ?? q.end(p)) + 1];
  return (
    <Dialog
      title="保留した赤"
      kind="choice"
      minimize={minimize}
      help={() => open({ page: "book", color: "赤" })}
      footer={
        <button className="qs-btn qs-primary" onClick={() => send(order)}>
          {indices.length ? "この順で確定" : "すべて残す"}
        </button>
      }
    >
      <div className="qs-prose">
        <p>
          {(["赤1", "赤2", "赤4"] as const)
            .map((c) => c + " × " + p.red.filter((t) => t === c).length + "枚")
            .join("　")}
          <br />
          使う順に選びます。残りは{p.red.length - indices.length}枚。全員が確定すると公開します。
        </p>
        <div className="qs-candidates">
          {p.red.map((chip, i) => {
            const at = indices.indexOf(i);
            return (
              <button
                key={i}
                data-option
                className="qs-option"
                aria-pressed={at !== -1}
                disabled={at !== -1 || !q.redPlan(p, { ...order, indices: [...indices, i] })}
                onClick={() => set([...indices, i])}
              >
                <Chip chip={chip} size={56} />
                {chip}
                {at !== -1 && (
                  <small>
                    {at + 1}枚目 #{plan[at].pos}
                  </small>
                )}
              </button>
            );
          })}
        </div>
        <div className="qs-links">
          {p.double && (
            <button
              className="qs-btn"
              aria-pressed={double}
              disabled={(!indices.length && !double) || !q.redPlan(p, { ...order, double: !double })}
              onClick={() => setDouble(!double)}
            >
              最初の赤を2倍
            </button>
          )}
          <button
            className="qs-btn"
            disabled={!indices.length}
            onClick={() => {
              set(indices.slice(0, -1));
              if (indices.length === 1) setDouble(false);
            }}
          >
            1枚戻す
          </button>
          <button
            className="qs-btn"
            disabled={!indices.length}
            onClick={() => {
              set([]);
              setDouble(false);
            }}
          >
            全解除
          </button>
        </div>
        <div className="qs-red-plan">
          <b>末尾 #{q.end(p)}</b>
          {plan.map((t, i) => (
            <span key={t.pos}>
              {i + 1}枚目　{t.chip} {t.steps}歩 → #{t.pos}
            </span>
          ))}
          <strong>
            判定 #{cell.pos}　評価 {cell.coins}・勝利点 {cell.vp}
            {cell.ruby && "・ルビー印"}
          </strong>
        </div>
      </div>
    </Dialog>
  );
}

function confirmLabel(kind: q.Prompt["kind"], key: string) {
  if (kind === "place" || kind === "placeExtra") return "ここに置く";
  if (kind === "pickBlue" || kind === "pickExtra") return "選んだ1枚を使う";
  if (kind === "spend") return key === "refill" ? "2個で補充" : "2個で進める";
  if (kind === "fortune" || kind === "tails") return "選択を確定";
  if (kind === "extra") return "枚数を確定";
  return "この内容で確定";
}

export function Choices({ minimize, ...props }: ChoiceProps & { minimize: () => void }) {
  const { view, p, layout, send, open } = props;
  const [selected, select] = useState("");
  const [bottle, setBottle] = useState(false);
  const { board: b, prompt } = view;
  if (!prompt) return null;
  const { kind, title, options, note } = prompt;
  if (kind === "buy") return <Shop b={b} p={p} send={send} open={open} minimize={minimize} layout={layout} />;
  if (kind === "reds") return <Reds {...props} minimize={minimize} />;
  const choice = (key: string) => (key === "bottle" ? setBottle(true) : send({ type: "choose", choice: key }));
  const isDirect =
    ["roll", "compare", "blue", "white", "yellow", "limit", "retry", "black"].includes(kind) ||
    (kind === "green" && options.some((o) => o.key === "use"));
  const dismiss = (key: string) => ["pass", "end"].includes(key);
  const actions = options.filter((o) => isDirect || dismiss(o.key));
  const choices = options.filter((o) => !isDirect && !dismiss(o.key));
  const candidate = kind === "pickBlue" || kind === "pickExtra";
  const placement = kind === "place" || kind === "placeExtra";
  const selectedOption = choices.find((o) => o.key === selected);
  const preview = placement
    ? q.placements(b, p, p.held!, kind === "placeExtra").find((t) => t.pos === selectedOption?.pos)
    : undefined;
  const help = () => open({ page: "guide" });
  const cause = ["retry", "blue", "white", "yellow", "limit"].includes(kind) && p.pot.at(-1);
  return (
    <>
      <div inert={bottle}>
        <Dialog
          kind="choice"
          title={title}
          help={help}
          minimize={minimize}
          footer={
            <>
              {actions.map((o) => (
                <button
                  key={o.key}
                  data-option
                  data-choice={o.key}
                  className={`qs-btn ${dismiss(o.key) || o.key === "keep" ? "" : o.key === "restart" ? "qs-stop" : "qs-primary"}`}
                  onClick={() => choice(o.key)}
                >
                  {o.label}
                </button>
              ))}
              {!!choices.length && (
                <button className="qs-btn qs-primary" onClick={() => choice(selected)} disabled={!selectedOption}>
                  {b.card === 9 && kind === "fortune" ? "交換を確定" : confirmLabel(kind, selected)}
                </button>
              )}
            </>
          }
        >
          <div className="qs-prose">
            {cause && (
              <div className="qs-cause">
                <Chip chip={cause.chip} size={44} />
                <b>
                  {q.chipName(cause.chip)}　#{cause.pos}
                </b>
                <span>
                  白 {p.white} / {p.limit}
                </span>
              </div>
            )}
            <p>{note}</p>
            {kind === "rights" && (
              <div className="qs-here">
                白 {p.white} ＞ {p.limit}　バースト
                <br />
                判定 #{q.result(p).pos}　勝利点 {q.result(p).vp}・評価 {q.result(p).coins}
                {!!p.markRubies && <p>判定マスでルビーを{p.markRubies}個受け取りました。</p>}
              </div>
            )}
            {kind === "drop" && b.phase === "dice" && (
              <div className="qs-dice">
                {p.rolls.map((face, i) => (
                  <span key={i}>
                    <Die face={face} size={42} />
                    {i + 1}投目 {face}
                  </span>
                ))}
              </div>
            )}
            {kind === "roll" && (
              <div className="qs-dice">
                {p.rolls.map((face, i) => (
                  <span key={i}>
                    <Die face={face} />
                    {i + 1}投目 {face}
                  </span>
                ))}
                {p.rolls.length === 0 &&
                  q.dieFaces.map((face, i) => (
                    <span key={i}>
                      <Die face={face} size={48} />
                      {face}
                    </span>
                  ))}
              </div>
            )}
            {(b.card === 9 && kind === "fortune") || kind === "compare" ? (
              <div className="qs-example">
                {view.candidates.map((chip, i) => (
                  <span key={i}>
                    <Chip chip={chip} size={48} />
                    {q.chipName(chip)}
                  </span>
                ))}
                {kind === "compare" && <strong>合計 {view.candidates.reduce((sum, c) => sum + q.value(c), 0)}</strong>}
              </div>
            ) : null}
            {placement && (
              <div className="qs-place-preview">
                <Pot seat={p} tubes={b.settings.tubes} preview={preview} />
                <b>
                  手元　{q.chipName(p.held!)}
                  {preview && ` → #${preview.pos}`}
                </b>
              </div>
            )}
            {!!choices.length && (
              <div className={candidate ? "qs-candidates" : "qs-options"}>
                {choices.map((o) => (
                  <button
                    key={o.key}
                    data-option
                    data-choice={o.key}
                    aria-pressed={selected === o.key}
                    onClick={() => select(selected === o.key ? "" : o.key)}
                    className="qs-option"
                  >
                    {o.chip && <Chip chip={o.chip} size={candidate ? 64 : 44} />}
                    <span>
                      {o.label}
                      {o.detail && <small>{o.detail}</small>}
                    </span>
                    {selected === o.key && <Check size={16} strokeWidth={3} />}
                  </button>
                ))}
              </div>
            )}
            {candidate && selectedOption?.chip?.startsWith("白") && (
              <p className="qs-here">
                {selectedOption.label}を選ぶと白合計は{p.white + q.value(selectedOption.chip)}。
                {kind === "pickExtra"
                  ? "追加分はバーストしません。"
                  : p.white + q.value(selectedOption.chip) > p.limit
                    ? "上限を超えます。"
                    : "上限以内です。"}
              </p>
            )}
            {(kind === "blue" ||
              kind === "limit" ||
              kind === "yellow" ||
              kind === "green" ||
              kind === "purple" ||
              kind === "black") && (
              <button
                className="qs-link"
                onClick={() =>
                  open({
                    page: "book",
                    color: ({ blue: "青", limit: "黄", yellow: "黄", green: "緑", purple: "紫", black: "黒" } as const)[
                      kind
                    ],
                  })
                }
              >
                この薬剤の詳しい効果
              </button>
            )}
          </div>
        </Dialog>
      </div>
      {bottle && <BottleConfirmation p={p} send={send} close={() => setBottle(false)} />}
    </>
  );
}
