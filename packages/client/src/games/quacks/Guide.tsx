import { quacks as q } from "@bodobako/shared";
import { Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { Book, FortuneCard, Library } from "./Books";
import { Chip } from "./Ingredients";
import { Die, ScoreBoard } from "./Scores";
import {
  book,
  bookTitle,
  fortunes,
  fortuneState,
  phaseLabel,
  stage,
  stages,
  status,
  type Name,
  type Open,
  type View,
} from "./rules";

type HelpProps = { view: View; me: q.Seat; open: Open };
const topics = [
  [
    "勝つには？",
    "9回の合計勝利点を競います。袋から1枚ずつ材料を引いて鍋の外へ進み、勝利点と次の材料を買う予算を増やしましょう。白を引きすぎるとバーストします。",
  ],
  [
    "1回の流れ",
    "幸運カードを公開し、全員の起点を決めます。調合を終えたら停止後のカードと保留の赤を処理し、A〜Fで得点や購入を行います。次の回の開始席は左隣です。黄は第2回、紫は第3回に解禁。第6回には全員の袋に白1を1枚追加します。",
  ],
  [
    "どこに置く？　評価点と勝利点",
    "起点または最後の材料から、引いた材料の数字だけ進みます。金の輪がある次の1マスが判定マス。大きい数字は買い物の予算、小さな札は勝利点、赤い印があればルビーも得ます。#52まで進むと満杯。木べらの評価35・勝利点15で判定します。",
  ],
  [
    "いつ止める？　白とバースト",
    "第1〜8回は最初の1枚を必ず引きます。その後はいつでもストップできます。白だけの合計が通常7までは安全。超えたら即座に停止し、ダイスは振れず、通常はDの勝利点かEの購入の片方を選びます。B・C・Fと獲得済みの特典は残ります。袋切れや満杯だけではバーストしません。",
  ],
  [
    "手元の1枚と歩数の選び方",
    "黄の倍率を印刷値にかけ、その後に赤・黄や幸運カードの加算を足します。同じ位置なら1つにまとめます。任意の加算は全量か0です。歩数にかかわらず白合計や材料の効果には印刷値を使います。戻した白に使った倍率は復活しません。",
  ],
  [
    "薬ビンで白を戻す",
    "バースト前なら、いま置いた白1枚だけを満杯の薬ビンで袋に戻せます。次の1枚を引いたり止めたりすると使えません。戻した白をまた引くこともあります。空のビンは次回も空です。Fでルビー2個を払うか、魔法の薬で補充します。",
  ],
  [
    "最初の袋とチップの数字",
    "白1が4枚、白2が2枚、白3・オレンジ1・緑1が各1枚で計9枚。引くたびに袋の現物から等確率で1枚を取り出します。効果で歩数が増えても印刷値は変わりません。色の効果はこの卓の薬剤の本で確認できます。",
  ],
  [
    "雫・干しネズミ・しっぽ",
    "雫は次回以降も残る出発点です。第2回以降、開始時のカードを処理してから自分の点と先頭の間にあるしっぽを数えます。その本数だけ雫より先に干しネズミを置き、今回の起点にします。例として16点から20点までなら2本。途中で得点しても起点は変わりません。",
  ],
  [
    "同時公開の合図",
    "第9回は必ず同時公開で、最初からストップもできます。継続中の全員が引くか止めるかを伏せて確定し、全員が揃うと一斉に公開します。青や薬ビンの判断も終わってから次の合図です。確定後に変更はできません。",
  ],
  [
    "どの材料を買う？",
    "色名を押すと、この卓で使う効果と在庫が読めます。数字が大きい材料ほど先へ進めます。袋に白以外の材料を増やすと、次の回に白を引く割合が下がります。全員の購入後に鍋の材料と購入品を袋へ戻します。白は買えません。",
  ],
  [
    "得点の順番と買い物",
    "A　バーストしていない中で判定位置が一番先の全員がダイスを振ります。\nB　黒、緑、紫の順で効果を使えます。\nC　判定マスのルビーを得ます。保護なしでバーストした人はここでDかEを選びます。\nD　小札の点を得ます。\nE　評価点以内で色の違う材料を2枚まで購入できます。残金は消えます。\nF　ルビーを使うか持ち越します。",
  ],
  [
    "ルビーの使い道",
    "Fで2個を払うごとに、鍋の雫を1歩進めるか、空の薬ビンを満たします。試験管面では試験管の雫を進めてもかまいません。何度でも使えて、残りは次回へ。第9回は2個ごとに1点になります。",
  ],
  [
    "ボーナスダイスの目",
    "安全に止まった席のうち、同じ位置で最も先なら全員が振れます。6面のうち1点が2面。2点、ルビー1個、オレンジ1を1枚、雫を1歩進める面が各1面です。",
  ],
  [
    "在庫・回収・試験管",
    "全席が同じ在庫を使います。報酬も品切れや未解禁の分は受け取れません。昇格は同色の1→2、2→4。購入品と鍋の材料はEの後に袋へ、未使用の赤は脇に残ります。試験管面では雫1歩ごとに行き先を選び、右の管に進むとその報酬を一度だけ得ます。",
  ],
  [
    "第9回の換算と同点",
    "Dの勝利点に加え、Eは評価5ごとに1点、Fはルビー2個ごとに1点。端数は別々に切り捨てます。保護なしでバーストした人はDとEのどちらか一方だけです。同点なら第9回の最後の材料がより先の人が上位。位置も同じなら同順位で、首位は共同勝利です。",
  ],
];

// かな表記や全角のカード番号でも、卓で使っている効果を検索できるようにする。
function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96))
    .replaceAll("シズク", "雫")
    .replaceAll("尻尾", "シッポ")
    .replaceAll("瓶", "ビン")
    .replaceAll("サイコロ", "ダイス")
    .replaceAll("爆発", "バースト");
}

