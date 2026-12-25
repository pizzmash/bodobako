import type { Player, PlayerCardStyle } from "@bodobako/shared";
import { useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import { API_BASE } from "../../../lib/socket";

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  cardStyle?: PlayerCardStyle;
}

/**
 * ルームプレイヤーのプロフィールを uid → profile でキャッシュするフック。
 * room が null になるとキャッシュをクリアする。
 */
export function useParticipantProfiles(
  players: Array<{ userId?: string }> | null,
): [Record<string, UserProfile>, (uid: string, profile: UserProfile) => void] {
  const [profilesByUid, setProfilesByUid] = useState<Record<string, UserProfile>>({});

  useEffect(() => {
    if (!players) {
      setProfilesByUid({});
      return;
    }

    const userIds = Array.from(
      new Set(players.map((p) => p.userId).filter((uid): uid is string => Boolean(uid))),
    );
    if (userIds.length === 0) {
      setProfilesByUid({});
      return;
    }

    let canceled = false;
    void (async () => {
      const results = await Promise.all(
        userIds.map(async (uid) => {
          try {
            const res = await fetch(`${API_BASE}/users/${uid}/profile`);
            if (!res.ok) return null;
            const profile = (await res.json()) as UserProfile;
            return [uid, profile] as const;
          } catch {
            return null;
          }
        }),
      );

      if (canceled) return;
      const next: Record<string, UserProfile> = {};
      for (const row of results) {
        if (!row) continue;
        next[row[0]] = row[1];
      }
      setProfilesByUid(next);
    })();

    return () => {
      canceled = true;
    };
  }, [players]);

  const setProfile = (uid: string, profile: UserProfile) => {
    setProfilesByUid((prev) => ({ ...prev, [uid]: profile }));
  };

  return [profilesByUid, setProfile];
}

/** 盤面とサイドバーで同じプロフィールを使う。部屋の参加順とゲームの席順は異なる。 */
export function useGameProfiles(players: Player[] | null, playerId: string | null) {
  const [profilesByUid, setProfile] = useParticipantProfiles(players);
  const { profilePhotoURL, firebaseUser } = useAuth();
  const photoURLs: Record<string, string | undefined> = {};
  for (const player of players ?? []) {
    const ownPhoto = player.id === playerId ? profilePhotoURL || firebaseUser?.photoURL : null;
    photoURLs[player.id] = ownPhoto || (player.userId && profilesByUid[player.userId]?.photoURL) || undefined;
  }
  return { profilesByUid, setProfile, photoURLs };
}
