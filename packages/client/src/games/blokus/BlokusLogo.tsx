import { BLOKUS_COLORS } from "./constants";

/** 4色のピースを組んだ、正方形と三角形の目印。 */
export function BlokusLogo({ trigon }: { trigon: boolean }) {
  return (
    <h1 className="blk-logo flex shrink-0 select-none items-center" aria-label={trigon ? "ブロックストライゴン" : "ブロックス"}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        {trigon ? (
          <>
            <path fill={BLOKUS_COLORS[0].fill} d="M16 2 9 14.5h14Z" />
            <path fill={BLOKUS_COLORS[1].fill} d="M8 16 1 28.5h14Z" />
            <path fill={BLOKUS_COLORS[2].fill} d="M16 28.5 9 16h14Z" />
            <path fill={BLOKUS_COLORS[3].fill} d="M24 16 17 28.5h14Z" />
          </>
        ) : BLOKUS_COLORS.map(({ fill }, i) => (
          <path key={fill} fill={fill} transform={`rotate(${i * 90} 16 16)`}
            d="M4 1h11a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H8v6a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4a3 3 0 0 1 3-3Z" />
        ))}
      </svg>
      Blokus{trigon && <span>Trigon</span>}
    </h1>
  );
}
