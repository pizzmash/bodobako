import { quacks as q } from "@bodobako/shared";
import { Chip, inks } from "./Ingredients";
import { Bottle } from "./Pieces";
import { book, bookTitle, fortunes, fortuneState, type Open, type View } from "./rules";

export function Book({ c, board, n, open = false }: { c: q.Color; board: q.Board; n: number; open?: boolean }) {
  const editions = board.settings.books;
  const rule = book(c, editions, n);
  const [, mid, dark] = inks[c];
  const items = q.chips.filter((t) => q.color(t) === c);
  const bookmarks = c === "黒" || c === "橙" || c === "白" ? 0 : editions[c];
  const closed = !open && Math.max(board.round, 1) < q.unlock(c);
  return (
    <svg viewBox="0 0 600 400" className="qs-book" textAnchor="middle" fontWeight="800" aria-hidden>
      {closed ? (
        <>
          <rect x="12" y="10" width="576" height="376" rx="20" fill={dark} stroke="#281914" strokeWidth="7" />
          <rect x="32" y="25" width="538" height="334" rx="10" fill={mid} stroke="#ffd587" strokeWidth="5" />
          <path d="M56 23V360M544 23V360" stroke={dark} strokeWidth="14" />
          <use href={`#qs-illustration-${c}`} transform="translate(185 -4) scale(2.9)" />
          <rect
            x="470"
            y="135"
            width="122"
            height="100"
            rx="8"
            fill="url(#qs-brass)"
            stroke="#543319"
            strokeWidth="7"
          />
          <circle cx="504" cy="184" r="12" fill="#49251c" />
          <text x="300" y="318" fill="#fff5d7" stroke="#45220e" strokeWidth="9" paintOrder="stroke" fontSize="70">
            第{q.unlock(c)}回
          </text>
        </>
      ) : (
        <>
          <path
            d="M3 31Q140 -9 300 24Q460 -9 597 31V365Q450 340 300 373Q150 340 3 365Z"
            stroke="#2d1710"
            strokeWidth="5"
            fill={mid}
          />
          {[15, 10, 5, 0].map((k) => (
            <path
              key={k}
              transform={`translate(0 ${k})`}
              d="M22 26Q160 -8 300 24Q440 -8 578 26V348Q445 322 300 355Q155 322 22 348Z"
              fill="url(#qs-page)"
              stroke="#87532d"
              strokeWidth="2"
            />
          ))}
          <path d="M300 25V355" stroke="#5b3020" strokeWidth="19" opacity=".12" />
          <path d="M300 25V355" stroke="#935c30" strokeWidth="2" />
          <use href={`#qs-illustration-${c}`} transform="translate(60 2) scale(2.42)" />
          <use href={`#qs-illustration-${c}`} opacity=".07" transform="translate(285 20) scale(3.6)" />
          {items.map((chip, i) => {
            const x = items.length === 1 ? 159 : 76 + i * 83;
            return (
              <g key={chip}>
                <Chip chip={chip} size={76} x={x - 38} y={203} />
                <text x={x} y={329} fontSize="49" fill="#2b1a15">
                  {c === "白" ? "—" : q.price(editions, chip)}
                </text>
                {!board.stock[chip] && c !== "白" && (
                  <path d={`M${x - 33} 321l66 -108`} stroke="#941e17" strokeWidth="9" />
                )}
              </g>
            );
          })}
          <text x="438" y="99" fontSize="31" fill={dark}>
            {rule.when}
          </text>
          <path d="M438 127V171m-15 -15l15 15 15 -15" fill="none" stroke={dark} strokeLinecap="round" strokeWidth="6" />
          {rule.summary.split("／").map((line, i) => (
            <text key={i} x="438" y={229 + i * 46} fontSize={line.length > 7 ? 26 : 30} fill="#2b1a15">
              {line}
            </text>
          ))}
          {c === "黒" && (
            <text x="438" y="319" fontSize="30" fill={dark}>
              {n === 2 ? "2人" : "3〜4人"}
            </text>
          )}
          {Array.from({ length: bookmarks }, (_, i) => (
            <path
              key={i}
              d="M0 0h36v58L18 46L0 58Z"
              transform={`translate(${58 + i * 118} 338)`}
              stroke={dark}
              fill={mid}
              strokeWidth="3"
            />
          ))}
        </>
      )}
    </svg>
  );
}

export function Library({ view, open }: { view: View; open: Open }) {
  const { board, seats } = view;
  return (
    <div className="qs-library">
      {q.market.map((c) => {
        const prices = q.chips.filter((t) => q.color(t) === c).map((t) => q.price(board.settings.books, t));
        return (
          <button
            key={c}
            onClick={() => open({ page: "book", color: c })}
            aria-label={bookTitle(c, board.settings.books) + "・" + q.materials[c]}
          >
            <Book board={board} n={seats.length} c={c} />
            <span>
              {q.colorName(c)}　{prices.join(" / ")}
            </span>
          </button>
        );
      })}
      <button className="qs-legend" onClick={() => open({ page: "book", color: "白" })} aria-label="白・破裂豆と凡例">
        <b>凡例</b>
        <span>泡　評価点</span>
        <span>札　勝利点</span>
        <span>赤石　ルビー</span>
        <span>白　破裂豆</span>
      </button>
    </div>
  );
}

