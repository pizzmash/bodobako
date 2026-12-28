import { quacks as q } from "@bodobako/shared";
import { memo, type CSSProperties } from "react";
import { Chip, inks } from "./Ingredients";
import { Bag, Bottle, Coin, Ruby } from "./Pieces";
import type { Feedback } from "./feedback";

// 鍋の図は1500×1380。反転するのは座標と鍋本体だけで、札・印・数字・材料は正立。
const centers = [
  [723, 552],
  [842, 593],
  [929, 516],
  [869, 420],
  [743, 399],
  [620, 439],
  [552, 527],
  [582, 636],
  [684, 709],
  [807, 728],
  [933, 696],
  [1036, 628],
  [1082, 520],
  [1054, 405],
  [969, 316],
  [850, 278],
  [721, 277],
  [603, 307],
  [497, 361],
  [428, 460],
  [408, 570],
  [444, 684],
  [529, 770],
  [636, 829],
  [764, 850],
  [900, 842],
  [1022, 800],
  [1125, 728],
  [1191, 621],
  [1226, 506],
  [1204, 388],
  [1149, 282],
  [1048, 212],
  [929, 164],
  [797, 149],
  [669, 158],
  [542, 193],
  [437, 252],
  [349, 325],
  [291, 425],
  [261, 532],
  [278, 653],
  [320, 758],
  [409, 848],
  [513, 918],
  [634, 963],
  [764, 980],
  [899, 973],
  [1032, 939],
  [1151, 867],
  [1237, 788],
  [1302, 683],
  [1329, 565],
  [1318, 378],
];
export function center(pos: number, tubes: boolean) {
  const [x, y] = centers[pos];
  return [tubes ? 1500 - x : x, y];
}

function stream() {
  const points = centers.slice(0, 53);
  const control = (i: number, direction: number) => {
    const before = points[i - 1] ?? points[i];
    const after = points[i + 1] ?? points[i];
    const scale = i === 0 || i === points.length - 1 ? 3 : 6;
    return points[i].map((n, k) => n + (direction * (after[k] - before[k])) / scale).join(" ");
  };
  return (
    "M" +
    points[0].join(" ") +
    points
      .slice(1)
      .map(([x, y], i) => ` C${control(i, 1)} ${control(i + 1, -1)} ${x} ${y}`)
      .join("")
  );
}
const spiral = stream();

