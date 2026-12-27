import { useEffect, useLayoutEffect, useState } from "react";
import { createBrowserRouter, Outlet, RouterProvider, useLocation, useMatch } from "react-router-dom";
import { AppHeader } from "./components/AppHeader";
import { Lobby } from "./components/Lobby";
import { Room } from "./components/Room";
import { RoomPage } from "./components/RoomPage";
import { Sidebar } from "./components/Sidebar";
import { AuthProvider } from "./context/AuthContext";
import { RoomProvider, useRoom } from "./context/RoomContext";

/** 待機室から戻っても検索語とページを維持する。 */
function LayoutContent({ onMenuClick }: { onMenuClick: () => void }) {
  const roomCode = useMatch("/room/:code")?.params.code;
  const location = useLocation();
  const { room, isCreatingRoom } = useRoom();
  const isPlaying =
    room != null &&
    (room.status === "playing" || room.status === "finished");

  // 通常のアンカー遷移で履歴の位置を失うと、部屋から戻るときの退出確認が働かない。
  useLayoutEffect(() => {
    if (roomCode || !["#lobby", "#games"].includes(location.hash)) return;
    const section = document.getElementById(location.hash.slice(1));
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "start" });
  }, [location, roomCode]);

  return (
    <>
      <AppHeader onMenuClick={onMenuClick} directEntry={!!roomCode} />
      {!isPlaying && <Lobby directCode={roomCode} />}
      {/* / ルートでのルーム作成中ローディングモーダル */}
      {isCreatingRoom && <Room />}
      {/* /room/:code のオーバーレイ */}
      <Outlet />
    </>
  );
}

function Layout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Buy Me a Coffee ウィジェット注入（アプリ全体で1度だけ）
  useEffect(() => {
    const username = import.meta.env.VITE_BMC_USERNAME;
    if (!username) return;
    const id = "bmc-widget-script";
    if (document.getElementById(id)) return;
    const script = document.createElement("script");
    script.id = id;
    script.setAttribute("data-name", "BMC-Widget");
    script.setAttribute("data-cfasync", "false");
    script.src = "https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js";
    script.setAttribute("data-id", username);
    script.setAttribute("data-description", "Support me on Buy me a coffee!");
    script.setAttribute("data-color", "#0066CC");
    script.setAttribute("data-position", "Right");
    script.setAttribute("data-x_margin", "18");
    script.setAttribute("data-y_margin", "18");
    document.body.appendChild(script);
  }, []);

  return (
    <AuthProvider>
      <RoomProvider>
        <LayoutContent onMenuClick={() => setIsSidebarOpen(true)} />
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      </RoomProvider>
    </AuthProvider>
  );
}

const router = createBrowserRouter([
  ...(import.meta.env.DEV ? [{
    path: "/__dev/games/:gameId?/:sceneId?",
    lazy: () => import("./dev/GameLab"),
  }] : []),
  {
    element: <Layout />,
    children: [
      { index: true, element: null },
      { path: "/room/:code", element: <RoomPage /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
