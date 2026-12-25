import { TOPIC_LIST } from "@bodobako/shared";
import { ArrowLeft, ArrowRight, Check, Library, Search } from "lucide-react";
import { useState } from "react";
import { DeskHeader, Instructions, PencilPal } from "./Stationery";

// お題のシール。ラベルは一覧と同じお題から選ぶ。
const stickers = {
  動物: (
    <>
      <path fill="#ffba59" d="M6 32 7 8l13 8q8-2 16 0L49 8l1 24q0 14-22 14T6 32Z"/>
      <path fill="#ff9080" stroke="none" d="m11 16 6 4-6 4Zm34 0-6 4 6 4Z"/>
      <path d="M24 16v5m8-5v5m-13 6v3m18-3v3m-14 5q3 4 5-1 2 5 5 1M3 32l9 2m-8 6 8-2m41-6-9 2m8 6-8-2"/>
    </>
  ),
  食べ物: (
    <>
      <path fill="white" d="M5 33 20 12q8-10 16 0l15 21q7 14-8 14H13Q-2 47 5 33Z"/>
      <path d="M19 47V31h18v16Z" fill="#38566a" />
      <path d="m18 23 2-2m9-5 2 1m10 13 2 2" stroke="#e1ac74"/>
    </>
  ),
  飲みもの: (
    <>
      <path d="M15 18h29l-4 33H19Z" fill="#7dddc8"/>
      <path d="m25 33 3-21 12-8" stroke="#e74d3c" strokeWidth="4"/>
      <circle fill="#ffde54" cx="14" cy="17" r="10"/>
      <path d="M14 10v14m-7-7h14" stroke="white"/>
      <path d="M16 28q6-6 14 0t13 0l-3 23H19Z" fill="#61bfe7"/>
      <path d="M22 34l1 10" stroke="white"/>
    </>
  ),
  スポーツ: (
    <>
      <circle cx="28" cy="28" r="23" fill="#ff8557"/>
      <path d="M12 12q13 1 22 11t11 21M12 44l32-32M5 24q15 6 20 26M30 5q-1 21 21 23"/>
      <path d="M11 19q4-7 11-9" stroke="#ffdd89"/>
    </>
  ),
  のりもの: (
    <>
      <path fill="#57c3db" d="m5 30 4-2 7-14q1-3 6-3h11q5 0 7 4l5 12 6 3v13H5Z"/>
      <path fill="white" d="m15 26 5-11h15l5 11Zm12 0V15"/>
      <circle cx="16" cy="43" r="6" fill="#68839a"/><circle cx="40" cy="43" r="6" fill="#68839a"/>
      <path d="M45 33h4" stroke="#fff7a3" strokeWidth="4"/>
    </>
  ),
  楽器: (
    <>
      <path fill="#fb7a8b" d="M18 14 47 6v30c0 10-16 11-16 3q0-8 11-8V18l-19 5v19c0 10-16 11-16 3q0-8 11-8Z"/>
      <path d="M6 16h7m-3-4v8m21 26h6m-3-3v6"/>
    </>
  ),
  文房具: (
    <g transform="rotate(36 28 28)">
      <rect x="10" y="9" height="42" width="14" rx="2" fill="#ffd34f"/>
      <path d="M10 17h6m-6 8h8m-8 8h6m-6 8h8"/>
      <path fill="#ff7668" d="M29 38V7q0-3 3-3h9q3 0 3 3v31l-8 13Z"/>
      <path d="m29 38 7 13 8-13Z" fill="#ffe4bc"/>
      <path stroke="#ffea98" d="M35 10v21"/>
    </g>
  ),
  夏といえば: (
    <>
      <path d="M4 20a24 24 0 0 0 48 0Z" fill="#82d986"/>
      <path d="M10 20a18 18 0 0 0 36 0Z" fill="#ff7565"/>
      <path d="m20 26-1 2m9 2v2m8-6 1 2m7-18v5m-3-3h6M13 7v7m-4-4h8"/>
    </>
  ),
};
const featured = TOPIC_LIST.filter((topic): topic is keyof typeof stickers => Object.hasOwn(stickers, topic));

interface TopicProps {
  selector?: string;
  onChoose: (topic: string) => void;
}

export function TopicSelect({ selector, onChoose }: TopicProps) {
  const [all, setAll] = useState(false);
  const [custom, setCustom] = useState("");
  const [query, setQuery] = useState("");
  const choices = TOPIC_LIST.filter(topic => topic.includes(query.trim()));

  return (
    <div className="ab-start">
      <DeskHeader topic={null} />
      <section className="ab-notebook">
        <div className="ab-prompt">
          <PencilPal />
          <h3>{selector ? <><span className="block truncate" title={selector}>{selector}</span>がお題を選んでいます</> : "お題を選んでください"}</h3>
        </div>
        {selector ? <Instructions /> : (
          <>
            <div className="ab-catalog">
              <button className="ab-more" aria-expanded={all} onClick={() => setAll(!all)}>
                {all ? <><ArrowLeft size={17} />おすすめに戻る</> :
                  <><Library size={18} />すべてのお題（{TOPIC_LIST.length}）<ArrowRight size={17} /></>}
              </button>
              {all && (
                <label className="ab-search">
                  <Search size={16} />
                  <input aria-label="お題を検索" type="search" placeholder="お題を検索" value={query} onChange={e => setQuery(e.target.value)} />
                </label>
              )}
            </div>
            {all ? (
              <div className="ab-topics ab-list" key="all">
                {choices.map(topic => <button key={topic} className="ab-topic-btn" onClick={() => onChoose(topic)}>{topic}</button>)}
                {!choices.length && <p className="col-span-full py-3 text-center">該当なし。下の自由入力も使えます。</p>}
              </div>
            ) : (
              <div className="ab-topics ab-featured" key="featured">
                {featured.map(topic => (
                  <button key={topic} className="ab-topic-btn" onClick={() => onChoose(topic)}>
                    <svg aria-hidden viewBox="0 0 56 56" stroke="currentColor" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round">{stickers[topic]}</svg>
                    {topic}
                  </button>
                ))}
              </div>
            )}
            <form className="ab-custom" onSubmit={e => {
              e.preventDefault();
              if (custom.trim()) onChoose(custom.trim());
            }}>
              <input aria-label="自由にお題を入力" placeholder="自由入力..." value={custom} onChange={e => setCustom(e.target.value)} />
              <button className="ab-go" disabled={!custom.trim()}><Check size={18} />決定</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