const Copper = memo(function Copper({ seat, tubes }: { seat: number; tubes: boolean }) {
  const metal = `url(#qs-rim-${seat})`;
  const body = `url(#qs-body-${seat})`;
  return (
    <>
      <rect x="8" y="726" width="1484" height="642" rx="38" fill="#261511" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(8 ${726 + 155 * i})`}>
          <rect width="1484" height="155" rx="19" fill="url(#qs-plank)" stroke="#26150f" strokeWidth="5" />
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <path
              key={k}
              d={`M18 ${12 + k * 22}q380 ${k * 6} 740 4t688 -2`}
              stroke="#dba174"
              strokeWidth="3"
              opacity=".09"
              fill="none"
            />
          ))}
        </g>
      ))}
      {[
        [32, 750],
        [1468, 750],
        [32, 1312],
        [1468, 1312],
      ].map(([x, y]) => (
        <circle key={x + y} cx={x} cy={y} r="7" fill="#1f1310" />
      ))}
      <g transform={tubes ? "translate(1500 0) scale(-1 1)" : undefined}>
        <ellipse cx="790" cy="694" rx="652" ry="511" fill={body} stroke="#291614" strokeWidth="5" />
        {[500, 580, 660, 920, 1000, 1080].map((x) => (
          <g key={x}>
            {[1086, 1132].map((y) => (
              <circle key={y} cx={x} cy={y} r="9" stroke="#362013" strokeWidth="2" fill="url(#qs-brass)" />
            ))}
          </g>
        ))}
        {[
          [219, 284],
          [1352, 824],
        ].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(-52)`}>
            <rect x="-108" y="-53" width="216" height="106" rx="36" fill={metal} stroke="#291614" strokeWidth="5" />
            <rect x="-99" y="-44" width="198" height="88" rx="32" fill={body} />
          </g>
        ))}
        <ellipse cx="790" cy="566" rx="663" ry="542" fill={metal} stroke="#341f17" strokeWidth="5" />
        <ellipse cx="790" cy="566" rx="650" ry="529" fill={body} stroke="#291614" strokeWidth="3" />
        <ellipse cx="790" cy="566" rx="629" ry="508" fill={metal} stroke="#341d12" strokeWidth="4" />
        <path
          d={tubes ? "M1286 211Q1162 95 1014 62" : "M189 344Q297 129 589 57"}
          stroke="#ffedc5"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        {[
          [219, 284],
          [1352, 824],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="23" fill="url(#qs-silver)" stroke="#301819" strokeWidth="3" />
        ))}
        <radialGradient id={`qs-brew-${seat}`} cx=".46" cy=".41" r=".59">
          <stop stopColor="#bde6ca" />
          <stop offset=".65" stopColor="#60b089" />
          <stop offset="1" stopColor="#155543" />
        </radialGradient>
        <ellipse cx="790" cy="566" rx="607" ry="486" fill={`url(#qs-brew-${seat})`} stroke="#134939" strokeWidth="10" />
        <g fill="none" strokeLinecap="round">
          <path d={spiral} stroke="#093d31" opacity=".18" strokeWidth="108" />
          <path d={spiral} stroke="#d7ffea" opacity=".20" strokeWidth="96" />
          <path
            d={spiral}
            stroke="#ebfff2"
            opacity=".52"
            strokeWidth="4"
            strokeDasharray="57 61"
            strokeDashoffset="-15"
            transform="translate(-38 -25)"
          />
          <path
            d={spiral}
            stroke="#ebfff2"
            opacity=".5"
            strokeWidth="4"
            strokeDasharray="59 63"
            strokeDashoffset="-15"
            transform="translate(38 25)"
          />
        </g>
        <g transform="translate(1315 408) rotate(13.7)">
          <path
            d="M-43 0Q-49 -132 -76 -270Q-103 -370 0 -398Q103 -370 76 -270Q49 -132 43 0Q0 13 -43 0"
            fill="url(#qs-plank)"
            stroke="#402116"
            strokeWidth="6"
          />
          <path
            d="M-38 0Q-46 -150 -68 -270Q-89 -365 0 -392Q89 -365 68 -270Q44 -150 38 0Z"
            fill="#c48a53"
            opacity=".8"
          />
          <ellipse cy="-302" rx="49" ry="73" fill="#714329" opacity=".62" stroke="#3e2111" strokeWidth="3" />
          {[-3, -2, -1, 1, 2, 3].map((k) => (
            <path
              key={k}
              d={`M${k * 10} 0Q${k * 25} -316 ${k * 12} -373`}
              stroke="#663419"
              strokeWidth="3"
              opacity=".68"
              fill="none"
            />
          ))}
          <path d="M-41 2Q-11 -15 43 -2L35 25L-20 32Z" fill="url(#qs-bubble)" />
          {[-35, 21, 33].map((x, i) => (
            <ellipse
              key={x}
              cx={x}
              cy={i === 0 ? 13 : 37}
              rx="7"
              ry="13"
              fill="url(#qs-bubble)"
              stroke="#225842"
              strokeWidth="2"
            />
          ))}
        </g>
      </g>
    </>
  );
});

