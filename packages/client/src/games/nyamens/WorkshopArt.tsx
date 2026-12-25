import type { NyaEventCard, NyaRole } from "@bodobako/shared";
import { PawPrint } from "lucide-react";

/** 役職カードの肖像。作業台で案内する猫は全席で同じ整備士。 */
export function WorkshopCat({ role = "nyamens" }: { role?: NyaRole }) {
  const spy = role === "assassin";
  const fur = spy ? "#525571" : "#ffb34b";
  const cheeks = spy ? "#8787a0" : "#fff0c8";
  const trim = spy ? "#e86755" : "#14857e";
  return (
    <svg className="nya-cat" viewBox="0 0 250 213" aria-hidden fill="none" stroke="#2c2935" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="126" cy="200" rx="91" ry="7" fill="#2c2935" stroke="none" opacity=".2" />
      <g transform="rotate(-5 125 103)">
        {/* しっぽと作業着 */}
        <path d="M176 184q49 0 48-39c-1-18 22-18 20 5-3 38-34 55-69 47Z" fill={fur}/>
        <path d="m220 165 14 9m-29 3 11 11" opacity=".5" strokeWidth="7"/>
        <path d="M54 192q5-61 72-61t71 61Z" fill={spy ? "#363449" : "#238f89"}/>
        <path d="m102 152 22 33 23-33" fill={cheeks}/>
        <path d="m77 151 19 8-7 13 26 19m56-39-15 7 7 13-26 19" stroke="#ffdc87" strokeWidth="3"/>
        {/* 猫耳とほお */}
        <path d="M52 85 44 21q-1-11 10-7l51 26q23-6 46 1l45-25q11-6 10 6l-7 64q16 30 3 46l8 3-17 9q-20 19-69 20t-66-21l-19-10 11-2q-14-19 2-46Z" fill={fur}/>
        <path d="m61 65-6-36 34 19Zm107-15 27-19-5 33Z" fill="#ef8779" strokeWidth="3" />
        <path d="M49 118q14-3 33 5 20 2 33-15 11-10 22 1 17 14 31 12t35-2q0 8-7 14l6 1-13 7q-18 19-66 19-43 0-63-19l-13-7 7-2Z" fill={cheeks} stroke="none"/>
        <path d="m52 94 10 6M55 110l10 2m132-14-11 3m9 9-10 2" stroke={spy ? "#323348" : "#db7539"} strokeWidth="6"/>
        {spy ? (
          <>
            {/* 面と赤いスカーフ */}
            <path d="m66 75 49-11h34l39 10 17 8-8 28-42 9-30-14-28 15-44-11-8-27Z" fill="#2c2935"/>
            <path d="m67 86 40 9q-6 13-19 11-15-2-21-20Zm116 0-40 9q6 13 19 11 15-2 21-20Z" fill="#ffe48c" stroke="none"/>
            <path d="m89 93 1 9m70-9 1 9M66 63l36 11m78-10-30 11" strokeWidth="6"/>
            <path d="M175 161q48 24 62 6l-9-7 8-19q-48 4-61 20Z" fill="#c43e4a"/>
            <path d="M69 146q55 18 110 0l9 11q-43 34-70 28-32-10-56-25Z" fill={trim}/>
            <path d="m87 159 39 12 32-11" stroke="#ffab6b"/>
          </>
        ) : (
          <>
            {/* ゴーグル */}
            <path d="M39 75q54-40 102-31 40 4 70 33l-3 12q-76-40-167-1Z" fill="#815337"/>
            <rect x="67" y="28" width="117" height="39" rx="17" fill={trim}/>
            {[96,155].map(x => (
              <g transform={"translate(" + x + " 46)"} key={x}>
                <circle r="28" fill="#ffc85a"/>
                <circle r="20" fill="#246376"/>
                <path d="M-13 10Q6 12 12-13q12 20-8 29-11 2-17-6Z" fill="#123e56" stroke="none"/>
                <path d="M-13-1q2-11 12-12m-7 16 5-5" stroke="#a6f3ed" strokeWidth="5"/>
              </g>
            ))}
            <path d="M73 82q7-6 15-3m78 1 10 4" strokeWidth="4"/>
            {[87,163].map(x => (
              <g transform={"translate(" + x + " 100)"} key={x}>
                <ellipse rx="10" ry="14" fill="#2c2935"/>
                <circle cy="-6" cx="-3" r="4" fill="#fffef6" stroke="none"/>
                <circle cy="6" cx="3" r="2.5" fill="#ffc75d" stroke="none"/>
              </g>
            ))}
            <path d="M67 121h12m92 0h12" stroke="#ff8674" strokeWidth="9"/>
            <path d="m112 129 13 15 12-15" fill="#e16a57"/>
            <path d="m102 160 27 14 19-14-7 24-14-5-13 5Z" fill="#f37948"/>
          </>
        )}
        <path d="M119 115q7-3 13 0l-7 6Z" fill="#4a2b30" strokeWidth="3"/>
        <path d="M107 126q7 9 18-3 9 11 18 1M34 118l23 7m-26 6 24 1m162-15-24 8m26 6-24 1" strokeWidth="3.5"/>
      </g>
      {spy ? (
        <g transform="rotate(16 48 158)">
          <path d="M42 189 18 93l24 19 13 73Z" fill="#d7ece8"/>
          <path d="m40 164 13 32" strokeWidth="12"/>
          <path d="m21 167 39-15" strokeWidth="9" stroke="#2c2935"/>
          <path d="m21 167 39-15" stroke="#ffd26c"/>
        </g>
      ) : (
        <g transform="rotate(-26 41 149)">
          <path d="M31 194v-61q-24-17-3-39v20l13 6 12-6V94q20 18-3 39v61q-7 12-19 0Z" fill="#a5c0c7"/>
          <path d="M38 139v32" stroke="white" strokeWidth="4"/>
          <circle cx="41" cy="188" r="4" fill="#455064" strokeWidth="2"/>
        </g>
      )}
      <path d="M45 169q13-12 28-2 20 13 1 30-15 8-26-2-11-1-9-12-3-11 6-14Z" fill={cheeks}/>
      <path d="M48 180q-5-4-3-10m8 20q-5-1-6-5" strokeWidth="3"/>
      <path d="M154 191q3-23 26-23t27 23q1 8-12 8h-32q-11-1-9-8Z" fill={cheeks}/>
      <path d="M171 198v-8m17 8v-8"/>
      <path d="M8 58q12-1 13-13 1 12 12 13-11 1-12 14Q20 59 8 58Zm196 41q14-1 15-17 1 16 16 17-15 0-16 17-1-17-15-17Z" fill="#ffdb61" strokeWidth="3"/>
    </svg>
  );
}

