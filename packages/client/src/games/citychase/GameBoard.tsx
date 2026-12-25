import { citychaseDefinition, MAX_ROUNDS, type CitychasePlayerView, type Player } from "@bodobako/shared";
import { CircleHelp, Crosshair, Footprints, Plus, Radio, Search, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { GameDialog } from "../../components/ui/GameDialog";
import { useMediaQuery } from "../../hooks/useBreakpoint";
import { useCompactGame } from "../../hooks/useCompactGame";
import { BoardGrid, coordinates, type MapMove } from "./BoardGrid";
import { PlayerPanel } from "./PlayerPanel";
import { CityTitle } from "./RoleSelect";

interface GameBoardProps {
  state: CitychasePlayerView;
  playerId: string;
  players: Player[];
  onMove: (move: MapMove) => void;
  result: ReactNode;
}

function Guide() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="cc-help" aria-label="シティチェイスの遊び方" onClick={() => setOpen(true)}><CircleHelp size={21} /></button>
      {open && (
        <GameDialog title="シティチェイスの遊び方" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-sm leading-relaxed text-slate-700">
            <p><b className="block text-sky-800">警察 · ヘリを3機配置</b>
              毎ラウンド、各機は隣の交差点へ移動するか、周りのビル4棟のうち1棟を捜索します。犯人のいるビルを捜索すれば勝利です。</p>
            <p><b className="block text-rose-700">犯人 · ビルに潜伏</b>
              警察が動いたら、上下左右の未訪問のビルへ移動します。途中で動けなくなると負け。最後の第{MAX_ROUNDS}ラウンドの捜索を逃れれば勝ちです。</p>
            <p><b className="block">痕跡と経路</b>
              足跡は通ったビル、×はこのラウンドに捜索して空だったビルです。警察にわかるのは捜索した場所だけ。足跡の番号は1と6だけ公開されます。</p>
          </div>
          <button className="mt-4 min-h-11 rounded-lg bg-slate-800 font-bold text-white" onClick={() => setOpen(false)}>地図に戻る</button>
        </GameDialog>
      )}
    </>
  );
}

function order(state: CitychasePlayerView, confirm: boolean) {
  const heli = "H" + (state.currentHelicopterIndex + 1);
  switch (state.phase) {
    case "police-setup": return heli + "を配置する交差点を" + (confirm ? "タップ" : "クリック");
    case "criminal-setup": return confirm ? "潜伏するビルをタップ" : "潜伏するビルをクリックしてください";
    case "police-turn": return confirm ? heli + "の移動先か捜索先をタップ" : (
      <><span><Plus size={17} />交差点をクリックで移動</span><span><Search size={16} />ビルをクリックで捜索</span></>
    );
    case "criminal-turn": return "移動先のビルを選択してください";
  }
}

function action(move: MapMove, heli: string) {
  switch (move.type) {
    case "place-helicopter": return heli + "をここに配置";
    case "move-helicopter": return heli + "をここに移動";
    case "place-criminal": return "ここに潜伏";
    case "move-criminal": return "ここに移動";
    case "search-building": return "このビルを捜索";
  }
}

function Dispatch({ state, selected }: { state: CitychasePlayerView; selected: MapMove | null }) {
  const search = state.lastSearchResult;
  if (selected) {
    const road = selected.type === "place-helicopter" || selected.type === "move-helicopter";
    return <><Crosshair size={16} />選択中　{road ? "交差点" : "ビル"} {coordinates(selected.pos)}</>;
  }
  if (state.finished) {
    if (state.winningSide === "criminal") return <>{MAX_ROUNDS}ラウンド逃走成功</>;
    return search?.found ? <>ビル {coordinates(search.pos)} で確保</> : <>逃げ道を封鎖</>;
  }
  if (!search) return <><Radio size={16} />{{
    "role-select": "",
    "police-setup": "ヘリを配置　" + state.helicopters.filter(Boolean).length + " / " + state.helicopters.length,
    "criminal-setup": "潜伏先は犯人だけに表示",
    "police-turn": "H" + (state.currentHelicopterIndex + 1) + " が行動中",
    "criminal-turn": "犯人が移動中",
  }[state.phase]}</>;
  return (
    <>
      {search.traceFound ? <Footprints size={16} /> : <X size={16} />}
      <span>ビル {coordinates(search.pos)}</span>
      <b>{search.traceFound ? "痕跡発見" + (search.traceRound ? " R" + search.traceRound : "") : "痕跡なし"}</b>
    </>
  );
}