const Foams = memo(function Foams({ tubes, numbers }: { tubes: boolean; numbers: boolean }) {
  return (
    <g textAnchor="middle" fontWeight="900">
      {q.track.map(({ pos, coins, vp, ruby }) => {
        const [x, y] = center(pos, tubes);
        const spoon = pos === 53;
        return (
          <g key={pos} transform={`translate(${x} ${y})`}>
            {!spoon && <use href="#qs-foam" />}
            <text
              y={numbers || !pos ? 10 : -5}
              fontSize={spoon ? 44 : 34}
              fill={spoon ? "#ffe1a6" : "#f6ffe0"}
              stroke={spoon ? "#40200e" : "#18472f"}
              strokeWidth="4.5"
              paintOrder="stroke"
            >
              {numbers ? "#" + pos : coins}
            </text>
            {!numbers && vp > 0 && (
              <g
                transform={`translate(${spoon ? 0 : tubes ? 21 : -21} ${spoon ? 24 : 14}) rotate(-6) scale(${spoon ? 1.24 : 1})`}
              >
                <rect
                  x="-20"
                  y="-16"
                  width="40"
                  height="32"
                  rx="3"
                  fill="url(#qs-page)"
                  stroke="#622e14"
                  strokeWidth="2.5"
                />
                <text y="10" fontSize="26" fill="#45240f">
                  {vp}
                </text>
              </g>
            )}
            {ruby && <Ruby x={tubes ? -55 : 31} y={-24} size={24} />}
          </g>
        );
      })}
    </g>
  );
});
function Gems({ n, tubes }: { n: number; tubes: boolean }) {
  return (
    <g transform={tubes ? "translate(1171 889) scale(.82 .77)" : "translate(34 872)"}>
      <path
        d="M54 79Q-1 15 58 30Q92 -11 126 14Q164 -11 188 23Q242 1 245 52L261 106Q350 266 145 273Q-16 283 5 145Q9 96 54 79"
        fill="#a65732"
        stroke="#351a11"
        strokeWidth="7"
      />
      <path d="M24 152Q34 235 253 143Q262 254 122 267Q29 261 24 152" fill="#592419" opacity=".55" />
      <ellipse cx="132" cy="111" rx="113" ry="79" stroke="#efaf65" strokeWidth="5" fill="#763a26" />
      <ellipse cx="132" cy="107" rx="91" ry="61" fill="#331b13" />
      <path
        d="M20 100C1 226 264 222 245 100Q280 143 253 211M244 125Q270 167 236 207"
        stroke="#e6bd75"
        strokeWidth="4"
        fill="none"
      />
      {[
        [64, 83],
        [149, 90],
        [109, 57],
        [103, 110],
        [164, 60],
      ]
        .slice(0, n)
        .map(([x, y]) => (
          <Ruby key={x} size={50} x={x} y={y} />
        ))}
      {n > 5 && (
        <text x="142" y="235" fill="#ffedce" fontSize="43" fontWeight="900" textAnchor="middle">
          ×{n}
        </text>
      )}
    </g>
  );
}