function SearchResults({ view, open, query }: HelpProps & { query: string }) {
  const { settings, card } = view.board;
  const words = normalize(query.trim()).split(/\s+/);
  const matches = (...fields: string[]) => {
    const text = normalize(fields.join(" "));
    return words.every((w) => text.includes(w));
  };
  const rules = topics.filter((topic) => matches(...topic));
  const materials = (["白", ...q.market] as const).filter((c) => {
    const rule = book(c, settings.books, view.seats.length);
    const chips = q.chips.filter((t) => q.color(t) === c).flatMap((t) => [t, q.chipName(t)]);
    const kana = {
      白: "しろ",
      橙: "だいだい",
      黒: "くろ",
      青: "あお",
      赤: "あか",
      黄: "きいろ",
      緑: "みどり",
      紫: "むらさき",
    };
    return matches(
      c,
      kana[c],
      ...chips,
      bookTitle(c, settings.books),
      q.materials[c],
      rule.text,
      rule.summary,
      rule.when,
    );
  });
  const cards = q.fortuneNames
    .map((_, i) => i)
    .filter((i) => i && matches(q.fortuneLabel(i), fortunes[i].when, fortunes[i].summary, fortunes[i].text));
  const count = rules.length + materials.length + cards.length;
  return (
    <>
      <b role="status">{count ? `${count}件のルール` : "見つかりませんでした。色や短い言葉で検索できます。"}</b>
      {materials.length > 0 && (
        <div className="qs-links">
          {materials.map((c) => (
            <button key={c} className="qs-btn" onClick={() => open({ page: "book", color: c })}>
              {bookTitle(c, settings.books)}・{q.materials[c]}
            </button>
          ))}
        </div>
      )}
      {rules.map(([title, text]) => (
        <section key={title}>
          <h3>{title}</h3>
          <p>{text}</p>
        </section>
      ))}
      {cards.map((i) => (
        <section key={i}>
          <h3>
            {card === i && "今回　"}
            {q.fortuneLabel(i)}
          </h3>
          <p>
            <b>{fortunes[i].when}</b>　{fortunes[i].text}
          </p>
        </section>
      ))}
    </>
  );
}

