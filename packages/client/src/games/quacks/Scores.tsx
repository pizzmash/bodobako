import { quacks as q } from "@bodobako/shared";
import { useLayoutEffect, useRef } from "react";
import { Chip } from "./Ingredients";
import { Coin, Ruby, seatColors } from "./Pieces";
import { stage, type View } from "./rules";

export function Die({ face, size = 66 }: { face: q.Face; size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={face === "橙1" ? "オレンジ1" : face}>
      <path d="M5 22L20 5H110L118 13V100L102 117Z" fill="#fffef5" stroke="#725747" strokeWidth="3" />
      <path d="M103 20L117 12V100L103 115Z" fill="#c7b394" stroke="#725747" strokeWidth="2" />
      <rect x="3" y="15" width="100" height="100" rx="15" fill="#fff9e8" stroke="#725747" strokeWidth="3" />
      {face === "ルビー" ? (
        <Ruby x={21} y={33} size={64} />
      ) : face === "雫" ? (
        <g color="#342c29">
          <use href="#qs-drop" transform="translate(-6 22) scale(.8)" />
          <path d="M44 65h44l-14 -14m14 14l-14 14" stroke="#342c29" strokeWidth="5" fill="none" />
        </g>
      ) : face === "橙1" ? (
        <use href="#qs-illustration-橙" transform="translate(4 8) scale(1.26)" />
      ) : (
        <>
          <rect x="27" y="37" width="52" height="56" rx="3" stroke="#342c29" strokeWidth="4" fill="none" />
          <text x="53" y="81" fontWeight="900" textAnchor="middle" fontSize="46" fill="#342c29">
            {face[0]}
          </text>
        </>
      )}
    </svg>
  );
}

function location(n: number) {
  if (n <= 12) return [n !== 1 && n % 2 ? 118 : 70, 930 - ((n - 1) * 860) / 11];
  if (n <= 26) return [70 + 90 * (n - 12), 70];
  if (n <= 36) return [n % 2 ? 1282 : 1330, 70 + ((n - 26) * 860) / 11];
  return [1330 - 90 * (n - 37), 930];
}

function scorePosition(score: number, seat: number) {
  return score ? location(score - q.seal(score)) : [224 + (seat % 2) * 120, seat < 2 ? 703 : 825];
}

function ScoreToken({ p, seats, animate }: { p: q.Seat; seats: q.Seat[]; animate: boolean }) {
  const token = useRef<SVGGElement>(null);
  const previous = useRef({ score: p.score, animate });
  const [x, y] = scorePosition(p.score, p.index);
  const together = p.score ? seats.filter((t) => t.score - q.seal(t.score) === p.score - q.seal(p.score)) : [p];
  const j = together.indexOf(p);
  const size = !p.score ? 72 : together.length > 2 ? 34 : together.length === 2 ? 37 : 65;
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { score: p.score, animate };
    const n = Math.abs(old.score - p.score);
    if (
      !animate ||
      !old.animate ||
      !n ||
      !token.current?.animate ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    // 50から次の周の1に進むときも、途中のマスを順に通る。
    const path = Array.from({ length: n + 1 }, (_, i) => {
      const [u, v] = scorePosition(old.score + i * Math.sign(p.score - old.score), p.index);
      return { transform: `translate(${u - x}px,${v - y}px)` };
    });
    const movement = token.current.animate(path, { duration: Math.min(n * 60, 360) });
    return () => movement.cancel();
  }, [animate, p.index, p.score, x, y]);
  return (
    <g transform={`translate(${x} ${y})`}>
      <g ref={token}>
        <Coin
          seat={p.index}
          size={size}
          x={(together.length === 1 ? 0 : j % 2 ? 17 : -17) - size / 2}
          y={(together.length <= 2 ? 0 : j > 1 ? 17 : -17) - size / 2}
        />
      </g>
    </g>
  );
}