function QuickBook({ seat }: { seat: q.Seat }) {
  return (
    <g transform="translate(76 1144)" fontWeight="800" textAnchor="middle">
      <path
        d="M0 18Q217 -19 434 14Q655 -19 869 18V213Q630 187 434 220Q220 187 0 213Z"
        fill="#672d1b"
        stroke="#391812"
        strokeWidth="8"
      />
      {[14, 7, 0].map((y) => (
        <path
          key={y}
          d="M10 18Q217 -14 434 13Q655 -14 860 18V188Q630 159 434 196Q220 159 10 188Z"
          transform={`translate(0 ${y})`}
          fill="url(#qs-page)"
          stroke="#8c5429"
          strokeWidth="3"
        />
      ))}
      <path d="M434 13V196" stroke="#956241" strokeWidth="4" />
      <Chip chip="緑1" size={72} x={33} y={26} />
      <Chip chip="橙1" size={72} x={99} y={26} />
      <path d="M181 57h120l-23 -16m23 16l-23 16" stroke="#301e18" strokeWidth="5" fill="none" />
      <Bag x={325} y={22} size={66} />
      {q.startBag.slice(0, 7).map((chip, i) => (
        <Chip key={i} chip={chip} x={21 + 54 * i} y={105} size={55} />
      ))}
      <text x="655" y="58" fontSize="34" fill="#922921">
        {seat.shield || seat.protected ? "保護中" : `白合計 ＞ ${seat.limit}`}
      </text>
      <rect x="480" y="78" width="73" height="73" rx="8" fill="#fff9e8" stroke="#664935" strokeWidth="3" />
      <text x="516" y="132" fontSize="45" fill="#30221a">
        1
      </text>
      <path d="M476 156L560 72" stroke="#b43321" strokeWidth="9" />
      <rect
        x="588"
        y="84"
        width="60"
        height="60"
        transform="rotate(-5 618 114)"
        fill="url(#qs-page)"
        stroke="#482a17"
        strokeWidth="3"
      />
      <text x="617" y="125" fontSize="35" fill="#321817">
        点
      </text>
      <text x="686" y="125" fontSize="26" fill="#321817">
        {seat.shield || seat.protected ? "と" : "か"}
      </text>
      <ellipse cx="771" cy="114" rx="46" ry="38" fill="url(#qs-bubble)" stroke="#185533" strokeWidth="3" />
      <text x="771" y="125" fontSize="27" fill="#ffffed" stroke="#1c493a" strokeWidth="4" paintOrder="stroke">
        評価
      </text>
    </g>
  );
}

function Tubes({ seat }: { seat: q.Seat }) {
  return (
    <g>
      {[282, 855, 1420].map((x) => (
        <rect
          key={x}
          x={x}
          y="1184"
          width="48"
          height="152"
          rx="8"
          stroke="#321913"
          strokeWidth="5"
          fill="url(#qs-plank)"
        />
      ))}
      <rect x="282" y="1222" width="1188" height="30" rx="12" fill="url(#qs-plank)" />
      {q.tubeRewards.map((reward, i) => {
        const fill =
          reward === "ルビー"
            ? "#d43d53"
            : typeof reward === "number"
              ? i
                ? "#e7bc47"
                : "#83c2d1"
              : inks[q.color(reward)][1];
        return (
          <g
            key={i}
            transform={`translate(${332 + i * 90} 1159)`}
            style={{ filter: i < seat.tube ? "saturate(.45)" : undefined }}
          >
            <rect x="-37" width="74" height="160" rx="36" stroke="#315462" strokeWidth="5" fill="url(#qs-glass)" />
            <rect x="-30" y="18" width="60" height="135" rx="29" fill={fill} />
            <ellipse cy="32" rx="29" ry="7" fill={fill} stroke="#fff" strokeWidth="2" />
            <path d="M-25 38V128Q-25 138 -15 143" fill="none" stroke="#fffa" strokeWidth="4" />
            <rect x="-41" y="64" width="82" height="20" rx="6" stroke="#4a2e15" strokeWidth="3" fill="url(#qs-brass)" />
            <ellipse
              rx="40"
              ry="36"
              fill="#bce8e7"
              stroke={seat.tube + 1 === i ? "#ffdb6b" : "#33515a"}
              strokeWidth={seat.tube + 1 === i ? 9 : 4}
            />
            {seat.tube === i ? (
              <Coin seat={seat.index} kind="tube" x={-38} y={-38} size={76} />
            ) : reward === "ルビー" ? (
              <Ruby size={55} x={-27} y={-27} />
            ) : typeof reward === "string" ? (
              <Chip chip={reward} size={62} x={-31} y={-31} />
            ) : reward ? (
              <g transform="rotate(-6)">
                <rect
                  x="-23"
                  y="-22"
                  width="46"
                  height="44"
                  rx="3"
                  fill="url(#qs-page)"
                  stroke="#653510"
                  strokeWidth="3"
                />
                <text fontWeight="900" fontSize="34" fill="#513018" textAnchor="middle" y="12">
                  {reward}
                </text>
              </g>
            ) : null}
            {i < seat.tube && <path d="M-11 131l8 9 17 -21" stroke="#fff" strokeWidth="5" fill="none" />}
          </g>
        );
      })}
      {seat.tube === 12 && (
        <text x="1412" y="1300" fill="white" fontSize="25" textAnchor="middle">
          完了
        </text>
      )}
    </g>
  );
}