export function FortuneCard({ card }: { card: number }) {
  const { when, summary } = fortunes[card];
  const lines = summary.split("／");
  const blue = card > 14;
  const ink = blue ? "#0e4059" : "#50245f";
  const id = blue ? "qs-crystal-blue" : "qs-crystal-purple";
  return (
    <svg className="qs-fortune" viewBox="0 0 560 870" fontWeight="800" textAnchor="middle" aria-hidden>
      <radialGradient id={id} cx=".45" cy=".36" r=".65">
        <stop stopColor={blue ? "#e1fafb" : "#f7eafb"} />
        <stop offset=".42" stopColor={blue ? "#afe5f0" : "#edbaff"} />
        <stop offset="1" stopColor={blue ? "#197f9e" : "#714389"} />
      </radialGradient>
      <rect x="9" y="9" width="542" height="852" rx="28" fill={ink} stroke="#211b29" strokeWidth="18" />
      <rect x="30" y="30" width="500" height="810" rx="12" stroke="#e99e3f" strokeWidth="2.4" fill="none" />
      {[
        [60, 70],
        [501, 70],
        [60, 624],
        [501, 624],
      ].map(([x, y]) => (
        <path
          key={x + y}
          d="M0 -24Q4 -2 21 0Q4 3 0 24Q-4 3 -21 0Q-4 -2 0 -24"
          transform={`translate(${x} ${y})`}
          fill="#ffdd81"
        />
      ))}
      <circle cx="280" cy="286" r="241" fill={`url(#${id})`} stroke="#ffd77f" strokeWidth="4" />
      <path
        d="M86 214Q106 115 224 75M486 342Q465 422 397 470"
        fill="none"
        stroke="white"
        strokeWidth="12"
        opacity=".6"
        strokeLinecap="round"
      />
      <text x="280" y="156" fill={ink} fontSize="43">
        {when}
      </text>
      <path d="M158 187H402" stroke={ink} strokeWidth="2" />
      {card === 24 || card === 11 ? (
        <>
          {card === 24 ? (
            <>
              <Bottle x={137} y={216} size={92} full={false} />
              <path
                d="M250 282h64l-22 -22m22 22l-22 22"
                stroke={ink}
                strokeWidth="11"
                strokeLinecap="round"
                fill="none"
              />
              <Bottle x={336} y={216} size={92} full />
            </>
          ) : (
            <>
              <Chip chip="白1" x={107} y={215} size={120} />
              <text x="328" y="300" fill={ink} fontSize="60">
                上限 9
              </text>
            </>
          )}
          <text x="280" y="417" fill={ink} fontSize="40">
            {lines.at(-1)}
          </text>
        </>
      ) : (
        lines.map((line, i) => (
          <text
            key={i}
            x="280"
            y={325 + 56 * (i - (lines.length - 1) / 2)}
            fill={ink}
            fontSize={line.length > 9 ? 34 : 40}
          >
            {line}
          </text>
        ))
      )}
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(560 0) scale(-1 1)" : undefined}>
          <path
            d="M116 748L105 661L37 520C24 498 54 492 65 519L101 570C75 511 59 440 97 471L140 533L174 573L228 592Q256 591 271 611Q251 639 190 617L228 651L234 738Z"
            fill="#211c36"
            stroke="#94648b"
            strokeWidth="3"
          />
          <g transform="rotate(-10 170 668)">
            <rect
              x="94"
              y="651"
              width="154"
              height="38"
              rx="11"
              fill="url(#qs-brass)"
              stroke="#372014"
              strokeWidth="4"
            />
            {[126, 171, 215].map((x) => (
              <circle
                key={x}
                cx={x}
                cy="670"
                r="10"
                fill={blue ? "#93e2eb" : "#e9b3ed"}
                stroke="#553222"
                strokeWidth="4"
              />
            ))}
          </g>
        </g>
      ))}
      <g transform="rotate(-4 280 760)">
        <path d="M30 701H520L540 821H47Z" fill="url(#qs-page)" stroke="#2a191a" strokeWidth="6" />
        <text x="278" y="783" fill="#29170e" fontSize={q.fortuneNames[card].length >= 7 ? 39 : 49} fontFamily="serif">
          {q.fortuneLabel(card)}
        </text>
      </g>
    </svg>
  );
}

export function CardStack({ board, open }: { board: q.Board; open: Open }) {
  return (
    <button
      className="qs-card-stack"
      onClick={() => open({ page: "fortune" })}
      aria-label={`幸運カード　${q.fortuneLabel(board.card)}`}
    >
      <FortuneCard card={board.card} />
      <span>{fortuneState(board)}</span>
      <span>山 {24 - board.round}枚</span>
    </button>
  );
}