function promptTip(view: View, me: q.Seat) {
  const { board: b, prompt } = view;
  if (b.phase === "setup") return "初めてならセット1・基本面・通常がおすすめです。";
  if (b.phase === "finished") return "最終盤面と、各回の得点の内訳を確認できます。";
  if (me.committed) return "選択は確定済みです。全員が揃うまで内容はほかの席には見えません。";
  if (prompt?.kind === "draw" || prompt?.kind === "signal") {
    const cell = q.result(me);
    const risk = me.limit - me.white;
    const safe =
      risk === 0
        ? "次の白で上限を超えます。"
        : risk < 3
          ? `白はあと${risk}まで安全です。白${risk + 1}以上で上限を超えます。`
          : `白はあと${risk}まで安全です。`;
    const bottle = prompt.options.some((o) => o.key === "bottle")
      ? ` 薬ビンを使うなら今の${me.pot.at(-1)!.chip}だけを戻せます。`
      : "";
    return (
      (!me.draws && b.round < 9 ? "まず1枚引きます。" : safe) +
      bottle +
      ` 末尾 #${q.end(me)} の次、#${cell.pos} は評価${cell.coins}・勝利点${cell.vp}${cell.ruby ? "・ルビー印あり" : ""}。` +
      (prompt.kind === "signal" ? "全員が選ぶと公開します。" : "") +
      (b.round === 9 ? ` 今なら評価からさらに${Math.floor(cell.coins / 5)}点です。` : "")
    );
  }
  if (prompt?.kind === "buy")
    return `今回の予算は${q.result(me).coins}。異なる色を計2枚まで買えます。色名を押すと効果を確認できます。購入した材料は次の回から袋に入り、残金は消えます。`;
  if (prompt?.kind === "rights") {
    const { coins, vp } = q.result(me);
    return (
      `バーストしたため片方だけ選びます。Dなら${vp}点、Eなら` +
      (b.round === 9
        ? `評価${coins}を換算して${Math.floor(coins / 5)}点。どちらでもルビー2個ごとに1点です。`
        : `予算${coins}で材料を購入します。B・Cで得た特典はどちらでも残ります。`)
    );
  }
  if (prompt?.kind === "spend" || prompt?.kind === "drop") {
    const cost =
      prompt.kind === "spend"
        ? `所持${me.rubies}個。2個で雫を1歩進める${me.bottle ? "" : "か空のビンを補充する"}ことができます。残りは持ち越せます。`
        : prompt.note;
    return (
      cost +
      " 鍋の雫を進めると次の調合の起点が先になります。" +
      (b.settings.tubes && me.tube < 12
        ? ` 試験管の次の報酬は${q.tubePreview(b, me, prompt.kind === "spend" ? 2 : 0)}です。`
        : "")
    );
  }
  if (prompt?.kind === "place" || prompt?.kind === "placeExtra")
    return `置き先を選ぶと、次の判定マスやルビー印も確認できます。最も遠いマスは #52 です。歩数が増えても印刷値は変わりません。`;
  if (prompt?.kind === "reds")
    return "使った赤は鍋に置き、次の回には袋に戻ります。残した赤は脇で保留します。第9回に残した赤は無得点です。";
  if (prompt?.kind === "roll") return prompt.note + " 出目は1点が2面、2点・ルビー1個・オレンジ1・雫1歩が各1面です。";
  if (prompt) return prompt.title + "　" + prompt.note;
  if (me.stopped === "バースト" && stage(b.phase) < 2)
    return (
      "バーストしました。B・Cの報酬は残ります。" +
      (me.protected ? "青の保護でDとEの両方を受け取れます。" : "Cの後でDとEのどちらかを選びます。")
    );
  const active = view.seats
    .filter((p) => p.active)
    .map((p) => q.seatLetter(p.index))
    .join("・");
  return (active ? `${active}席の操作を待っています。` : "") + "各席の鍋と薬剤の本、今回の得点の内訳を確認できます。";
}

