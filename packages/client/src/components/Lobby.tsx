import { getAllGames, getGameDefinition, resolveStoredGameId } from "@bodobako/shared";
import { ArrowRight, Bot, ChevronLeft, ChevronRight, Search, Star, Users, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useRoom } from "../context/RoomContext";
import { ROOM_CODE_LENGTH } from "../lib/constants";
import { Z } from "../styles/tokens";
import { GameArt } from "./Lobby/GameArt";
import { useLobbyInvites } from "./Lobby/hooks/useLobbyInvites";
import { NameEntry, NameEntryModal } from "./NameEntryModal";
import { Action } from "./ui/Action";
import { Modal } from "./ui/Modal";

const games = getAllGames();
const GAMES_PER_PAGE = 6;
type Game = typeof games[number];

function LobbyInvite() {
  const { idToken } = useAuth();
  const { playerName, joinRoom } = useRoom();
  const { inviteQueue, isLoadingInvites, dismissCurrentInvite } = useLobbyInvites(idToken);
  const [pending, setPending] = useState(false);
  const current = inviteQueue[0];
  if (!current || !playerName) return null;
  const game = getGameDefinition(resolveStoredGameId(current.gameId));

  async function dismiss(join: boolean) {
    if (pending) return;
    setPending(true);
    await dismissCurrentInvite(current);
    setPending(false);
    if (join) joinRoom(current.roomCode, playerName);
  }

  return (
    <Modal title="招待通知" onClose={() => void dismiss(false)}>
      <h2 className="bb-title mb-4">ルーム招待</h2>
      {game && <GameArt gameId={game.id} />}
      <p className="my-4 text-balance">
        {current.inviterName}さんから<span className="inline-block">{game?.name ?? "ゲーム"}への</span>
        <span className="inline-block">招待が届きました。</span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="bb-note">ルームコード</span>
        <strong className="bb-code text-xl">{current.roomCode}</strong>
      </div>
      {inviteQueue.length > 1 && <p className="bb-note mt-2">ほかに{inviteQueue.length - 1}件の招待があります。</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Action kind="soft" onClick={() => void dismiss(false)} disabled={pending || isLoadingInvites}>閉じる</Action>
        <Action onClick={() => void dismiss(true)} disabled={pending}>参加する</Action>
      </div>
    </Modal>
  );
}

function JoinRoom() {
  const { playerName, joinRoom, room, errorMsg, clearError } = useRoom();
  const [roomCode, setRoomCode] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (room || errorMsg) setJoining(false);
  }, [room, errorMsg]);

  return (
    <form
      className="bb-entry"
      onSubmit={(e) => {
        e.preventDefault();
        if (joining || !roomCode.trim()) return;
        setJoining(true);
        clearError();
        joinRoom(roomCode.trim().toUpperCase(), playerName);
      }}
    >
      <input
        className="bb-input bb-code"
        placeholder="ルームコード"
        value={roomCode}
        readOnly={joining}
        onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
        maxLength={ROOM_CODE_LENGTH}
        aria-label="ルームコード入力"
        type="text"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
      />
      <Action type="submit" disabled={joining || !roomCode.trim()} aria-label="ルームに参加" aria-busy={joining}>
        {joining ? "参加中…" : "参加する"}<ArrowRight size={16} aria-hidden />
      </Action>
    </form>
  );
}

function Introduction({ directCode }: { directCode?: string }) {
  const { playerName } = useRoom();
  const joining = Boolean(playerName || directCode);

  return (
    <section className="bb-hero bb-width bb-grid" data-joining={joining || undefined} aria-labelledby="lobby-title">
      <h1 id="lobby-title">{joining ? "ルームに参加" : "ボド箱"}</h1>
      <div className="bb-hero-art" aria-hidden>
        <img
          key={joining ? "table" : "pieces"}
          width={joining ? 1120 : 1536}
          height={joining ? 560 : 1024}
          src={joining ? "/lobby/table-alpha.webp" : "/lobby/pieces-alpha.webp"}
          srcSet={joining ? undefined : "/lobby/pieces-small-alpha.webp 768w, /lobby/pieces-alpha.webp 1536w"}
          sizes="(min-width: 735px) min(44vw, 520px), min(87.5vw, 410px)"
          fetchPriority="high"
          alt=""
          onError={(e) => { e.currentTarget.hidden = true; }}
        />
      </div>
      <div className="bb-hero-controls">
        {playerName ? (
          <>
            <p>友だちから届いた{ROOM_CODE_LENGTH}文字のコードを入力。</p>
            <JoinRoom />
          </>
        ) : (
          <>
            {directCode ? (
              <p>ルーム <strong className="bb-code">{directCode}</strong> で使う名前を決めてください。</p>
            ) : (
              <p>プレイヤー名を入力してください</p>
            )}
            <NameEntry label={directCode ? "参加する" : undefined} />
          </>
        )}
      </div>
    </section>
  );
}

function playerRange(g: Game) {
  if (g.maxPlayers == null) return `${g.minPlayers}人〜`;
  if (g.minPlayers === g.maxPlayers) return `${g.minPlayers}人`;
  return `${g.minPlayers}〜${g.maxPlayers}人`;
}