function Tools({ seat, tubes, canReturn }: { seat: q.Seat; tubes: boolean; canReturn: boolean }) {
  const x = tubes ? 148 : 1310;
  return (
    <>
      <Gems n={seat.rubies} tubes={tubes} />
      {tubes ? <Tubes seat={seat} /> : <QuickBook seat={seat} />}
      <g transform={tubes ? "translate(1355 827) scale(.85)" : "translate(1056 1234)"}>
        <ellipse rx="95" ry="66" fill="#362315" stroke="url(#qs-brass)" strokeWidth="12" />
        <ellipse rx="84" ry="54" stroke="#a2682e" fill="none" strokeWidth="3" />
        {!seat.tails && <Coin seat={seat.index} kind="rat" x={-47} y={-47} size={94} />}
      </g>
      <g transform={`translate(${x} 1214)`}>
        <ellipse rx={tubes ? 122 : 136} ry="93" fill="#3c3446" stroke="url(#qs-silver)" strokeWidth="17" />
        <ellipse
          rx={tubes ? 111 : 123}
          ry="82"
          fill="none"
          stroke={canReturn ? "#ffda76" : "#fffaec"}
          strokeWidth={canReturn ? 7 : 3}
        />
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            d="M-11 94q1 -12 11 -5q10 7 11 -5"
            transform={`rotate(${i * 22.5})`}
            stroke="#fff4d8"
            strokeWidth="3"
            fill="none"
          />
        ))}
        <Bottle x={-80} y={-174} size={160} full={seat.bottle} />
        <text textAnchor="middle" y="75" fill="#fff6d7" fontSize="28" fontWeight="800">
          {seat.bottle ? "満杯" : "空"}
        </text>
      </g>
    </>
  );
}

function flight(x: number, y: number): CSSProperties {
  return { "--qs-x": 750 - x + "px", "--qs-y": 1360 - y + "px" } as CSSProperties;
}

