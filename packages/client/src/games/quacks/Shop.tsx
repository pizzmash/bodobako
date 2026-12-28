import { quacks as q } from "@bodobako/shared";
import { BookOpen, CheckCircle2, LockKeyhole, X } from "lucide-react";
import { useState } from "react";
import { Dialog } from "./Dialog";
import { Chip } from "./Ingredients";
import { Die } from "./Scores";
import type { Layout } from "./layout";
import type { Open } from "./rules";

export function Shop({
  b,
  p,
  layout,
  send,
  minimize,
  open,
}: {
  b: q.Board;
  p: q.Seat;
  layout: Layout;
  send: (cmd: q.Command) => void;
  minimize: () => void;
  open: Open;
}) {
  const [items, set] = useState<q.Chip[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [details, setDetails] = useState(false);
  const budget = q.result(p).coins;
  const total = q.cost(b, items);
  const n = items.length;
  const remove = (chip: q.Chip) => set(items.filter((c) => c !== chip));
  const order = (
    <div className="qs-order-items">
      {!n && <p>異なる色を2枚まで選べます</p>}
      {items.map((chip) => (
        <button key={chip} onClick={() => remove(chip)} className="qs-btn" aria-label={q.chipName(chip) + "を削除"}>
          <Chip chip={chip} size={36} />
          <span>
            {q.chipName(chip)}　{q.price(b.settings.books, chip)}
          </span>
          <span className="qs-delete">削除</span>
          <X size={18} />
        </button>
      ))}
    </div>
  );
  const amounts = (
    <div className="qs-amounts">
      <span>
        予算 <b>{budget}</b>
      </span>
      <span>
        合計 <b>{total}</b>
      </span>
      <span>
        残り <b>{budget - total}</b>
      </span>
    </div>
  );
  const side = layout.wide || (layout.horizontal && layout.w - 240 >= 364);
  const tiny = !side && layout.h < 345;
  const tip = (
    <div className="qs-market-tip">
      <span>
        <BookOpen size={16} />
        色名で効果を確認
      </span>
      {p.rolls.map((face, i) => (
        <span key={i}>
          <Die face={face} size={28} />
          {i + 1}投目 {face === "橙1" ? "オレンジ1" : face}
        </span>
      ))}
    </div>
  );
  const submit = (
    <button className="qs-btn qs-primary" onClick={() => setConfirm(true)}>
      {n ? n + "枚を購入" : "購入しない"}
    </button>
  );
  return (
    <>
      <div inert={confirm || details}>
        <Dialog
          kind="shop"
          title="材料の購入"
          headingExtra={side && tip}
          help={() => open({ page: "guide" })}
          footer={
            <div className="qs-shop-footer">
              {!side && !tiny && (
                <>
                  {amounts}
                  {order}
                </>
              )}
              <div className="qs-shop-actions">
                <button className="qs-btn" onClick={minimize}>
                  盤面を見る
                </button>
                {tiny ? (
                  <button className="qs-btn" onClick={() => setDetails(true)}>
                    選択中 {n}枚　合計{total}
                  </button>
                ) : (
                  <b>{q.seatLetter(p.index)}席　違う色で2枚まで</b>
                )}
                {submit}
              </div>
            </div>
          }
        >
          <div className={`qs-market ${side ? "qs-side" : "qs-stack"}`}>
            <div className="qs-items" aria-label="購入できる材料">
              {!side && tip}
              {q.market.map((c) => (
                <div className="qs-item-row" key={c}>
                  <button
                    className="qs-item-name"
                    aria-label={q.colorName(c) + "の効果と在庫"}
                    onClick={() => open({ page: "book", color: c })}
                  >
                    <b>{q.colorName(c)}</b>
                    <small>{q.materials[c]}</small>
                  </button>
                  {q.chips
                    .filter((t) => q.color(t) === c)
                    .map((chip) => {
                      const selected = items.includes(chip);
                      const block = selected ? "" : q.purchaseBlock(b, p, items, chip);
                      const price = q.price(b.settings.books, chip);
                      return (
                        <button
                          key={chip}
                          disabled={!!block}
                          aria-pressed={selected}
                          data-option
                          aria-label={`${q.chipName(chip)} 価格${price} 残${b.stock[chip]} ${selected ? "選択中" : block}`}
                          onClick={() => (selected ? remove(chip) : set([...items, chip]))}
                          className="qs-item"
                        >
                          <Chip chip={chip} />
                          <span>
                            <b>
                              価格 {price}　残 {b.stock[chip]}
                            </b>
                            <small>
                              {selected ? (
                                <>
                                  選択中
                                  <CheckCircle2 size={16} />
                                </>
                              ) : (
                                <>
                                  {b.round < q.unlock(c) && <LockKeyhole size={14} />}
                                  {block || " "}
                                </>
                              )}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                </div>
              ))}
            </div>
            {side && (
              <aside className="qs-order">
                <h3>注文欄</h3>
                {amounts}
                {order}
                <b>購入数　{n} / 2</b>
                <p>残りの{budget - total}コインは次の回へ持ち越せません。</p>
              </aside>
            )}
          </div>
        </Dialog>
      </div>
      {details && (
        <Dialog
          title="注文欄"
          close={() => setDetails(false)}
          footer={
            <button className="qs-btn" onClick={() => setDetails(false)}>
              一覧に戻る
            </button>
          }
        >
          {amounts}
          {order}
        </Dialog>
      )}
      {confirm && (
        <Dialog
          kind="confirm"
          title={n ? `この${n}枚を購入しますか` : "購入せずに進みますか"}
          close={() => setConfirm(false)}
          footer={
            <>
              <button className="qs-btn" onClick={() => setConfirm(false)}>
                戻る
              </button>
              <button className={`qs-btn ${n ? "qs-primary" : "qs-stop"}`} onClick={() => send({ type: "buy", items })}>
                {n ? "購入を確定" : "購入せずに進む"}
              </button>
            </>
          }
        >
          <div className="qs-prose">
            {n > 0 && (
              <p>{items.map((chip) => `${q.chipName(chip)}は${q.price(b.settings.books, chip)}コイン`).join("、")}。</p>
            )}
            <p>
              予算{budget}のうち{total}を使います。
              {budget > total ? `残り${budget - total}は次の回に持ち越せません。` : "残りは0です。"}
            </p>
            <strong>確定後は変更できません。</strong>
          </div>
        </Dialog>
      )}
    </>
  );
}