export function GameBoard({ state, playerId, players, onMove, result }: GameBoardProps) {
  const compact = useCompactGame(740);
  const touch = useMediaQuery("(pointer: coarse)");
  const [selected, setSelected] = useState<MapMove | null>(null);
  const { phase, currentHelicopterIndex, isCriminal, round } = state;
  const setup = phase === "police-setup" || phase === "criminal-setup";
  const police = phase === "police-setup" || phase === "police-turn";
  const activeId = result ? null : citychaseDefinition.getCurrentPlayerId(state);
  const activePlayer = players.find(p => p.id === activeId);
  const mine = activeId === playerId;
  const heli = "H" + (currentHelicopterIndex + 1);
  // 選択中に端末の向きや入力機器が変わっても確定・取消を維持する。
  const confirm = compact || touch || !!selected;

  return (
    <div className="cc-game" data-result={!!result} data-side={isCriminal ? "criminal" : "police"}>
      <header className="cc-mast">
        <CityTitle />
        <strong>{result ? "対戦終了" : setup ? "初期配置" : "ROUND " + round + " / " + MAX_ROUNDS}</strong>
        {!result && <Guide />}
        <div className="cc-track" aria-hidden>
          {Array.from({ length: MAX_ROUNDS }, (_, index) => <i key={index} data-played={!setup && index < round} />)}
        </div>
      </header>
      <div className="cc-identity">
        <b>YOU</b> {isCriminal ? "FUGITIVE" : "POLICE"}
        {!result && !setup && <span>{police ? "[P] POLICE PHASE" : "[T] FUGITIVE PHASE"}</span>}
      </div>
      <PlayerPanel state={state} playerId={playerId} players={players} activeId={activeId} />
      <BoardGrid state={state} playerId={playerId} selected={selected} onSelect={confirm ? setSelected : onMove} />

      <div className="cc-dispatch" role="status" data-trace={!selected && !!state.lastSearchResult?.traceFound}>
        <Dispatch state={state} selected={selected} />
      </div>
      {result ? (
        <div className="cc-result">
          <h3>{state.winningSide === "police" ? "警察の勝利" : "犯人の勝利"}</h3>
          {result}
        </div>
      ) : (
        <>
          <div className="cc-actions">
            {mine && selected ? (
              <>
                <button onClick={() => setSelected(null)}>取消</button>
                <button className="cc-execute" onClick={() => { onMove(selected); setSelected(null); }}>{action(selected, heli)}</button>
              </>
            ) : (
              <p className="cc-orders" data-mine={mine} aria-live="polite">
                {mine ? order(state, confirm) : (
                  phase === "criminal-setup" ? "犯人が潜伏先を選んでいます" :
                    <><b className="truncate">{activePlayer?.name}</b>{phase === "police-setup" ? compact ? "が" + heli + "を配置中" : "がヘリコプターを配置中" : "の番です"}</>
                )}
              </p>
            )}
          </div>
          <div className="cc-legend">
            {isCriminal ? <span className="cc-fugitive-key"><Crosshair />現在地</span> : (
              <><span><Plus />交差点</span><span><Search />捜索先</span></>
            )}
            <span><Footprints />痕跡</span>
            <span><X />空振り</span>
          </div>
        </>
      )}
    </div>
  );
}