function Ladder({ seats, animate }: { seats: q.Seat[]; animate: boolean }) {
  return (
    <>
      {Array.from({ length: 50 }, (_, i) => {
        const n = i + 1;
        const [x, y] = location(n);
        const big = n % 5 === 0;
        return (
          <g key={n} transform={`translate(${x} ${y})`}>
            <rect x="-43" y="-37" width="86" height="74" rx="6" fill="url(#qs-page)" stroke="#592e14" strokeWidth="3" />
            <text
              y={big ? 16 : 12}
              fontSize={big ? 44 : 34}
              fill={big ? "#ffd87a" : "#281713"}
              stroke="#5e3117"
              strokeWidth={big ? 5 : 0}
              paintOrder="stroke"
            >
              {n}
            </text>
          </g>
        );
      })}
      {q.boundaries.map((n) => {
        const [x, y] = location(n);
        const [u, v] = location(n + 1);
        const angle = n < 12 ? -90 : n < 26 ? 0 : n < 37 ? 90 : 180;
        return (
          <g key={n} transform={`translate(${(x + u) / 2} ${(y + v) / 2}) rotate(${angle})`}>
            <path d="M0 -12C-18 -4 18 19 0 27Q-6 35 3 53" stroke="#5d371c" strokeWidth="12" fill="none" />
            <path d="M0 -12C-18 -4 18 19 0 27Q-6 35 3 53" stroke="#fff0cc" strokeWidth="7" fill="none" />
            <use href="#qs-rat" color="#804721" transform="translate(-17 38) scale(.5)" />
          </g>
        );
      })}
      {[0, 1, 2, 3].map((i) => {
        const p = seats[i];
        const [bg, , paint] = seatColors[i];
        return (
          <g key={i} transform={`translate(${scorePosition(0, i).join(" ")})`}>
            <rect
              x="-58"
              y="-58"
              width="116"
              height="116"
              rx="10"
              fill={p ? "url(#qs-page)" : "#2a180d"}
              stroke="#462518"
              strokeWidth="3"
            />
            {p && (
              <>
                <path d="M-12 -56V56M12 -56V56" stroke={bg} strokeWidth="9" />
                <circle r="37" fill={bg} stroke={seatColors[i][1]} strokeWidth="7" />
                {p.score > 0 && (
                  <text y="11" fontSize="31" fill={paint}>
                    {q.seal(p.score)}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}
      {seats.map((p) => (
        <ScoreToken key={p.id} p={p} seats={seats} animate={animate} />
      ))}
    </>
  );
}

function Lamp({ round, current }: { round: number; current: boolean }) {
  const y = round % 2 ? 316 : 494;
  return (
    <g transform={`translate(${358 + 94 * (round - 1)} ${y})`}>
      <path d={`M0 ${113 - y}V-42`} stroke="#462f24" strokeWidth="5" />
      {Array.from({ length: Math.floor((y - 154) / 37) }, (_, i) => (
        <ellipse key={i} cy={130 - y + 37 * i} rx="7" ry="18" fill="none" stroke="#513d30" strokeWidth="4" />
      ))}
      <path d="M-56 0A56 49 0 0 1 56 0Z" fill="url(#qs-brass)" stroke="#51331f" strokeWidth="3" />
      <ellipse rx="56" ry="12" fill="url(#qs-brass)" stroke="#563017" strokeWidth="3" />
      <circle cy="-52" r="28" fill="url(#qs-page)" stroke="#422412" strokeWidth="3" />
      <text y="-40" fontSize="36">
        {round}
      </text>
      {current && <use href="#qs-flame" x={-27} y={-158} />}
      {round === 2 || round === 3 || round === 6 ? (
        <Chip chip={round === 2 ? "黄1" : round === 3 ? "紫1" : "白1"} size={70} x={-35} y={17} />
      ) : null}
      {round === 9 && (
        <g transform="translate(46 28)">
          <rect x="-80" width="160" height="122" rx="10" fill="url(#qs-page)" stroke="#54321c" strokeWidth="3" />
          <text y="45" fontSize="28">
            5 → 1点
          </text>
          <Ruby x={-74} y={68} size={28} />
          <text x="15" y="90" fontSize="26">
            2 → 1点
          </text>
        </g>
      )}
    </g>
  );
}

export function ScoreBoard({ view, animate = false }: { view: View; animate?: boolean }) {
  const current = stage(view.board.phase);
  return (
    <svg
      viewBox="0 0 1400 1000"
      className="qs-scores"
      fontWeight="900"
      textAnchor="middle"
      fill="#2b1a15"
      role="img"
      aria-label="得点表とラウンド表"
    >
      <linearGradient id="qs-sky" x2="0" y2="1">
        <stop stopColor="#69aac4" />
        <stop offset="1" stopColor="#f8dfb5" />
      </linearGradient>
      <rect x="4" y="4" width="1392" height="992" rx="28" fill="url(#qs-plank)" stroke="#2d190e" strokeWidth="8" />
      <rect x="28" y="28" width="1344" height="504" fill="url(#qs-sky)" />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`translate(${28 + i * 168} 530)`}>
          <ellipse cy={-210 - (i % 3) * 28} rx="80" ry="26" fill="#fff9df" opacity=".42" />
          <path
            d="M0 -81L28 -143H140L168 -81V-15Q90 27 0 -15Z"
            fill={i % 2 ? "#ca785c" : "#f1d4ae"}
            stroke="#885435"
            strokeWidth="2"
            opacity=".53"
          />
        </g>
      ))}
      {[520, 640, 760, 880].map((y) => (
        <rect key={y} x="28" y={y} width="1344" height="116" rx="7" fill="url(#qs-plank)" />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <Lamp key={i} round={i + 1} current={view.board.round === i + 1} />
      ))}
      {["A", "B", "C", "D", "E", "F"].map((letter, i) => {
        const height = i === 1 || i === 5 ? 250 : 176;
        return (
          <g key={i} transform={`translate(${482 + 136 * i} 610)`}>
            <path
              d={`M-59 0H59V${height}L0 ${height - 24}L-59 ${height}Z`}
              fill="url(#qs-page)"
              stroke={current === i ? "#ffce4a" : "#69351e"}
              strokeWidth={current === i ? 8 : 3}
            />
            <path d="M-65 0H65" stroke="url(#qs-brass)" strokeWidth="13" />
            <text y="46" fontSize="38">
              {letter}
            </text>
            {current >= i && (
              <text y="-14" fill="#ffdd82" fontSize="40">
                {current === i ? "▼" : "✓"}
              </text>
            )}
            {i === 0 && (
              <g transform="translate(-38 58)">
                <Die size={76} face="1点" />
              </g>
            )}
            {i === 1 &&
              (["黒1", "緑1", "紫1"] as const).map((chip, k) => (
                <Chip key={chip} size={61} x={-31} y={53 + k * 55} chip={chip} />
              ))}
            {i === 2 && <Ruby x={-35} y={61} size={70} />}
            {(i === 3 || i === 4) && (
              <text y="111" fontSize="31">
                {i === 3 ? "勝利点" : "評価"}
              </text>
            )}
            {i === 5 && (
              <>
                <Ruby x={-52} y={62} size={52} />
                <Ruby y={62} size={52} />
                <text y="151" fontSize="37">
                  ↓
                </text>
                <use href="#qs-drop" x={-50} y={139} color="#332114" />
              </>
            )}
          </g>
        );
      })}
      <Ladder seats={view.seats} animate={animate} />
    </svg>
  );
}