export function Guide({ view, me, open }: HelpProps) {
  const { board: b, seats } = view;
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const host = me.id === b.hostId;
  return (
    <div className="qs-prose">
      <div role="search" className="qs-search">
        <Search size={19} aria-hidden />
        <input
          ref={input}
          type="search"
          aria-label="ルールを検索"
          placeholder="白、薬ビン、F21 など"
          maxLength={64}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            aria-label="検索をクリア"
            onClick={() => {
              setQuery("");
              input.current?.focus();
            }}
          >
            <X size={19} />
          </button>
        )}
      </div>
      {query.trim() ? (
        <SearchResults view={view} me={me} open={open} query={query} />
      ) : (
        <>
          <div className="qs-here">
            <h3>{b.round ? `第${b.round}回・${phaseLabel(b)}` : "はじめての調合"}</h3>
            <p>{promptTip(view, me)}</p>
            {b.card > 0 && (
              <button onClick={() => open({ page: "fortune" })} className="qs-link">
                {q.fortuneLabel(b.card)}　{fortunes[b.card].summary.replaceAll("／", " ")}
              </button>
            )}
          </div>
          <nav className="qs-links">
            <button className="qs-btn" onClick={() => open({ page: "books" })}>
              薬剤の本
            </button>
            <button className="qs-btn" onClick={() => open({ page: "fortune" })}>
              幸運カード
            </button>
            {b.round > 0 && (
              <>
                <button className="qs-btn" onClick={() => open({ page: "white" })}>
                  白と薬ビン
                </button>
                <button className="qs-btn" onClick={() => open({ page: "rubies" })}>
                  ルビーと雫
                </button>
                <button className="qs-btn" onClick={() => open({ page: "score" })}>
                  得点表
                </button>
                <button className="qs-btn" onClick={() => open({ page: "detail" })}>
                  自分の得点の内訳
                </button>
                <button className="qs-btn" onClick={() => open({ page: "history" })}>
                  履歴・各回の結果
                </button>
              </>
            )}
          </nav>
          <h3>まずはこの3つ</h3>
          <ol className="qs-learn">
            <li>
              <b>引いて進む</b>　材料の数字だけ外へ。9回の合計勝利点で競います。
            </li>
            <li>
              <b>白に注意</b>　白の合計が{me.limit}を超えるとバースト。薬ビンを使えるのは超える前です。
            </li>
            <li>
              <b>止めたら次のマス</b>　小さな札で得点、大きな数字で買い物。バーストすると通常は片方だけです。
            </li>
          </ol>
          <div className="qs-example">
            <Chip chip="白2" size={40} /> → <Chip chip="橙1" size={40} /> → <Chip chip="白3" size={40} />
            <p>
              基本の例　雫 #0 から補正なしでこの順に進むと末尾は #6、白は5。ここで止めると #7
              を見て、勝利点1と予算7を得ます。
            </p>
          </div>
          <h3>{b.round ? "この卓の設定" : host ? "選択中の設定" : "設定例（ホストが設定中）"}</h3>
          <p>
            {q.bookLabel(b.settings)}　{b.settings.tubes ? "試験管面" : "基本面"}　
            {b.settings.simultaneous ? "全回同時公開" : "通常・第9回だけ同時公開"}
          </p>
          <p>
            開始席 {q.seatLetter(b.first)}　
            {q
              .ordered(seats, b.first)
              .map((p) => q.seatLetter(p.index))
              .join(" → ")}{" "}
            の順で処理します。
          </p>
          <h3>調べたいルール</h3>
          {topics.map(([label, text]) => (
            <details key={label}>
              <summary>{label}</summary>
              <p>{text}</p>
            </details>
          ))}
          <h3>材料から探す</h3>
          <Library view={view} open={open} />
        </>
      )}
    </div>
  );
}