function GameList() {
  const { playerName, createRoom, clearError } = useRoom();
  const { firebaseUser, favoriteGames, toggleFavorite } = useAuth();
  const [selection, setSelection] = useState<Game | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const list = useRef<HTMLElement>(null);

  const query = searchQuery.trim().normalize("NFKC").toLowerCase();
  const filteredGames = useMemo(
    () => games
      .filter((g) => !query || [g.name, g.id, g.description].some((s) =>
        s.normalize("NFKC").toLowerCase().includes(query),
      ))
      .sort((a, b) => Number(favoriteGames.includes(b.id)) - Number(favoriteGames.includes(a.id))),
    [query, favoriteGames],
  );
  const totalPages = Math.ceil(filteredGames.length / GAMES_PER_PAGE);
  const pagedGames = filteredGames.slice((currentPage - 1) * GAMES_PER_PAGE, currentPage * GAMES_PER_PAGE);

  useEffect(() => { setCurrentPage(1); }, [favoriteGames]);
  useEffect(() => { if (playerName) setSelection(null); }, [playerName]);

  const changePage = (page: number) => {
    if (page === currentPage) return;
    setCurrentPage(page);
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ block: "start" });
  };

  function handleCreate(game: Game) {
    if (!playerName) {
      setSelection(game);
      return;
    }
    clearError();
    createRoom(playerName, game.id);
  }

  return (
    <section id="games" ref={list} tabIndex={-1} className="bb-catalog" aria-labelledby="catalog-title">
      <div className="bb-width">
        <div className="bb-catalog-top">
          <h2 id="catalog-title">ゲーム一覧</h2>
          <label className="bb-search">
            <Search size={18} aria-hidden />
            <input
              className="bb-input"
              placeholder="ゲームを検索"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="ゲーム検索"
              type="search"
            />
          </label>
        </div>

        <div className="bb-game-grid bb-grid">
          {pagedGames.map((game) => {
            const favorite = favoriteGames.includes(game.id);
            return (
              <article key={game.id} className="bb-game">
                <GameArt gameId={game.id} />
                <div className="bb-game-heading">
                  <h3>{game.name}</h3>
                  <span className="bb-note inline-flex flex-wrap items-center gap-1.5">
                    {game.cpu && <span className="mr-1.5 inline-flex items-center gap-1.5"><Bot size={16} aria-hidden />CPU対応</span>}
                    <Users size={16} aria-hidden />{playerRange(game)}
                  </span>
                </div>
                <p className="bb-game-description">{game.description}</p>
                <Action
                  kind="text"
                  className="bb-create"
                  onClick={() => handleCreate(game)}
                  aria-label={`${game.name}のルームを作成`}
                >
                  ルームを作成<ChevronRight size={16} strokeWidth={2.5} aria-hidden />
                </Action>
                {firebaseUser && (
                  <Action
                    kind="icon"
                    className="bb-favorite"
                    onClick={() => void toggleFavorite(game.id)}
                    aria-label={`${game.name}をお気に入り${favorite ? "から削除" : "に追加"}`}
                    aria-pressed={favorite}
                  >
                    <Star size={18} fill={favorite ? "currentColor" : "none"} />
                  </Action>
                )}
              </article>
            );
          })}
        </div>
        {filteredGames.length === 0 && (
          <p role="status" className="bb-muted py-16 text-center">該当するゲームが見つかりませんでした</p>
        )}
        {totalPages > 1 && (
          <nav className="bb-pager" aria-label="ゲーム一覧のページ">
            <Action kind="icon" onClick={() => changePage(currentPage - 1)} disabled={currentPage === 1} aria-label="前のページ">
              <ChevronLeft size={20} />
            </Action>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <Action
                key={page}
                kind="icon"
                onClick={() => changePage(page)}
                aria-label={`${page}ページ目`}
                aria-current={page === currentPage ? "page" : undefined}
              >
                {page}
              </Action>
            ))}
            <Action kind="icon" onClick={() => changePage(currentPage + 1)} disabled={currentPage === totalPages} aria-label="次のページ">
              <ChevronRight size={20} />
            </Action>
          </nav>
        )}
      </div>
      {selection && !playerName && <NameEntryModal game={selection} onClose={() => setSelection(null)} />}
    </section>
  );
}

export function Lobby({ directCode }: { directCode?: string }) {
  const { playerName, errorMsg, clearError } = useRoom();

  return (
    <main id="lobby" tabIndex={-1} className="bb bb-lobby">
      {!directCode && <LobbyInvite />}
      {!directCode && errorMsg && (
        <div role="alert" className="bb-notice" style={{ zIndex: Z.headerPopover }}>
          <span>{errorMsg}</span>
          <Action kind="icon" onClick={clearError} aria-label="エラーを閉じる"><X size={18} /></Action>
        </div>
      )}
      <Introduction directCode={directCode} />
      {(!directCode || playerName) && <GameList />}
    </main>
  );
}
