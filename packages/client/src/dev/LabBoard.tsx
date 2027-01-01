import { useCallback, useEffect, useState, type ContextType } from "react";
import type { ReplayStep } from "@bodobako/shared/testing";
import { AppHeader } from "../components/AppHeader";
import { GameView } from "../components/GameView";
import { AuthContext } from "../context/AuthContext";
import { RoomContext } from "../context/RoomContext";
import { getPlayers, playScene, type Scene } from "./scenes";

// 通信・認証・ゲームログの永続化を伴わない、ローカルの架空の席。
const noop = () => {};
const ignore = async () => {};
const guest: ContextType<typeof AuthContext> = {
  firebaseUser: null, idToken: null, isAuthLoading: false, appDisplayName: null,
  friendCode: null, profilePhotoURL: null, isProfileLoading: false, cardStyle: null,
  favoriteGames: [], toggleFavorite: ignore, signOut: ignore, updateDisplayName: ignore,
  updateAvatar: ignore, deleteAvatar: ignore, updateCardStyle: ignore,
};
const isConnected = () => true;

export type Command = { type: "lab:reset" | "lab:undo" } | { type: "lab:viewer"; id: string };
export type Inspection = {
  type: "lab:state";
  viewer: string;
  applied: number;
  view: unknown;
  error: string | null;
};

function restore(scene: Scene, viewer: string, actions: ReplayStep[], generation: number) {
  return { ...playScene(scene, viewer, actions), viewer, actions, generation, error: null as string | null };
}

export function LabBoard({ scene, initialViewer }: { scene: Scene; initialViewer: string }) {
  const [match, setMatch] = useState(() => restore(scene, initialViewer, [], 0));
  const { gameState, gameResult, status, viewer, actions, generation, error } = match;
  const players = getPlayers(scene);
  const reset = useCallback(() => {
    setMatch(prev => restore(scene, prev.viewer, [], prev.generation + 1));
  }, [scene]);
  const sendMove = useCallback((move: unknown) => {
    setMatch(prev => {
      try {
        const next = [...prev.actions, { playerId: prev.viewer, move }];
        return restore(scene, prev.viewer, next, prev.generation);
      } catch (e) {
        return { ...prev, error: String(e) };
      }
    });
  }, [scene]);

  useEffect(() => {
    if (window.parent === window) return;
    const receive = ({ origin, source, data }: MessageEvent<Command>) => {
      if (origin !== location.origin || source !== window.parent) return;
      if (data?.type === "lab:reset") reset();
      if (data?.type === "lab:undo") {
        setMatch(prev => restore(scene, prev.viewer, prev.actions.slice(0, -1), prev.generation + 1));
      }
      if (data?.type === "lab:viewer" && scene.playerIds.includes(data.id)) {
        setMatch(prev => restore(scene, data.id, prev.actions, prev.generation + 1));
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [reset, scene]);

  useEffect(() => {
    if (window.parent !== window) window.parent.postMessage({
      type: "lab:state", viewer, applied: actions.length, view: gameState.state, error,
    } satisfies Inspection, location.origin);
  }, [actions, viewer, gameState, error]);

  const room: ContextType<typeof RoomContext> = {
    room: { code: "LAB000", hostId: players[0].id, gameId: scene.gameId, players, status, gameState: null },
    playerId: viewer, playerName: players.find(p => p.id === viewer)!.name, setPlayerName: noop,
    gameState, gameResult, gameStartCount: generation, isSessionCurrent: isConnected, resultPlayers: gameResult ? players : null,
    isCreatingRoom: false, creatingGameId: null, createRoom: noop, joinRoom: noop,
    leaveRoom: reset, proceedLeave: reset, connectToRoom: noop, setCpuCount: noop, startGame: reset, sendMove, isConnected,
    errorMsg: error, clearError: () => setMatch(prev => ({ ...prev, error: null })),
    forfeitNotification: null, clearForfeitNotification: noop, rematchRequests: [], requestRematch: noop,
  };
  return (
    <AuthContext.Provider value={guest}>
      <RoomContext.Provider value={room}>
        <AppHeader onMenuClick={noop} />
        <GameView key={generation} preview />
      </RoomContext.Provider>
    </AuthContext.Provider>
  );
}