export function BookInfo({ view, c }: { view: View; c: q.Color }) {
  const { board, seats } = view;
  const books = board.settings.books;
  const rule = book(c, books, seats.length);
  const i = c === "白" || c === "橙" || c === "黒" ? null : books[c];
  return (
    <div className="qs-prose">
      <div className="qs-book-hero">
        <Book c={c} board={board} n={seats.length} open />
      </div>
      <h3>
        {bookTitle(c, books)}・{q.materials[c]}　{c === "白" ? "購入不可" : `第${q.unlock(c)}回から`}
      </h3>
      {c !== "白" && (
        <div className="qs-prices">
          {q.chips
            .filter((t) => q.color(t) === c)
            .map((t) => (
              <div key={t}>
                <Chip chip={t} size={40} />
                <span>
                  {q.chipName(t)}　価格 {q.price(books, t)}
                  <br />
                  {board.stock[t] ? "残り " + board.stock[t] : "売切"}
                </span>
              </div>
            ))}
        </div>
      )}
      <div className="qs-here">
        <h3>{rule.when}</h3>
        <p>{rule.text}</p>
      </div>
      {c === "白" && (
        <p>上限に達しても超えなければ安全。置いた直後なら満杯の薬ビンでこの白を戻せます。バースト後には使えません。</p>
      )}
      {["緑", "黒", "紫"].includes(c) && (
        <p>
          バーストした席も対象。Aのダイスの後、黒、緑、紫の順で、各色ごとに開始席から処理します。効果は辞退できます。
        </p>
      )}
      {c === "緑" && i !== 3 && <p>空きマスを飛ばし、最後の材料から内側へ2枚までを外側から1枚ずつ確認します。</p>}
      {c === "紫" && i !== 3 && <p>鍋の紫の枚数以下で、最大3枚までの1段階だけを選びます。下位の段階も選べます。</p>}
      {(c === "黄" || c === "赤") && (
        <p>歩数は印刷値を黄の倍率で増やしてから、加算を足します。任意の効果は個別に選べます。最大 #52 です。</p>
      )}
      {i && c !== "白" && c !== "橙" && c !== "黒" && (
        <details>
          <summary>他のセットの効果・価格</summary>
          {([1, 2, 3, 4] as const)
            .filter((n) => n !== i)
            .map((n) => {
              const alt = { ...books, [c]: n };
              return (
                <p key={n}>
                  <b>
                    {c}の本{n}　
                    {q.chips
                      .filter((t) => q.color(t) === c)
                      .map((t) => q.price(alt, t))
                      .join(" / ")}
                  </b>
                  <br />
                  {book(c, alt, seats.length).text}
                </p>
              );
            })}
        </details>
      )}
    </div>
  );
}
export function FortuneInfo({ board: b }: { board: q.Board }) {
  return (
    <div className="qs-prose">
      {!!b.card && (
        <>
          <div className="qs-current-card">
            <FortuneCard card={b.card} />
            <div>
              <h3>{q.fortuneLabel(b.card)}</h3>
              <p>
                <b>
                  {fortunes[b.card].when}・{fortuneState(b)}
                </b>
              </p>
              <p>{fortunes[b.card].text}</p>
            </div>
          </div>
          <p>
            山 {24 - b.round}枚　捨て札 {b.history.length}枚
          </p>
          {b.history.length > 0 && (
            <details>
              <summary>これまでの札</summary>
              {b.history.map((r) => (
                <p key={r.round}>
                  第{r.round}回　<b>{q.fortuneLabel(r.card)}</b>　{fortunes[r.card].text}
                </p>
              ))}
            </details>
          )}
        </>
      )}
      <p>
        全24枚から毎回1枚だけ公開します。比較は全員の授受より先です。報酬は開始席から順に、解禁済みで在庫がある分だけ受け取ります。
      </p>
      <p>一時抽出では、袋が足りなければ残り全枚を確認します。見ただけの材料ではバーストや薬剤の効果は起きません。</p>
      <h3>全24枚の効果</h3>
      {fortunes.slice(1).map(({ when, text }, i) => (
        <details key={i}>
          <summary>
            {q.fortuneLabel(i + 1)}　{when}
          </summary>
          <p>{text}</p>
        </details>
      ))}
    </div>
  );
}

