import { resolveStoredGameId, type PlayerCardStyle } from "@bodobako/shared";
import { signOut as firebaseSignOut, onIdTokenChanged, signInWithPopup, type User } from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { auth, googleProvider } from "../lib/firebase";
import { API_BASE } from "../lib/socket";

interface UserProfile {
  displayName: string;
  friendCode: string;
  photoURL?: string;
  cardStyle?: PlayerCardStyle;
  favoriteGames?: string[];
}

interface AuthContextValue {
  firebaseUser: User | null;
  idToken: string | null;
  isAuthLoading: boolean;
  /** プロフィールに保存されたアプリ独自の表示名 */
  appDisplayName: string | null;
  /** ユーザー固有のフレンドコード（認証済みのみ） */
  friendCode: string | null;
  /** プロフィールに登録された画像 URL */
  profilePhotoURL: string | null;
  isProfileLoading: boolean;
  /** プレイヤーカードスタイル */
  cardStyle: PlayerCardStyle | null;
  /** お気に入りゲームIDリスト */
  favoriteGames: string[];
  /** ゲームのお気に入りをトグル（ログイン必須） */
  toggleFavorite: (gameId: string) => Promise<void>;
  signInWithGoogle?: () => Promise<void>;
  signOut: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  updateAvatar: (file: File) => Promise<void>;
  deleteAvatar: () => Promise<void>;
  updateCardStyle: (style: PlayerCardStyle) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue>(null!);

function readFavorites(ids: string[]) {
  return [...new Set(ids.map(resolveStoredGameId))];
}

function cacheFavorites(ids: string[] | null) {
  try {
    if (ids) localStorage.setItem("favoriteGames", JSON.stringify(ids));
    else localStorage.removeItem("favoriteGames");
  } catch {
    // 保存を許可していないブラウザでもプロフィールの復元と入室を続ける。
  }
}

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const currentUid = useRef<string | undefined>(undefined);
  const uid = firebaseUser?.uid;
  const [idToken, setIdToken] = useState<string | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [appDisplayName, setAppDisplayName] = useState<string | null>(null);
  const [friendCode, setFriendCode] = useState<string | null>(null);
  const [profilePhotoURL, setProfilePhotoURL] = useState<string | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [cardStyle, setCardStyle] = useState<PlayerCardStyle | null>(null);
  const [favoriteGames, setFavoriteGames] = useState<string[]>(() => {
    try {
      return readFavorites(JSON.parse(localStorage.getItem("favoriteGames") ?? "[]"));
    } catch {
      return [];
    }
  });

  function applyProfile(profile: UserProfile) {
    setAppDisplayName(profile.displayName);
    setFriendCode(profile.friendCode || null);
    setProfilePhotoURL(profile.photoURL || null);
    setCardStyle(profile.cardStyle ?? null);
    const favs = readFavorites(profile.favoriteGames ?? []);
    setFavoriteGames(favs);
    cacheFavorites(favs);
    return favs;
  }

  // Firebase トークンの自動更新に対応するため onIdTokenChanged を使う
  useEffect(() => {
    if (!auth) {
      setIsAuthLoading(false);
      return;
    }
    let revision = 0;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      const current = ++revision;
      // 直接アカウントを切り替えて取得に失敗しても、前の人の設定やトークンを使わない。
      if (!user || user.uid !== currentUid.current) {
        setIdToken(null);
        setAppDisplayName(null);
        setFriendCode(null);
        setProfilePhotoURL(null);
        setCardStyle(null);
        setFavoriteGames([]);
        cacheFavorites(null);
      }
      currentUid.current = user?.uid;
      setFirebaseUser(user);
      if (user) {
        // 初回の復元後にサインインした場合も、トークンの取得中から入室を待たせる。
        setIsProfileLoading(true);
        let token: string | null = null;
        try {
          token = await user.getIdToken();
          if (current !== revision) return;
          setIdToken(token);
          // プロフィールの遅延だけで入室を待ち続けない。認証済みトークンは維持する。
          const signal = AbortSignal.timeout(5000);
          let res = await fetch(`${API_BASE}/users/me`, {
            signal,
            headers: { Authorization: `Bearer ${token}` },
          });
          if (current !== revision) return;
          if (res.status === 404) {
            // 未登録 → Google 表示名・photoURL をデフォルトとして登録
            const defaultName = user.displayName?.slice(0, 20) ?? "ゲスト";
            res = await fetch(`${API_BASE}/users/me`, {
              method: "PUT",
              signal,
              headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
              body: JSON.stringify({ displayName: defaultName, photoURL: user.photoURL ?? "" }),
            });
          }
          if (res.ok) {
            const profile = await res.json() as UserProfile;
            if (current === revision) applyProfile(profile);
          }
        } catch {
          // プロフィールだけの取得失敗では、取得済みの本人のトークンを維持する。
          if (!token && current === revision) setIdToken(null);
        }
      }
      // 更新中に別の認証通知が来た場合は、最新の処理だけが入室待ちを解除する。
      if (current === revision) {
        setIsProfileLoading(false);
        setIsAuthLoading(false);
      }
    });