export function EventBadge({ event }: { event: NyaEventCard }) {
  const bear = event === "shirokuma";
  return (
    <svg className="nya-event-art" viewBox="0 0 72 70" aria-hidden stroke="#2c2935" strokeWidth="3.5" strokeLinejoin="round" fill="#fff9dd">
      {event === "tuning" ? (
        <g transform="rotate(28 36 36)">
          <path d="M28 64V37Q8 22 24 5v16l12 6 12-6V5q16 17-4 32v27Z" fill="#8fc7cf"/>
          <circle cx="36" cy="53" r="4" fill="#ffb753"/>
        </g>
      ) : (
        <>
          {bear ? <><circle cx="14" cy="17" r="10"/><circle cx="58" cy="17" r="10"/></> :
            <path d="M9 32 6 4l23 13h14L66 4l-4 28Z" fill="#8992aa"/>}
          <path d="M6 40Q9 12 36 12t30 28q2 21-30 24Q3 60 6 40Z" fill={bear ? "#eff7ff" : "#788497"}/>
          <path d="M16 43q7 0 20-10 11 9 20 10-1 16-20 17t-20-17Z" stroke="none"/>
          <path d="M31 42q5-4 10 0l-5 5Z" fill="#2c2935"/>
          <path d="M22 31v4m28-4v4" strokeWidth="5" strokeLinecap="round"/>
          {!bear && <path d="m17 23 11 4m27-4-11 4"/>}
        </>
      )}
    </svg>
  );
}

export function Sign() {
  return <h2 className="nya-sign"><PawPrint size={26} aria-hidden />ニャーメンズ</h2>;
}