export function ScoreInfo({ view, name, open }: HelpProps & { name: Name }) {
  const { board: b, seats } = view;
  const best = Math.max(...seats.map((p) => p.score));
  const dice = q.diceSeats(seats, b.first);
  const order = q.ordered(seats, b.first);
  const actions = [
    "最遠の安全な席がダイスを振ります。全員バーストなら省略します。",
    "全員が黒、緑、紫の順で効果を使えます。緑で進んだらCから新しい位置で判定します。",
    "判定マスの印でルビーを受け取ります。保護なしでバーストした席はDとEの片方を選びます。",
    "判定マスの小さな札にある勝利点を得ます。",
    b.round === 9
      ? "評価5ごとに1点を得ます。端数は切り捨てます。"
      : "評価を予算にして、色の違う材料を2枚まで購入します。",
    b.round === 9
      ? "ルビー2個ごとに1点を得ます。端数は切り捨てます。"
      : "ルビー2個で薬ビンを満たすか雫を進めます。残りは持ち越せます。",
  ];
  const current = stage(b.phase);
  return (
    <div className="qs-prose">
      <ScoreBoard view={view} />
      <div className="qs-steps">
        {stages.map((step, i) => (
          <span key={step} aria-current={current === i ? "step" : undefined}>
            {i < current && "✓ "}
            {b.round === 9 && i >= 4 ? (i === 4 ? "E 評価換算" : "F ルビー換算") : step}
          </span>
        ))}
      </div>
      <div className="qs-here">
        <h3>
          {phaseLabel(b)}　
          {order
            .filter((p) => p.active)
            .map((p) => q.seatLetter(p.index) + "席")
            .join("・")}
        </h3>
        <p>
          {actions[current] ??
            (current < 0
              ? "全員が止まると幸運カードと保留した赤を処理し、Aから順に進みます。"
              : "すべての得点が確定しました。")}
        </p>
        <button className="qs-link" onClick={() => open({ page: "detail" })}>
          自分の得点の内訳
        </button>
      </div>
      <details>
        <summary>A〜Fの進め方</summary>
        {actions.map((text, i) => (
          <p key={i}>
            <b>{stages[i][0]}</b>　{text}
          </p>
        ))}
      </details>
      {b.phase === "buy" && (
        <>
          <h3>購入の順番</h3>
          {order.map((p) => (
            <div className="qs-line" key={p.id}>
              <b>{q.seatLetter(p.index)}席</b>
              <span>
                {p.rights === "D"
                  ? "権利なし"
                  : p.shoppingDone
                    ? p.order.map(q.chipName).join("・") || "購入なし"
                    : p.active
                      ? "購入中"
                      : "順番待ち"}
                　評価{q.result(p).coins}
              </span>
            </div>
          ))}
        </>
      )}
      <h3>先頭までのしっぽと今回の起点</h3>
      {seats.map((p) => (
        <button key={p.id} className="qs-line qs-person" onClick={() => open({ page: "pot", seat: p.index })}>
          <span>
            <b>
              {q.seatLetter(p.index)}席　{name(p)}
            </b>
            　{status(p, b)}
            <br />
            先頭まで {q.tails(p.score, best)}本・今回 {p.tails}本・起点 #{p.origin}
          </span>
          <b>{p.score}点</b>
        </button>
      ))}
      <p>
        自分のマスの直後から先頭の手前までにあるしっぽを数えます。第1回は0本。第2回以降はこの回の開始時に確定した本数を使います。
      </p>
      <details>
        <summary>同じマス・周回と封印</summary>
        {seats.map((p) => (
          <p key={p.id}>
            {q.seatLetter(p.index)}席　封印 {q.seal(p.score)} ＋ マス {p.score - q.seal(p.score)} ＝ {p.score}点
          </p>
        ))}
        <p>しっぽは {q.boundaries.join("、")} の直後にあり、50の次は1に戻ります。</p>
      </details>
      <h3>ボーナスダイス</h3>
      <div className="qs-dice">
        {q.dieFaces.map((face, i) => (
          <span key={i}>
            <Die face={face} size={46} />
            {face === "橙1" ? "橙1" : face}
          </span>
        ))}
      </div>
      <p>各面は1/6。安全に止まった席の中で、判定マスが最も先の全員が振れます。後から緑で進んでも振り直しません。</p>
      {b.card === 8 && (
        <p>F08の出目　{order.map((p) => q.seatLetter(p.index) + "席 " + (p.fortuneRoll ?? "未確定")).join("、")}</p>
      )}
      {!!dice.length && (
        <p>
          最遠の判定 #{dice[0].dicePos}　{dice.map((p) => q.seatLetter(p.index) + "席").join(" → ")} の順
          {b.card === 20 && "で2投ずつ"}
        </p>
      )}
      {order
        .filter((p) => p.dicePos)
        .map((p) => (
          <div key={p.id} className="qs-line">
            <span>
              {q.seatLetter(p.index)}席　判定 #{p.dicePos}
            </span>
            <b>
              {p.stopped === "バースト" ? "バースト" : dice.includes(p) ? p.rolls.join("・") || "未確定" : "対象外"}
            </b>
          </div>
        ))}
    </div>
  );
}

