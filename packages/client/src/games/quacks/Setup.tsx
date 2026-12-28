import { quacks as q } from "@bodobako/shared";
import { BookOpen, Check } from "lucide-react";
import { useState } from "react";
import { Coin } from "./Pieces";
import type { Name, Open, View } from "./rules";

const editions: q.Edition[] = [1, 2, 3, 4];

function Choice({ text, active, pick }: { text: string; active: boolean; pick: () => void }) {
  return (
    <button className="qs-btn" aria-pressed={active} onClick={pick}>
      {active && <Check size={17} strokeWidth={3} />}
      {text}
    </button>
  );
}

export default function Setup({
  view,
  name,
  me,
  send,
  open,
  busy,
  settings,
  set,
}: {
  view: View;
  name: Name;
  me: q.Seat;
  send: (cmd: q.Command) => void;
  open: Open;
  busy: boolean;
  settings: q.Settings;
  set: (next: q.Settings) => void;
}) {
  const host = me.id === view.board.hostId;
  const [mixed, mix] = useState(false);
  const setEdition = (n: q.Edition) => {
    mix(false);
    set({ ...settings, books: { 緑: n, 青: n, 赤: n, 黄: n, 紫: n } });
  };
  return (
    <div className="qs-setup">
      <div className="qs-setup-title">
        <h1>クアックサルバー</h1>
        <button className="qs-btn" onClick={() => open({ page: "guide" })}>
          <BookOpen size={20} />
          遊び方
        </button>
      </div>
      <div className="qs-cover">
        <div className="qs-spread">
          <div className="qs-page">
            <h2>席順</h2>
            <div className="qs-seat-list">
              {view.seats.map((p) => {
                const first = p.index === settings.first;
                return (
                  <button
                    className="qs-setup-seat"
                    key={p.id}
                    disabled={!host || busy}
                    onClick={() => set({ ...settings, first: p.index })}
                    aria-pressed={first}
                  >
                    <Coin seat={p.index} size={48} />
                    <span>
                      <span className="sr-only">{q.seatLetter(p.index)}席 </span>
                      {name(p)}
                      {me.index === p.index && <small>（あなた）</small>}
                    </span>
                    {first && host && (
                      <b>
                        <Check size={17} strokeWidth={3} />
                        開始席
                      </b>
                    )}
                  </button>
                );
              })}
            </div>
            <p>
              {host ? "最初に行動する席を選びます。" : `あなたは${q.seatLetter(me.index)}席です。`}
              <br />
              次の回は左隣の席から始めます。
            </p>
            {host && (
              <div className="qs-here">
                <h3>初めての方へ</h3>
                <p>まずはセット1・基本面・通常がおすすめです。「遊び方」は対戦中も開けます。</p>
              </div>
            )}
          </div>
          <div className="qs-page">
            {host ? (
              <fieldset disabled={busy}>
                <h2>薬剤の本</h2>
                <div className="qs-settings-row">
                  {editions.map((n) => (
                    <Choice
                      key={n}
                      text={String(n)}
                      active={!mixed && settings.books.緑 === n}
                      pick={() => setEdition(n)}
                    />
                  ))}
                </div>
                <Choice text="組み合わせ" active={mixed} pick={() => mix(true)} />
                {!mixed && (
                  <button className="qs-link" onClick={() => open({ page: "books" })}>
                    このセットの効果と価格を見る
                  </button>
                )}
                {mixed && (
                  <div className="qs-combine">
                    {q.bookColors.map((c) => (
                      <label key={c}>
                        <b>{c}</b>
                        <select
                          aria-label={c + "の本"}
                          value={settings.books[c]}
                          onChange={(e) =>
                            set({
                              ...settings,
                              books: { ...settings.books, [c]: Number(e.target.value) as q.Edition },
                            })
                          }
                        >
                          {editions.map((n) => (
                            <option key={n} value={n}>
                              本{n}
                            </option>
                          ))}
                        </select>
                        <span>
                          価格{" "}
                          {q.chips
                            .filter((t) => q.color(t) === c)
                            .map((t) => q.price(settings.books, t))
                            .join(" / ")}
                        </span>
                        <button
                          className="qs-btn qs-icon"
                          onClick={() => open({ page: "book", color: c })}
                          aria-label={c + "の効果"}
                        >
                          <BookOpen size={17} />
                        </button>
                      </label>
                    ))}
                  </div>
                )}
                <h2>鍋の面</h2>
                <div className="qs-settings-row">
                  <Choice text="基本面" active={!settings.tubes} pick={() => set({ ...settings, tubes: false })} />
                  <Choice text="試験管面" active={settings.tubes} pick={() => set({ ...settings, tubes: true })} />
                </div>
                <h2>引き方</h2>
                <div className="qs-settings-row">
                  <Choice
                    text="通常"
                    active={!settings.simultaneous}
                    pick={() => set({ ...settings, simultaneous: false })}
                  />
                  <Choice
                    text="全回同時公開"
                    active={settings.simultaneous}
                    pick={() => set({ ...settings, simultaneous: true })}
                  />
                </div>
              </fieldset>
            ) : (
              <div className="qs-host-wait">
                <img src="/lobby/quacks.webp" alt="" width="760" height="504" />
                <h2 role="status">ホストが設定中</h2>
                <p>材料を引いて鍋で調合。白の合計が上限を超える前に止めましょう。</p>
                <button className="qs-btn" onClick={() => open({ page: "guide" })}>
                  先にルールを読む
                </button>
              </div>
            )}
          </div>
        </div>
        {host && (
          <div className="qs-start">
            <button className="qs-btn qs-primary" disabled={busy} onClick={() => send({ type: "start", settings })}>
              設定を確定して始める
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