export function Pot({
  seat,
  tubes,
  numbers = false,
  compact = false,
  canReturn = false,
  preview,
  feedback,
}: {
  seat: q.Seat;
  tubes: boolean;
  numbers?: boolean;
  compact?: boolean;
  canReturn?: boolean;
  preview?: q.Placement;
  feedback?: Feedback | null;
}) {
  const last = q.end(seat);
  const target = (preview?.pos ?? last) + 1;
  const [x, y] = center(target, tubes);
  const [dx, dy] = center(seat.drop, tubes);
  const [rx, ry] = center(seat.origin, tubes);
  const [wx, wy] = center(feedback?.returned?.pos ?? 0, tubes);
  const numbered = numbers ? new Set([seat.drop, seat.origin, ...seat.pot.map((t) => t.pos)]) : null;
  const collision = seat.pot.some((t) => t.pos === seat.drop) || (!!seat.tails && seat.drop === seat.origin);
  const conflict = seat.drop === target;
  return (
    <svg
      className="qs-pot"
      viewBox="0 0 1500 1380"
      role="img"
      aria-label={`${q.seatLetter(seat.index)}席の鍋　白合計${seat.white}・上限${seat.limit}・末尾${last}・判定${target}`}
    >
      <g className={feedback?.burst ? "qs-burst" : ""}>
        <Copper seat={seat.index} tubes={tubes} />
      </g>
      <Foams numbers={numbers} tubes={tubes} />
      <Tools seat={seat} tubes={tubes} canReturn={canReturn} />
      {seat.tails > 0 && (
        <Coin
          seat={seat.index}
          kind="rat"
          x={rx + (collision && seat.drop === seat.origin ? 8 : -50)}
          y={ry + (collision && seat.drop === seat.origin ? 5 : -50)}
          size={collision && seat.drop === seat.origin ? 38 : 100}
        />
      )}
      {seat.pot.map(({ chip, pos, returned }) => {
        const [cx, cy] = center(pos, tubes);
        const landing = feedback?.placed?.pos === pos;
        const burst =
          seat.stopped === "バースト" && seat.pot.filter((t) => q.color(t.chip) === "白").at(-1)?.pos === pos;
        return (
          <g key={pos} transform={`translate(${cx} ${cy})`} data-position={pos} opacity={returned ? 0.68 : 1}>
            <title>
              {q.chipName(chip)}・位置{pos}
              {returned && "（返納済み）"}
            </title>
            <g
              className={landing ? (feedback.drawn ? "qs-fly" : "qs-land") : ""}
              style={landing ? flight(cx, cy) : undefined}
            >
              <Chip x={-49} y={-49} size={98} chip={chip} compact={compact} />
            </g>
            {pos === last && <circle r="51" stroke="#fffae4" fill="none" strokeWidth="3" />}
            {burst && <path d="M-9 -54L4 -12L-14 3L10 11L-4 53" stroke="#be2918" strokeWidth="8" fill="none" />}
          </g>
        );
      })}
      {conflict ? (
        <g>
          <path d={`M${dx} ${dy + 48}v64`} stroke="#361e11" strokeWidth="4" />
          <text
            x={dx}
            y={dy + 137}
            fontWeight="800"
            fontSize="35"
            textAnchor="middle"
            stroke="#321b11"
            strokeWidth="6"
            paintOrder="stroke"
            fill="white"
          >
            雫 #{seat.drop}
          </text>
        </g>
      ) : (
        <Coin
          seat={seat.index}
          kind="drop"
          size={collision ? 38 : 100}
          x={dx + (collision ? -46 : -50)}
          y={dy + (collision ? 5 : -50)}
        />
      )}
      {preview && (
        <g transform={`translate(${center(preview.pos, tubes).join(" ")})`}>
          <g opacity=".8">
            <Chip chip={preview.chip} size={98} x={-49} y={-49} />
          </g>
          <circle r="51" stroke="white" strokeDasharray="12 8" strokeWidth="5" fill="none" />
          <path d="M24 -30l11 13 25 -31" stroke="white" strokeWidth="9" fill="none" />
        </g>
      )}
      {feedback?.returned && (
        <g transform={`translate(${wx} ${wy})`}>
          <g key={feedback.key} className="qs-return" style={flight(wx, wy)}>
            <Chip x={-49} y={-49} size={98} chip={feedback.returned.chip} compact={compact} />
          </g>
        </g>
      )}
      {numbered &&
        [...numbered].map((pos) => {
          const [cx, cy] = center(pos, tubes);
          return (
            <g key={pos} transform={`translate(${cx} ${cy - 30})`} data-number={pos}>
              <rect x="-41" y="-21" width="82" height="38" rx="12" fill="#143a2e" stroke="#ffedbc" strokeWidth="3" />
              <text y="10" textAnchor="middle" fontWeight="900" fontSize="32" fill="#fff9df">
                #{pos}
              </text>
            </g>
          );
        })}
      <g transform={`translate(${x} ${y})`} data-judgment={target}>
        <circle r="54" fill="none" stroke="#5f3b1a" strokeWidth="6" />
        <circle r="54" fill="none" stroke="#ffdc77" strokeWidth="4" />
        <path d="M0 46L-12 64H12Z" fill="#ffda6c" stroke="#7c4119" strokeWidth="2" />
      </g>
    </svg>
  );
}
