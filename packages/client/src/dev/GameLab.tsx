import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ExternalLink, RotateCcw, Undo2 } from "lucide-react";
import { getGameDefinition } from "@bodobako/shared";
import { LabBoard, type Command, type Inspection } from "./LabBoard";
import { getPlayers, scenes, type Scene } from "./scenes";
import "./lab.css";

const sizes = ["1440x900", "768x1024", "844x390", "640x844", "639x844", "390x844", "320x568"];
const path = (s: Scene) => `/__dev/games/${s.gameId}/${s.id}`;

export function Component() {
  const { gameId, sceneId } = useParams();
  const [params] = useSearchParams();
  const scene = gameId ? scenes.find(s => s.gameId === gameId && s.id === (sceneId ?? "initial")) : scenes[0];
  if (!scene) return <Link to="/__dev/games">指定の局面がありません。Game Lab に戻る</Link>;
  const requested = params.get("viewer");
  const viewer = requested && scene.playerIds.includes(requested) ? requested : scene.viewer;
  return params.get("board") === "1"
    ? <LabBoard key={path(scene)} scene={scene} initialViewer={viewer} />
    : <Inspector key={path(scene)} scene={scene} initialViewer={viewer} />;
}

function Inspector({ scene, initialViewer }: { scene: Scene; initialViewer: string }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [inspection, inspect] = useState<Inspection>();
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const size = sizes.find(s => s === params.get("size")) ?? sizes[0];
  const [width, height] = size.split("x").map(Number);
  const viewer = inspection?.viewer ?? initialViewer;
  // 視点・画面幅の切替で iframe を再読み込みせず、試した手を保持する。
  const boardUrl = (id: string) => `${path(scene)}?board=1&viewer=${id}`;
  const [src] = useState(() => boardUrl(initialViewer));
  const send = (command: Command) => frame.current?.contentWindow?.postMessage(command, location.origin);

  useEffect(() => {
    const receive = ({ origin, source, data }: MessageEvent<Inspection>) => {
      if (origin === location.origin && source === frame.current?.contentWindow && data?.type === "lab:state") inspect(data);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const rect = entry.contentRect;
      setScale(Math.min(rect.width / width, rect.height / height, 1));
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, [width, height]);

  return (
    <div className="lab">
      <aside>
        <div className="lab-logo"><span>ボド箱</span> Game Lab</div>
        <label>局面
          <select value={path(scene)} onChange={e => navigate(`${e.target.value}?size=${size}`)}>
            {scenes.map(s => <option key={path(s)} value={path(s)}>{getGameDefinition(s.gameId)?.name} / {s.title}</option>)}
          </select>
        </label>
        <label>視点
          <select value={viewer} disabled={!inspection} onChange={e => {
            const id = e.target.value;
            send({ type: "lab:viewer", id });
            setParams({ viewer: id, size }, { replace: true });
          }}>
            {getPlayers(scene).map((p, i) => <option key={p.id} value={p.id}>{i + 1} · {p.name}</option>)}
          </select>
        </label>
        <label>画面サイズ
          <select value={size} onChange={e => setParams({ viewer, size: e.target.value }, { replace: true })}>
            {sizes.map(s => <option key={s} value={s}>{s.replace("x", " × ")}</option>)}
          </select>
        </label>
        <div className="lab-actions">
          <button onClick={() => send({ type: "lab:undo" })} disabled={!inspection?.applied}><Undo2 size={15} />1手戻す</button>
          <button onClick={() => send({ type: "lab:reset" })}><RotateCcw size={15} />初期化</button>
        </div>
        <a href={boardUrl(viewer)} target="_blank" rel="noreferrer">元の局面を別タブで開く <ExternalLink size={15} /></a>
        <p>シード {scene.seed}　再生 {scene.steps.length} 手　追加 {inspection?.applied ?? 0} 手</p>
        {inspection?.error && <p role="alert">{inspection.error}</p>}
        <details>
          <summary>この席から見える状態</summary>
          <pre>{JSON.stringify(inspection?.view, null, 2)}</pre>
        </details>
      </aside>
      <div className="lab-stage" ref={stage}>
        <iframe ref={frame} title="対戦プレビュー" src={src} style={{ width, height, transform: `scale(${scale})` }} />
      </div>
    </div>
  );
}