    return () => {
      revision++;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!auth) return;
    await signInWithPopup(auth, googleProvider);
    // onIdTokenChanged が自動的に発火してトークン・プロフィールが更新される
  }, []);

  const signOut = useCallback(async () => {
    if (auth) await firebaseSignOut(auth);
  }, []);

  const updateDisplayName = useCallback(async (name: string) => {
    if (!idToken) throw new Error("ログインが必要です");
    const res = await fetch(`${API_BASE}/users/me`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name }),
    });
    if (!res.ok) {
      const err = await res.json() as { error: string };
      throw new Error(err.error ?? "表示名の更新に失敗しました");
    }
    const data = await res.json() as UserProfile;
    if (currentUid.current === uid) applyProfile(data);
  }, [idToken, uid]);

  const updateAvatar = useCallback(async (file: File) => {
    if (!idToken) throw new Error("ログインが必要です");
    const formData = new FormData();
    formData.append("avatar", file);
    const res = await fetch(`${API_BASE}/users/me/avatar`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${idToken}` },
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json() as { error: string };
      throw new Error(err.error ?? "アバターの更新に失敗しました");
    }
    const data = await res.json() as { photoURL: string };
    // サーバーが ?v= 付きURLを返すのでそのまま使用（二重付与を防ぐ）
    if (currentUid.current === uid) setProfilePhotoURL(data.photoURL);
  }, [idToken, uid]);

  const deleteAvatar = useCallback(async () => {
    if (!idToken) throw new Error("ログインが必要です");
    const res = await fetch(`${API_BASE}/users/me/avatar`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      const err = await res.json() as { error: string };
      throw new Error(err.error ?? "アバターの削除に失敗しました");
    }
    if (currentUid.current === uid) setProfilePhotoURL(null);
  }, [idToken, uid]);

  const updateCardStyle = useCallback(async (style: PlayerCardStyle) => {
    if (!idToken) throw new Error("ログインが必要です");
    const res = await fetch(`${API_BASE}/users/me/card-style`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(style),
    });
    if (!res.ok) {
      const err = await res.json() as { error: string };
      throw new Error(err.error ?? "カードスタイルの更新に失敗しました");
    }
    const data = await res.json() as { cardStyle: PlayerCardStyle };
    if (currentUid.current === uid) setCardStyle(data.cardStyle);
  }, [idToken, uid]);

  const toggleFavorite = useCallback(async (gameId: string) => {
    if (!idToken || isProfileLoading || currentUid.current !== uid) return;
    let prev = favoriteGames;
    // お気に入りは全件置換。初回取得失敗時に空配列や古いキャッシュで上書きしない。
    if (appDisplayName === null) {
      try {
        const res = await fetch(`${API_BASE}/users/me`, {
          signal: AbortSignal.timeout(5000),
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) return;
        const profile = await res.json() as UserProfile;
        if (currentUid.current !== uid) return;
        prev = applyProfile(profile);
      } catch {
        return;
      }
    }
    const next = prev.includes(gameId)
      ? prev.filter((id) => id !== gameId)
      : [...prev, gameId];
    // オプティミスティック更新
    setFavoriteGames(next);
    cacheFavorites(next);
    try {
      const res = await fetch(`${API_BASE}/users/me/favorites`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ gameIds: next }),
      });
      if (res.ok) return;
    } catch {
      // HTTP エラーと同様に、同じ利用者の画面だけ戻す。
    }
    if (currentUid.current === uid) {
      setFavoriteGames(prev);
      cacheFavorites(prev);
    }
  }, [idToken, uid, favoriteGames, isProfileLoading, appDisplayName]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        idToken,
        isAuthLoading,
        appDisplayName,
        friendCode,
        profilePhotoURL,
        isProfileLoading,
        cardStyle,
        favoriteGames,
        toggleFavorite,
        signInWithGoogle: auth ? signInWithGoogle : undefined,
        signOut,
        updateDisplayName,
        updateAvatar,
        deleteAvatar,
        updateCardStyle,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