export function WhiteInfo({ view, me: p }: HelpProps) {
  const remaining = p.limit - p.white;
  return (
    <div className="qs-prose">
      <div className="qs-here">
        <h3>
          白合計 {p.white} / {p.limit}
        </h3>
        <p>
          {p.extraSafe
            ? "追加分は安全です。"
            : remaining < 0
              ? p.retry === "available"
                ? "やり直せます。"
                : "上限を超えてバーストしました。"
              : remaining >= 3
                ? "白1〜3のどれを1枚置いても、今回は上限を超えません。"
                : `次に白${remaining + 1}以上を置くとバーストします。`}
        </p>
        <p>上限の根拠　{view.board.card === 11 ? "F11 贅沢な生活" : p.limit > 7 ? "黄の本3" : "通常の上限"}</p>
      </div>
      {!p.stopped && ["brew", "signal", "resolve"].includes(view.board.phase) && remaining >= 0 && (
        <>
          <h3>次に白を置いたら</h3>
          <div className="qs-risks">
            {(["白1", "白2", "白3"] as const).map((chip) => {
              const sum = p.white + q.value(chip);
              return (
                <div key={chip}>
                  <Chip chip={chip} size={40} />
                  <span>
                    {chip} → 計{sum}
                  </span>
                  {sum > p.limit ? <strong>{p.retry === "available" ? "やり直し可" : "バースト"}</strong> : <b>安全</b>}
                </div>
              );
            })}
          </div>
        </>
      )}
      <h3>いま鍋にある白</h3>
      {(["白1", "白2", "白3"] as const).map((chip) => {
        const n = p.pot.filter((t) => t.chip === chip).length;
        return (
          <div className="qs-line" key={chip}>
            <Chip chip={chip} />
            <b>
              {chip} × {n}枚
            </b>
            <b>＋{q.value(chip) * n}</b>
          </div>
        );
      })}
      <p>
        上限と同じなら安全です。超えたら即座に停止します。原因の白も残り、薬ビンでは戻せません。青の本2で保護されていてもダイスは振れません。
      </p>
      <p>
        薬ビンは{p.bottle ? "満杯" : "空"}
        。満杯ならバーストする前、いま置いた白1枚だけを袋へ戻せます。引き直すか止めるかは自分で決めます。
      </p>
    </div>
  );
}

export function RubyInfo({ view, me: p }: HelpProps) {
  const b = view.board;
  return (
    <div className="qs-prose">
      <h3>
        所持 {p.rubies}個　共通在庫 {b.rubies}個
      </h3>
      <p>
        最後の材料の次にある判定マスにルビー印があれば、Cで{b.card === 17 ? 2 : 1}
        個を受け取ります。バーストしても有効です。共通在庫が足りなければ開始席から順に受け取ります。
      </p>
      {!!p.provisionalRubies && <p>現在の仮受領は{p.provisionalRubies}個。調合をやり直すと共通在庫に戻ります。</p>}
      <p>
        Fで2個につき雫を1歩進めるか、空の薬ビンを満たせます。何度でも、好きな順に使えます。持ち越しもできます。第9回は代わりに2個ごとに1点です。
      </p>
      <h3>{b.settings.tubes ? "試験管の雫" : "試験管面の報酬（今回は基本面）"}</h3>
      <p>
        試験管面では鍋の代わりに試験管を進められます。着地時に一度だけ報酬を得ます。売切や未解禁の報酬は受け取れません。
      </p>
      {q.tubeRewards.slice(1).map((r, i) => (
        <div className="qs-line" key={i}>
          <b>試験管 {i + 1}</b>
          <span>{typeof r === "number" ? `${r}点` : r === "ルビー" ? "ルビー1個" : q.chipName(r)}</span>
          {b.settings.tubes && <b>{i < p.tube ? "到達済" : i === p.tube ? "次" : ""}</b>}
        </div>
      ))}
    </div>
  );
}
