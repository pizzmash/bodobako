import { useEffect, useState } from "react";
import { Z } from "../../styles/tokens";

function NoodleBowl() {
  return (
    <svg className="sr-noodle-bowl" viewBox="0 0 160 136" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g className="sr-steam" stroke="#fff6d9" strokeWidth="5">
        <path d="M50 40C40 30 57 27 48 17M72 36C59 23 82 20 69 5M93 39C83 29 99 25 92 16" />
      </g>

      <g stroke="#601e19" strokeWidth="4">
        {/* 箸と海苔 */}
        <path fill="#ffca65" d="M85 75L130 10Q134 6 138 14L90 79ZM94 78L150 27Q155 25 156 33L99 83Z" />
        <path fill="#28534b" d="M28 78L18 44L47 37L56 73ZM45 74L42 41L69 40L70 76Z" />

        {/* 麺と具材 */}
        <ellipse cx="80" cy="73" rx="67" ry="17" fill="#fff3d3" />
        <path fill="#ffb63e" d="M22 75Q44 61 66 64Q88 37 109 61Q127 60 138 75Z" />
        <path stroke="#fff0a1" strokeWidth="4" d="M59 72Q78 45 103 69M75 72Q88 60 99 72" />
        <ellipse cx="52" cy="63" rx="21" ry="16" transform="rotate(-25 52 63)" fill="#fff8de" />
        <circle cx="53" cy="64" r="9" fill="#ff9926" stroke="none" />
        <path fill="#6faf56" d="M99 73Q84 62 95 55Q104 49 110 61Q123 50 128 61Q133 72 119 76Z" />

        {/* 丼の高台、胴、雷紋の帯 */}
        <path fill="#ffcf88" d="M57 115H103V127Q80 133 57 127Z" />
        <path fill="#fff4d4" d="M15 74Q80 85 145 74C134 135 26 135 15 74Z" />
        <path fill="#f8ce89" stroke="none" d="M130 84Q125 110 73 117Q127 118 141 84Z" />
        <path fill="#c52f25" d="M13 70Q80 79 147 70L143 88Q80 100 17 88Z" />
        <path stroke="#ffe29a" strokeWidth="3" d="M25 81L38 82L37 86L46 87L47 79L56 80L55 86L64 87L65 81H74V88H86V81H95L96 87L105 86L104 80L113 79L114 87L123 86L122 82L135 81" />
      </g>
    </svg>
  );
}

export function OrderStartCountdown({ onComplete }: { onComplete: () => void }) {
  const [remaining, setRemaining] = useState(3);
  const opening = remaining === 0;
  // 演出を短縮する端末でも全員同じタイミングで開始する。
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (opening) onComplete();
      else setRemaining(remaining - 1);
    }, opening ? 1800 : 1100);
    return () => window.clearTimeout(timer);
  }, [remaining, opening, onComplete]);

  return (
    <div className="sr-countdown" data-opening={opening} style={{ zIndex: Z.srCountdown }} role="status" aria-atomic="true">
      <div className="sr-countdown-sign">
        <div className="sr-countdown-panel">
          {opening && (
            <svg className="sr-sign-trim" viewBox="0 0 100 34" aria-hidden="true" fill="none" stroke="#ffce71" strokeWidth=".4">
              <path d="M10 2H90V8H98V26H90V32H10V26H2V8H10ZM2 6V2H8V6H5V4M98 6V2H92V6H95V4M2 28V32H8V28H5V30M98 28V32H92V28H95V30" />
            </svg>
          )}
          <NoodleBowl />
          {opening ? (
            <strong className="sr-impact-text">注文開始</strong>
          ) : (
            <strong key={remaining} className="sr-countdown-number">{remaining}</strong>
          )}
        </div>
      </div>
    </div>
  );
}
