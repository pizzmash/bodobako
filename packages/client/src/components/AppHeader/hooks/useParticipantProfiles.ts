import type { Player, PlayerCardStyle } from "@bodobako/shared";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import { API_BASE } from "../../../lib/socket";

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  cardStyle?: PlayerCardStyle;
}

type Profiles = [Record<string, UserProfile>, (uid: string, profile: UserProfile) => void];
type Participants = Array<{ userId?: string }> | null;

/** 待機室、盤面、プレイヤー欄で同じ部屋のプロフィールを共有する。 */
export const ParticipantProfilesContext = createContext<Profiles | null>(null);

export function useParticipantProfiles(players: Participants): Profiles {
  const shared = useContext(ParticipantProfilesContext);
  const local = useProfileCache(shared ? null : players);
  return shared ?? local;
}

async function fetchProfile(uid: string, signal: AbortSignal): Promise<UserProfile | null> {
  // 参加者の増減がなくても、一時的な通信障害からは一度だけ再取得を試す。
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 500));
    if (signal.aborted) return null;
    try {
      const res = await fetch(`${API_BASE}/users/${encodeURIComponent(uid)}/profile`, { signal });
      if (res.ok) return await res.json() as UserProfile;
      if (res.status < 500) return null;
    } catch {
      if (signal.aborted) return null;
    }
  }
  return null;
}

function useProfileCache(players: Participants): Profiles {
  const [profilesByUid, setProfilesByUid] = useState<Record<string, UserProfile>>({});

  // 参加直後の ack と room:updated では、同じ席でも配列が別になる。
  // その席がある間は取得中のリクエストも取得済みの結果も使い回す。
  const requests = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const controller of active.values()) controller.abort();
      active.clear();
    };
  }, []);

  useEffect(() => {
    const userIds = new Set((players ?? []).map(p => p.userId).filter((uid): uid is string => !!uid));
    const active = requests.current;
    for (const [uid, controller] of active) {
      if (userIds.has(uid)) continue;
      controller.abort();
      active.delete(uid);
    }
    setProfilesByUid(prev => {
      if (Object.keys(prev).every(uid => userIds.has(uid))) return prev;
      return Object.fromEntries(Object.entries(prev).filter(([uid]) => userIds.has(uid)));
    });

    for (const uid of userIds) {
      if (active.has(uid)) continue;
      const controller = new AbortController();
      active.set(uid, controller);
      const { signal } = controller;
      void fetchProfile(uid, signal).then(profile => {
        if (signal.aborted) return;
        if (!profile) {
          active.delete(uid);
          return;
        }
        // 参加者情報を開いて取得した、より新しい内容を上書きしない。
        setProfilesByUid(prev => prev[uid] ? prev : { ...prev, [uid]: profile });
      });
    }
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
