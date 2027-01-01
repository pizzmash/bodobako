import { useId } from "react";

const paint = {
  blue: ["#79c8ff", "#2472e2", "#133b8f"],
  red: ["#ffab88", "#f44c34", "#a2241a"],
  hidden: ["#fffef8", "#f5eddb", "#bcac97"],
};

export function Spirit({ color }: { color: "blue" | "red" | null }) {
  const id = useId();
  const [light, mid, shade] = paint[color ?? "hidden"];
  return (
    <svg className="gei-spirit" viewBox="0 0 80 80" aria-hidden>
      <defs>
        <radialGradient id={id} cx=".34" cy=".23" r=".78">
          <stop stopColor={light} />
          <stop offset=".59" stopColor={mid} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
      </defs>
      <path fill={`url(#${id})`} stroke={shade} strokeWidth="1.2"
        d="M40 5C20 5 14 21 10 40L6 59C4 73 19 79 29 71C34 78 46 78 51 71C62 79 76 73 74 59L70 40C66 21 60 5 40 5Z" />
      <path d="M17 32Q24 8 42 10" stroke="#fff" strokeOpacity=".36" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      {[29, 51].map(x => <ellipse key={x} cx={x} cy="34" rx="4.7" ry="7" fill="#191b22" />)}
    </svg>
  );
}
